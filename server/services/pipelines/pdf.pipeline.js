import fs from "fs"
import defaultLlmRouter from "../../adapters/llm/llmRouter.js"
import { extractPdfDocument, validatePdfBuffer } from "../../adapters/media/pdfParser.js"
import {
    extractOcrPagesFromScannedPdf,
    DEFAULT_PDF_OCR_MAX_PAGES,
} from "../../adapters/media/pdfOcrFallback.js"
import defaultRedisAdapter from "../../adapters/cache/redisAdapter.js"
import { noteRepository } from "../../repositories/batch1.repository.js"
import { ApiError } from "../../utils/Async.js"
import { grantXP } from "../xpService.js"
import logger from "../../logger/index.js"

const MAX_CONTEXT_CHARS = Number(process.env.PDF_SYNTHESIS_MAX_CHARS || 55_000)

const PDF_SYNTHESIS_SYSTEM_PROMPT = `You are StudeQ AI Academic Architect specializing in PDF study synthesis.
Return ONLY valid JSON with exact shape:
{
  "title": "Concise Module Title",
  "summary": "2-sentence overview grounded in the PDF pages",
  "cues": ["Recall Question 1?", "Recall Question 2?"],
  "sections": [
    { "heading": "Section Title", "body": "Clear explanation citing [Page N] when relevant", "highlight": "Key phrase" }
  ],
  "keyTakeaway": "Single-sentence high-yield summary",
  "mindMap": {
    "center": "Main Topic",
    "nodes": [
      { "id": "n-1", "label": "Subtopic", "branch": "Category", "detail": "Concise explanation" }
    ]
  }
}`

const createCodedError = (statusCode, message, code) => {
    const err = new ApiError(statusCode, message)
    err.code = code
    return err
}

const readFileBuffer = async ({ filePath, fileBuffer }) => {
    if (fileBuffer && (Buffer.isBuffer(fileBuffer) || fileBuffer instanceof Uint8Array)) {
        return Buffer.isBuffer(fileBuffer) ? fileBuffer : Buffer.from(fileBuffer)
    }
    if (filePath) {
        try {
            return await fs.promises.readFile(filePath)
        } catch {
            throw createCodedError(404, "Uploaded PDF file is no longer available on disk.", "PDF_FILE_MISSING")
        }
    }
    throw createCodedError(400, "A PDF file is required for the PDF synthesis pipeline.", "MISSING_PDF_FILE")
}

export const safeUnlinkPdf = async (filePath) => {
    if (!filePath) return
    try {
        await fs.promises.unlink(filePath)
    } catch {
        // non-fatal temp file cleanup
    }
}

/**
 * Formats extracted PDF pages into a bounded LLM context string.
 * For very large PDFs, distributes character budget evenly across all pages
 * so later chapters are never silently dropped.
 */
export const buildBalancedPdfContext = (pages, maxChars = MAX_CONTEXT_CHARS) => {
    const formatted = pages
        .filter((p) => p?.text && String(p.text).trim())
        .map((p) => `[Page ${p.pageNumber}] ${String(p.text).trim()}`)

    const joined = formatted.join("\n\n")
    if (joined.length <= maxChars) return joined

    const perPageBudget = Math.max(200, Math.floor(maxChars / Math.max(1, formatted.length)) - 12)
    return formatted
        .map((entry) => (entry.length > perPageBudget ? `${entry.slice(0, perPageBudget)}...` : entry))
        .join("\n\n")
        .slice(0, maxChars)
}

/**
 * Dedicated PDF Synthesis Pipeline.
 * Completely isolated from Photo OCR, YouTube, Audio Rec, Paste, and Topic pipelines.
 */
export const createPdfSynthesisPipeline = ({
    llm = defaultLlmRouter,
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    pdfDocExtractor = extractPdfDocument,
    scannedPdfOcr = extractOcrPagesFromScannedPdf,
    xpGranter = grantXP,
    ocrMaxPages = DEFAULT_PDF_OCR_MAX_PAGES,
} = {}) => {
    const run = async ({
        userId,
        title = "",
        course = "General",
        originalFilename = "",
        filePath = null,
        fileBuffer = null,
        onProgress = null,
    }) => {
        const report = async (stage, progress, stageMeta) => {
            if (typeof onProgress === "function") {
                try {
                    await onProgress({ stage, progress, stageMeta })
                } catch (err) {
                    logger.warn("PDF pipeline progress callback failed:", err.message)
                }
            }
        }

        try {
            // Stage 1: Validate PDF bytes & signature
            await report("validating_pdf", 10, "Validating PDF signature and structure")
            const buffer = await readFileBuffer({ filePath, fileBuffer })
            validatePdfBuffer(buffer)

            // Stage 2: Extract text layer + auto-OCR up to 10 pages if scanned
            await report("extracting_text", 30, "Extracting text layer from PDF pages")
            const doc = await pdfDocExtractor(buffer)

            let pages = doc.pages || []
            let ocrApplied = false
            let ocrPagesProcessed = 0
            let ocrTruncated = false

            if (doc.isScanned) {
                const cap = Math.min(doc.numPages, ocrMaxPages)
                await report(
                    "extracting_text",
                    45,
                    `Scanned PDF detected — running OCR on ${cap} of ${doc.numPages} page${doc.numPages === 1 ? "" : "s"}`
                )

                const ocrResult = await scannedPdfOcr(buffer, {
                    numPages: doc.numPages,
                    maxPages: ocrMaxPages,
                    onPageProgress: async ({ pageNumber, totalOcrPages }) => {
                        const pct = 45 + Math.round((pageNumber / Math.max(1, totalOcrPages)) * 18)
                        await report("extracting_text", pct, `OCR page ${pageNumber}/${totalOcrPages}`)
                    },
                })

                pages = ocrResult.pages || []
                ocrApplied = true
                ocrPagesProcessed = ocrResult.ocrPagesProcessed || 0
                ocrTruncated = Boolean(ocrResult.ocrTruncated)
            }

            const extractedText = buildBalancedPdfContext(pages)
            if (!extractedText || !extractedText.trim()) {
                throw createCodedError(
                    422,
                    "No readable text could be extracted from this PDF even after OCR.",
                    "SCANNED_PDF_OCR_EMPTY"
                )
            }

            // Stage 3: LLM Cornell Notes + Mind Map synthesis
            await report(
                "synthesizing_notes",
                72,
                `Synthesizing Cornell Notes & Mind Map (${doc.numPages} page${doc.numPages === 1 ? "" : "s"})`
            )

            const fallbackTitle =
                title.trim() ||
                originalFilename.replace(/\.pdf$/i, "").trim() ||
                "PDF Study Guide"

            const aiResult = await llm.complete({
                systemPrompt: PDF_SYNTHESIS_SYSTEM_PROMPT,
                untrustedContext: extractedText,
                userPrompt: `Synthesize high-yield Cornell Notes + Mind Map from this ${doc.numPages}-page PDF for course "${course}". Preferred title: "${fallbackTitle}".`,
                expectJson: true,
            })

            const payload = aiResult?.data && typeof aiResult.data === "object" ? aiResult.data : {}
            const cleanCourse = course && course !== "All Courses" ? course : "General"

            // Stage 4: Persist note & invalidate caches
            await report("saving_note", 92, "Saving study suite and updating workspace")

            const savedNote = await noteRepo.create({
                userId: Number(userId),
                course: cleanCourse,
                sourceType: "PDF",
                title: payload.title || fallbackTitle,
                summary: payload.summary || extractedText.slice(0, 180),
                content: extractedText,
                cues: Array.isArray(payload.cues) ? payload.cues : [],
                sections: Array.isArray(payload.sections) ? payload.sections : [],
                keyTakeaway: payload.keyTakeaway || "",
                mindMap: payload.mindMap || { center: payload.title || fallbackTitle, nodes: [] },
            })

            try {
                await cache.delByPrefix(`dash:${userId}:`)
                await cache.delByPrefix(`notes:${userId}:`)
            } catch (cacheErr) {
                logger.error("PDF pipeline cache invalidation non-fatal error:", cacheErr.message)
            }

            try {
                await xpGranter(userId, "CHAT_SESSION")
            } catch (xpErr) {
                logger.error("PDF pipeline XP non-fatal error:", xpErr.message)
            }

            await report("completed", 100, "Study suite ready")

            return {
                note: savedNote,
                stats: {
                    numPages: doc.numPages,
                    ocrApplied,
                    ocrPagesProcessed,
                    ocrTruncated,
                },
                meta: {
                    model: aiResult?.model,
                    keySlot: aiResult?.keySlot,
                    latencyMs: aiResult?.latencyMs,
                },
            }
        } finally {
            await safeUnlinkPdf(filePath)
        }
    }

    return { run }
}

const defaultPdfSynthesisPipeline = createPdfSynthesisPipeline()
export default defaultPdfSynthesisPipeline
