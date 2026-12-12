import fs from "fs"
import defaultLlmRouter from "../../adapters/llm/llmRouter.js"
import {
    extractTextFromImages,
    validateImageBuffer,
    DEFAULT_MAX_OCR_IMAGES,
} from "../../adapters/media/ocrEngine.js"
import defaultRedisAdapter from "../../adapters/cache/redisAdapter.js"
import { noteRepository } from "../../repositories/batch1.repository.js"
import { ApiError } from "../../utils/Async.js"
import { grantXP } from "../xpService.js"
import logger from "../../logger/index.js"

const MAX_OCR_CONTEXT_CHARS = Number(process.env.PHOTO_OCR_MAX_CHARS || 48_000)

const PHOTO_OCR_SYSTEM_PROMPT = `You are StudeQ AI Academic Architect specializing in transforming OCR text from handwritten notes, textbook pages, and whiteboard photos into structured study guides.
OCR text may contain minor character noise — reconstruct formulas and terminology accurately without inventing unsupported facts.
Return ONLY valid JSON with exact shape:
{
  "title": "Concise Module Title",
  "summary": "2-sentence overview grounded in the photographed notes",
  "cues": ["Recall Question 1?", "Recall Question 2?"],
  "sections": [
    { "heading": "Section Title", "body": "Clear explanation citing [Photo N] when relevant", "highlight": "Key phrase" }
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

export const safeUnlinkFiles = async (filePaths = []) => {
    const list = Array.isArray(filePaths) ? filePaths : [filePaths]
    for (const filePath of list) {
        if (!filePath) continue
        try {
            await fs.promises.unlink(filePath)
        } catch {
            // non-fatal temp file cleanup
        }
    }
}

export const buildBalancedOcrContext = (imageResults = [], maxChars = MAX_OCR_CONTEXT_CHARS) => {
    const formatted = imageResults
        .filter((img) => img?.text && String(img.text).trim())
        .map((img) => `[Photo ${img.imageIndex}: ${img.filename}]\n${String(img.text).trim()}`)

    const joined = formatted.join("\n\n")
    if (joined.length <= maxChars) return joined

    const perImageBudget = Math.max(300, Math.floor(maxChars / Math.max(1, formatted.length)) - 16)
    return formatted
        .map((entry) => (entry.length > perImageBudget ? `${entry.slice(0, perImageBudget)}...` : entry))
        .join("\n\n")
        .slice(0, maxChars)
}

/**
 * Dedicated Photo OCR Synthesis Pipeline (up to 5 photos per study suite).
 * Completely isolated from PDF, YouTube, Audio Rec, Paste, and Topic pipelines.
 */
export const createPhotoOcrPipeline = ({
    llm = defaultLlmRouter,
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    ocrExtractor = extractTextFromImages,
    xpGranter = grantXP,
    maxImages = DEFAULT_MAX_OCR_IMAGES,
} = {}) => {
    const run = async ({
        userId,
        title = "",
        course = "General",
        files = [],
        onProgress = null,
    }) => {
        const tempPaths = (Array.isArray(files) ? files : [])
            .map((f) => f?.filePath)
            .filter(Boolean)

        const report = async (stage, progress, stageMeta) => {
            if (typeof onProgress === "function") {
                try {
                    await onProgress({ stage, progress, stageMeta })
                } catch (err) {
                    logger.warn("Photo OCR pipeline progress callback failed:", err.message)
                }
            }
        }

        try {
            await report("validating_images", 12, "Validating uploaded photo signatures and limits")

            if (!Array.isArray(files) || files.length === 0) {
                throw createCodedError(400, "Please upload at least one photo for OCR synthesis.", "MISSING_IMAGE_FILES")
            }
            if (files.length > maxImages) {
                throw createCodedError(
                    400,
                    `You can upload up to ${maxImages} photos per synthesis session.`,
                    "MAX_IMAGES_EXCEEDED"
                )
            }

            const loadedItems = []
            for (let i = 0; i < files.length; i++) {
                const f = files[i]
                const filename = String(f?.originalFilename || f?.originalname || `photo-${i + 1}`)
                let buffer = null
                if (f?.fileBuffer && (Buffer.isBuffer(f.fileBuffer) || f.fileBuffer instanceof Uint8Array)) {
                    buffer = Buffer.isBuffer(f.fileBuffer) ? f.fileBuffer : Buffer.from(f.fileBuffer)
                } else if (f?.filePath) {
                    try {
                        buffer = await fs.promises.readFile(f.filePath)
                    } catch {
                        throw createCodedError(
                            404,
                            `Uploaded photo "${filename}" is no longer available on disk.`,
                            "IMAGE_FILE_MISSING"
                        )
                    }
                }
                validateImageBuffer(buffer, { filename })
                loadedItems.push({ buffer, filename })
            }

            await report(
                "extracting_ocr",
                35,
                `Running OCR across ${loadedItems.length} photo${loadedItems.length === 1 ? "" : "s"}`
            )

            const ocrResult = await ocrExtractor(loadedItems, {
                maxImages,
                onImageProgress: async ({ imageIndex, totalImages }) => {
                    const pct = 35 + Math.round((imageIndex / Math.max(1, totalImages)) * 28)
                    await report("extracting_ocr", pct, `OCR scanned photo ${imageIndex}/${totalImages}`)
                },
            })

            const contextText = buildBalancedOcrContext(ocrResult.images)
            if (!contextText.trim()) {
                throw createCodedError(
                    422,
                    "No readable text could be extracted from the uploaded photo(s).",
                    "OCR_EMPTY_TEXT"
                )
            }

            await report(
                "synthesizing_notes",
                72,
                `Synthesizing Cornell Notes & Mind Map from ${ocrResult.imageCount} photo${ocrResult.imageCount === 1 ? "" : "s"}`
            )

            const firstFileBase = String(loadedItems[0]?.filename || "")
                .replace(/\.(png|jpe?g|webp)$/i, "")
                .trim()
            const fallbackTitle = title.trim() || firstFileBase || "Photo OCR Study Notes"

            const aiResult = await llm.complete({
                systemPrompt: PHOTO_OCR_SYSTEM_PROMPT,
                untrustedContext: contextText,
                userPrompt: `Synthesize high-yield Cornell Notes + Mind Map from these ${ocrResult.imageCount} photographed study pages for course "${course}". Preferred title: "${fallbackTitle}".`,
                expectJson: true,
            })

            const payload = aiResult?.data && typeof aiResult.data === "object" ? aiResult.data : {}
            const cleanCourse = course && course !== "All Courses" ? course : "General"

            await report("saving_note", 90, "Saving study suite and updating workspace")

            const savedNote = await noteRepo.create({
                userId: Number(userId),
                course: cleanCourse,
                sourceType: "Photo OCR",
                title: payload.title || fallbackTitle,
                summary: payload.summary || contextText.slice(0, 180),
                content: contextText,
                cues: Array.isArray(payload.cues) ? payload.cues : [],
                sections: Array.isArray(payload.sections) ? payload.sections : [],
                keyTakeaway: payload.keyTakeaway || "",
                mindMap: payload.mindMap || { center: payload.title || fallbackTitle, nodes: [] },
            })

            try {
                await cache.delByPrefix(`dash:${userId}:`)
                await cache.delByPrefix(`notes:${userId}:`)
            } catch (cacheErr) {
                logger.error("Photo OCR pipeline cache invalidation non-fatal error:", cacheErr.message)
            }

            try {
                await xpGranter(userId, "CHAT_SESSION")
            } catch (xpErr) {
                logger.error("Photo OCR pipeline XP non-fatal error:", xpErr.message)
            }

            await report("completed", 100, "Study suite ready")

            return {
                note: savedNote,
                stats: {
                    imageCount: ocrResult.imageCount,
                    totalChars: ocrResult.totalChars,
                    imagesProcessed: ocrResult.images.length,
                },
                meta: {
                    model: aiResult?.model,
                    keySlot: aiResult?.keySlot,
                    latencyMs: aiResult?.latencyMs,
                },
            }
        } finally {
            await safeUnlinkFiles(tempPaths)
        }
    }

    return { run }
}

const defaultPhotoOcrPipeline = createPhotoOcrPipeline()
export default defaultPhotoOcrPipeline
