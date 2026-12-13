import defaultLlmRouter from "../../adapters/llm/llmRouter.js"
import {
    fetchYouTubeTranscript,
    parseYouTubeVideoId,
} from "../../adapters/media/youtubeTranscript.js"
import defaultRedisAdapter from "../../adapters/cache/redisAdapter.js"
import { noteRepository } from "../../repositories/batch1.repository.js"
import { ApiError } from "../../utils/Async.js"
import { grantXP } from "../xpService.js"
import logger from "../../logger/index.js"

const MAX_TRANSCRIPT_CONTEXT_CHARS = Number(process.env.YOUTUBE_TRANSCRIPT_MAX_CHARS || 48_000)

const YOUTUBE_SYSTEM_PROMPT = `You are StudeQ AI Academic Architect specializing in transforming YouTube lecture transcripts into structured Cornell study notes and Mind Maps.
Ground every section in the timestamped transcript provided and cite key moments using [MM:SS] timestamps.
Return ONLY valid JSON with exact shape:
{
  "title": "Concise Lecture Title",
  "summary": "2-sentence overview grounded in the video lecture",
  "cues": ["Recall Question 1?", "Recall Question 2?"],
  "sections": [
    { "heading": "Section Title", "body": "Detailed explanation referencing [MM:SS] timestamps", "highlight": "Key takeaway phrase" }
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

export const formatTimestamp = (totalSec = 0) => {
    const safe = Math.max(0, Math.floor(Number(totalSec) || 0))
    const hrs = Math.floor(safe / 3600)
    const mins = Math.floor((safe % 3600) / 60)
    const secs = safe % 60
    const pad = (n) => String(n).padStart(2, "0")
    if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`
    return `${pad(mins)}:${pad(secs)}`
}

export const buildBalancedTranscriptContext = (
    segments = [],
    maxChars = MAX_TRANSCRIPT_CONTEXT_CHARS
) => {
    const lines = segments
        .filter((s) => s?.text && String(s.text).trim())
        .map((s) => `[${formatTimestamp(s.startSec)}] ${String(s.text).trim()}`)

    const joined = lines.join("\n")
    if (joined.length <= maxChars) return joined

    const headBudget = Math.floor(maxChars * 0.4)
    const midBudget = Math.floor(maxChars * 0.3)
    const tailBudget = Math.max(200, maxChars - headBudget - midBudget - 80)

    const head = joined.slice(0, headBudget)
    const midStart = Math.max(headBudget, Math.floor((joined.length - midBudget) / 2))
    const middle = joined.slice(midStart, midStart + midBudget)
    const tail = joined.slice(Math.max(midStart + midBudget, joined.length - tailBudget))

    return `${head}\n\n[...middle lecture excerpt...]\n\n${middle}\n\n[...final lecture excerpt...]\n\n${tail}`.slice(
        0,
        maxChars
    )
}

/**
 * Dedicated YouTube Lecture Synthesis Pipeline.
 * Completely isolated from PDF, Photo OCR, Audio Rec, Paste, and Topic pipelines.
 */
export const createYouTubePipeline = ({
    llm = defaultLlmRouter,
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    transcriptFetcher = fetchYouTubeTranscript,
    xpGranter = grantXP,
} = {}) => {
    const run = async ({
        userId,
        title = "",
        course = "General",
        sourceUrl = "",
        onProgress = null,
    }) => {
        const report = async (stage, progress, stageMeta) => {
            if (typeof onProgress === "function") {
                try {
                    await onProgress({ stage, progress, stageMeta })
                } catch (err) {
                    logger.warn("YouTube pipeline progress callback failed:", err.message)
                }
            }
        }

        await report("validating_url", 12, "Validating YouTube video URL")

        const videoId = parseYouTubeVideoId(sourceUrl)
        if (!videoId) {
            throw createCodedError(
                400,
                "Please provide a valid YouTube video URL.",
                "INVALID_YOUTUBE_URL"
            )
        }

        await report("fetching_transcript", 38, `Fetching captions for video ${videoId}`)

        const transcript = await transcriptFetcher(sourceUrl)
        const contextText = buildBalancedTranscriptContext(transcript.segments)
        if (!contextText.trim()) {
            throw createCodedError(
                422,
                "No usable transcript text was returned for this YouTube video.",
                "YOUTUBE_NO_CAPTIONS"
            )
        }

        await report(
            "synthesizing_notes",
            72,
            `Synthesizing Cornell Notes & Mind Map from ${transcript.segments.length} caption segments`
        )

        const fallbackTitle =
            title.trim() || transcript.title || `YouTube Lecture (${transcript.videoId})`

        const aiResult = await llm.complete({
            systemPrompt: YOUTUBE_SYSTEM_PROMPT,
            untrustedContext: contextText,
            userPrompt: `Synthesize high-yield Cornell Notes + Mind Map from this YouTube lecture${
                transcript.author ? ` by "${transcript.author}"` : ""
            } for course "${course}". Preferred title: "${fallbackTitle}".`,
            expectJson: true,
        })

        const payload = aiResult?.data && typeof aiResult.data === "object" ? aiResult.data : {}
        const cleanCourse = course && course !== "All Courses" ? course : "General"

        await report("saving_note", 90, "Saving study suite and updating workspace")

        const savedNote = await noteRepo.create({
            userId: Number(userId),
            course: cleanCourse,
            sourceType: "YouTube",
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
            logger.error("YouTube pipeline cache invalidation non-fatal error:", cacheErr.message)
        }

        try {
            await xpGranter(userId, "CHAT_SESSION")
        } catch (xpErr) {
            logger.error("YouTube pipeline XP non-fatal error:", xpErr.message)
        }

        await report("completed", 100, "Study suite ready")

        return {
            note: savedNote,
            stats: {
                videoId: transcript.videoId,
                segmentCount: transcript.segments.length,
                durationSec: transcript.durationSec || 0,
                languageCode: transcript.languageCode || "en",
                isAutoGenerated: Boolean(transcript.isAutoGenerated),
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

const defaultYouTubePipeline = createYouTubePipeline()
export default defaultYouTubePipeline
