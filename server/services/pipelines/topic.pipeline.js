import defaultLlmRouter from "../../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../../adapters/cache/redisAdapter.js"
import { noteRepository } from "../../repositories/batch1.repository.js"
import { ApiError } from "../../utils/Async.js"
import { grantXP } from "../xpService.js"
import logger from "../../logger/index.js"

export const MIN_TOPIC_CHARS = 3
export const MAX_TOPIC_CHARS = 300
export const MAX_TOPIC_FOCUS_CHARS = 1000
export const ALLOWED_TOPIC_DEPTHS = new Set(["overview", "standard", "exam-deep"])

const DEPTH_INSTRUCTIONS = {
    overview: "Create a crisp high-level overview with 3-4 foundational sections, core definitions, and intuitive mental models.",
    standard: "Create a well-balanced university-level Cornell study guide with 4-6 structured sections, key formulas/mechanisms, and worked intuition.",
    "exam-deep": "Create a comprehensive exam-prep study guide with 6-8 rigorous sections, derivations/edge cases, common exam traps, and high-yield recall cues.",
}

const TOPIC_SYSTEM_PROMPT = `You are StudeQ AI Academic Architect specializing in generating authoritative, structured Cornell study guides and Mind Maps from a student's requested academic topic.
Be precise, pedagogically clear, and honest about nuance without filler.
Return ONLY valid JSON with exact shape:
{
  "title": "Concise Module Title",
  "summary": "2-sentence academic overview of the topic",
  "cues": ["Recall Question 1?", "Recall Question 2?"],
  "sections": [
    { "heading": "Section Title", "body": "Clear academic explanation with concrete examples or formulas", "highlight": "Key takeaway phrase" }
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
 * Dedicated Instant-Sync Topic Synthesis Pipeline.
 * Completely isolated from PDF, Photo OCR, YouTube, Audio Rec, and Paste pipelines.
 */
export const createTopicPipeline = ({
    llm = defaultLlmRouter,
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    xpGranter = grantXP,
} = {}) => {
    const run = async ({
        userId,
        title = "",
        course = "General",
        topic = "",
        depth = "standard",
        focusNotes = "",
    }) => {
        const cleanTopic = String(topic || title || "").replace(/\s+/g, " ").trim()
        if (!cleanTopic) {
            throw createCodedError(400, "Please enter a topic to generate study notes.", "TOPIC_EMPTY")
        }
        if (cleanTopic.length < MIN_TOPIC_CHARS) {
            throw createCodedError(
                400,
                `Topic must be at least ${MIN_TOPIC_CHARS} characters long.`,
                "TOPIC_TOO_SHORT"
            )
        }
        if (cleanTopic.length > MAX_TOPIC_CHARS) {
            throw createCodedError(
                400,
                `Topic cannot exceed ${MAX_TOPIC_CHARS} characters.`,
                "TOPIC_TOO_LONG"
            )
        }

        const normalizedDepth = String(depth || "standard").toLowerCase().trim()
        if (!ALLOWED_TOPIC_DEPTHS.has(normalizedDepth)) {
            throw createCodedError(
                400,
                "Depth must be one of: overview, standard, or exam-deep.",
                "INVALID_TOPIC_DEPTH"
            )
        }

        const cleanFocus = String(focusNotes || "").trim()
        if (cleanFocus.length > MAX_TOPIC_FOCUS_CHARS) {
            throw createCodedError(
                400,
                `Focus instructions cannot exceed ${MAX_TOPIC_FOCUS_CHARS} characters.`,
                "TOPIC_FOCUS_TOO_LONG"
            )
        }

        const fallbackTitle = String(title || "").trim() || cleanTopic
        const cleanCourse = course && course !== "All Courses" ? course : "General"

        const userPrompt = [
            `Generate a Cornell Notes + Mind Map study module on the topic: "${cleanTopic}" for course "${cleanCourse}".`,
            `Depth requirement (${normalizedDepth}): ${DEPTH_INSTRUCTIONS[normalizedDepth]}`,
            cleanFocus ? `Specific syllabus focus / exam areas requested by student: ${cleanFocus}` : "",
            `Preferred title: "${fallbackTitle}".`,
        ]
            .filter(Boolean)
            .join("\n")

        const aiResult = await llm.complete({
            systemPrompt: TOPIC_SYSTEM_PROMPT,
            userPrompt,
            expectJson: true,
        })

        const payload = aiResult?.data && typeof aiResult.data === "object" ? aiResult.data : {}
        const synthesizedBody = Array.isArray(payload.sections)
            ? payload.sections.map((s) => `## ${s.heading}\n${s.body}`).join("\n\n")
            : payload.summary || cleanTopic

        const savedNote = await noteRepo.create({
            userId: Number(userId),
            course: cleanCourse,
            sourceType: "Topic",
            title: payload.title || fallbackTitle,
            summary: payload.summary || `Study guide for ${cleanTopic}`,
            content: synthesizedBody,
            cues: Array.isArray(payload.cues) ? payload.cues : [],
            sections: Array.isArray(payload.sections) ? payload.sections : [],
            keyTakeaway: payload.keyTakeaway || "",
            mindMap: payload.mindMap || { center: payload.title || fallbackTitle, nodes: [] },
        })

        try {
            await cache.delByPrefix(`dash:${userId}:`)
            await cache.delByPrefix(`notes:${userId}:`)
        } catch (cacheErr) {
            logger.error("Topic pipeline cache invalidation non-fatal error:", cacheErr.message)
        }

        try {
            await xpGranter(userId, "CHAT_SESSION")
        } catch (xpErr) {
            logger.error("Topic pipeline XP non-fatal error:", xpErr.message)
        }

        return {
            note: savedNote,
            stats: {
                topic: cleanTopic,
                depth: normalizedDepth,
                hasFocusNotes: Boolean(cleanFocus),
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

const defaultTopicPipeline = createTopicPipeline()
export default defaultTopicPipeline
