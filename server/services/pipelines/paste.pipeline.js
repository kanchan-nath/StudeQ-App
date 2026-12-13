import defaultLlmRouter from "../../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../../adapters/cache/redisAdapter.js"
import { noteRepository } from "../../repositories/batch1.repository.js"
import { ApiError } from "../../utils/Async.js"
import { grantXP } from "../xpService.js"
import logger from "../../logger/index.js"

export const MIN_PASTE_CHARS = 20
export const MAX_PASTE_CHARS = 120_000
const MAX_PASTE_CONTEXT_CHARS = Number(process.env.PASTE_MAX_CONTEXT_CHARS || 48_000)

const PASTE_SYSTEM_PROMPT = `You are StudeQ AI Academic Architect specializing in transforming raw pasted study notes, articles, and lecture excerpts into clean, structured Cornell study notes and Mind Maps.
Stay strictly grounded in the pasted material without fabricating unsupported facts or citations.
Return ONLY valid JSON with exact shape:
{
  "title": "Concise Module Title",
  "summary": "2-sentence overview grounded in the pasted text",
  "cues": ["Recall Question 1?", "Recall Question 2?"],
  "sections": [
    { "heading": "Section Title", "body": "Clear, structured explanation", "highlight": "Key phrase" }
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

/**
 * Strips script/style blocks, raw HTML tags, and non-printable control characters
 * while preserving paragraph breaks and study punctuation.
 */
export const sanitizePastedText = (rawText = "") => {
    const input = String(rawText || "")
    return input
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/\r\n/g, "\n")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/[ \t]{2,}/g, " ")
        .trim()
}

export const buildBalancedPasteContext = (cleanText = "", maxChars = MAX_PASTE_CONTEXT_CHARS) => {
    if (cleanText.length <= maxChars) return cleanText
    const headBudget = Math.floor(maxChars * 0.45)
    const midBudget = Math.floor(maxChars * 0.25)
    const tailBudget = Math.max(200, maxChars - headBudget - midBudget - 70)

    const head = cleanText.slice(0, headBudget)
    const midStart = Math.max(headBudget, Math.floor((cleanText.length - midBudget) / 2))
    const middle = cleanText.slice(midStart, midStart + midBudget)
    const tail = cleanText.slice(Math.max(midStart + midBudget, cleanText.length - tailBudget))

    return `${head}\n\n[...middle section omitted...]\n\n${middle}\n\n[...final section...]\n\n${tail}`.slice(
        0,
        maxChars
    )
}

/**
 * Dedicated Instant-Sync Paste Synthesis Pipeline.
 * Completely isolated from PDF, Photo OCR, YouTube, Audio Rec, and Topic pipelines.
 */
export const createPastePipeline = ({
    llm = defaultLlmRouter,
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    xpGranter = grantXP,
} = {}) => {
    const run = async ({ userId, title = "", course = "General", rawText = "" }) => {
        if (!rawText || !String(rawText).trim()) {
            throw createCodedError(400, "Please paste your study text before synthesizing.", "PASTE_TEXT_EMPTY")
        }
        if (String(rawText).length > MAX_PASTE_CHARS) {
            throw createCodedError(
                413,
                `Pasted text exceeds the ${MAX_PASTE_CHARS.toLocaleString()} character limit.`,
                "PASTE_TEXT_TOO_LONG"
            )
        }

        const sanitized = sanitizePastedText(rawText)
        if (sanitized.length < MIN_PASTE_CHARS) {
            throw createCodedError(
                400,
                `Please paste at least ${MIN_PASTE_CHARS} characters of meaningful study content.`,
                "PASTE_TEXT_TOO_SHORT"
            )
        }

        const contextText = buildBalancedPasteContext(sanitized)
        const wordCount = sanitized.split(/\s+/).filter(Boolean).length
        const fallbackTitle =
            title.trim() ||
            sanitized
                .split(/[\n.!?]/)[0]
                .trim()
                .slice(0, 72) ||
            "Pasted Study Notes"

        const aiResult = await llm.complete({
            systemPrompt: PASTE_SYSTEM_PROMPT,
            untrustedContext: contextText,
            userPrompt: `Synthesize high-yield Cornell Notes + Mind Map from this pasted study material (${wordCount} words) for course "${course}". Preferred title: "${fallbackTitle}".`,
            expectJson: true,
        })

        const payload = aiResult?.data && typeof aiResult.data === "object" ? aiResult.data : {}
        const cleanCourse = course && course !== "All Courses" ? course : "General"

        const savedNote = await noteRepo.create({
            userId: Number(userId),
            course: cleanCourse,
            sourceType: "Paste",
            title: payload.title || fallbackTitle,
            summary: payload.summary || sanitized.slice(0, 180),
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
            logger.error("Paste pipeline cache invalidation non-fatal error:", cacheErr.message)
        }

        try {
            await xpGranter(userId, "CHAT_SESSION")
        } catch (xpErr) {
            logger.error("Paste pipeline XP non-fatal error:", xpErr.message)
        }

        return {
            note: savedNote,
            stats: {
                originalChars: String(rawText).length,
                sanitizedChars: sanitized.length,
                wordCount,
            },
            meta: {
                model: aiResult?.model,
                keySlot: aiResult?.keySlot,
                latencyMs: aiResult?.latencyMs,
            },
        }
    }

    return { run }
}

const defaultPastePipeline = createPastePipeline()
export default defaultPastePipeline
