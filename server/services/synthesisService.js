import fs from "fs"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import { extractPagesFromPdfBuffer } from "../adapters/media/pdfParser.js"
import { extractTextFromImageBuffer } from "../adapters/media/ocrEngine.js"
import { fetchYouTubeTranscript } from "../adapters/media/youtubeTranscript.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { noteRepository } from "../repositories/batch1.repository.js"
import { ApiError } from "../utils/Async.js"

const readUploadedFileBuffer = async (file) => {
    if (!file) return null
    if (file.buffer && Buffer.isBuffer(file.buffer)) return file.buffer
    if (file.path) return fs.promises.readFile(file.path)
    return null
}

const safeUnlinkTempFile = async (file) => {
    if (!file?.path) return
    try {
        await fs.promises.unlink(file.path)
    } catch {
        // non-fatal temp file cleanup
    }
}

const SYNTHESIS_SYSTEM_PROMPT = `You are StudeQ AI Academic Architect.
Return ONLY valid JSON with exact shape:
{
  "title": "Concise Module Title",
  "summary": "2-sentence overview",
  "cues": ["Recall Question 1?", "Recall Question 2?"],
  "sections": [
    { "heading": "Section Title", "body": "Clear explanation", "highlight": "Key phrase" }
  ],
  "keyTakeaway": "Single-sentence high-yield summary",
  "mindMap": {
    "center": "Main Topic",
    "nodes": [
      { "id": "n-1", "label": "Subtopic", "branch": "Category", "detail": "Concise explanation" }
    ]
  }
}`

export const createSynthesisService = ({
    llm = defaultLlmRouter,
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    pdfExtractor = extractPagesFromPdfBuffer,
    ocrExtractor = extractTextFromImageBuffer,
    youtubeExtractor = fetchYouTubeTranscript,
} = {}) => {
    const resolveSourceText = async ({ sourceType, title, rawText, sourceUrl, file }) => {
        if (sourceType === "PDF" && file) {
            const buffer = await readUploadedFileBuffer(file)
            if (buffer) {
                const pages = await pdfExtractor(buffer)
                return pages.map((p) => `[Page ${p.pageNumber}] ${p.text}`).join("\n\n")
            }
        }
        if (sourceType === "Photo OCR" && file) {
            const buffer = await readUploadedFileBuffer(file)
            if (buffer) {
                return ocrExtractor(buffer)
            }
        }
        if (sourceType === "YouTube" && sourceUrl) {
            const { segments } = await youtubeExtractor(sourceUrl)
            if (segments.length) {
                return segments.map((s) => `[${s.startSec}s] ${s.text}`).join(" ")
            }
        }
        return rawText || title || ""
    }

    const synthesizeToNote = async ({
        userId,
        sourceType = "Topic",
        title = "",
        rawText = "",
        sourceUrl = "",
        course = "Organic Chemistry II",
        file = null,
    }) => {
        let extractedText
        try {
            extractedText = await resolveSourceText({ sourceType, title, rawText, sourceUrl, file })
        } finally {
            await safeUnlinkTempFile(file)
        }
        if (!extractedText || !String(extractedText).trim()) {
            throw new ApiError(400, "Provide text, a topic, or a valid file to synthesize")
        }

        const aiResult = await llm.complete({
            systemPrompt: SYNTHESIS_SYSTEM_PROMPT,
            untrustedContext: extractedText,
            userPrompt: `Synthesize high-yield Cornell Notes + Mind Map for course "${course}". Preferred title: "${title || "Auto"}".`,
            expectJson: true,
        })

        const payload = aiResult?.data || {}
        const cleanCourse = course && course !== "All Courses" ? course : "Organic Chemistry II"

        const savedNote = await noteRepo.create({
            userId: Number(userId),
            course: cleanCourse,
            sourceType,
            title: payload.title || title || `${sourceType} Study Guide`,
            summary: payload.summary || extractedText.slice(0, 180),
            content: extractedText,
            cues: Array.isArray(payload.cues) ? payload.cues : [],
            sections: Array.isArray(payload.sections) ? payload.sections : [],
            keyTakeaway: payload.keyTakeaway || "",
            mindMap: payload.mindMap || { center: payload.title || title, nodes: [] },
        })

        await cache.delByPrefix(`dash:${userId}:`)
        await cache.delByPrefix(`notes:${userId}:`)

        return {
            note: savedNote,
            meta: {
                model: aiResult.model,
                keySlot: aiResult.keySlot,
                latencyMs: aiResult.latencyMs,
            },
        }
    }

    return { synthesizeToNote, resolveSourceText }
}

const defaultSynthesisService = createSynthesisService()
export default defaultSynthesisService
