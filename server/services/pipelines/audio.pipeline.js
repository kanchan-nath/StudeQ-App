import fs from "fs"
import defaultLlmRouter from "../../adapters/llm/llmRouter.js"
import {
    transcribeAudioBuffer,
    validateAudioBuffer,
    DEFAULT_MAX_AUDIO_BYTES,
} from "../../adapters/media/audioTranscriber.js"
import { buildBalancedTranscriptContext } from "./youtube.pipeline.js"
import defaultRedisAdapter from "../../adapters/cache/redisAdapter.js"
import { noteRepository } from "../../repositories/batch1.repository.js"
import { ApiError } from "../../utils/Async.js"
import { grantXP } from "../xpService.js"
import logger from "../../logger/index.js"

const MAX_AUDIO_CONTEXT_CHARS = Number(process.env.AUDIO_TRANSCRIPT_MAX_CHARS || 48_000)

const AUDIO_SYSTEM_PROMPT = `You are StudeQ AI Academic Architect specializing in transforming spoken lecture recordings and voice notes into structured Cornell study notes and Mind Maps.
Clean up spoken filler words while staying strictly faithful to the timestamped transcript provided. Cite key moments using [MM:SS] timestamps when helpful.
Return ONLY valid JSON with exact shape:
{
  "title": "Concise Lecture Title",
  "summary": "2-sentence overview grounded in the spoken recording",
  "cues": ["Recall Question 1?", "Recall Question 2?"],
  "sections": [
    { "heading": "Section Title", "body": "Clear explanation referencing [MM:SS] when relevant", "highlight": "Key takeaway phrase" }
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

export const safeUnlinkAudio = async (filePath) => {
    if (!filePath) return
    try {
        await fs.promises.unlink(filePath)
    } catch {
        // non-fatal temp file cleanup
    }
}

/**
 * Dedicated Audio Recording & Upload Synthesis Pipeline (Groq Whisper whisper-large-v3-turbo).
 * Completely isolated from PDF, Photo OCR, YouTube, Paste, and Topic pipelines.
 */
export const createAudioPipeline = ({
    llm = defaultLlmRouter,
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    transcriber = transcribeAudioBuffer,
    xpGranter = grantXP,
    maxBytes = DEFAULT_MAX_AUDIO_BYTES,
} = {}) => {
    const run = async ({
        userId,
        title = "",
        course = "General",
        filePath = null,
        fileBuffer = null,
        originalFilename = "recording.webm",
        onProgress = null,
    }) => {
        const report = async (stage, progress, stageMeta) => {
            if (typeof onProgress === "function") {
                try {
                    await onProgress({ stage, progress, stageMeta })
                } catch (err) {
                    logger.warn("Audio pipeline progress callback failed:", err.message)
                }
            }
        }

        try {
            await report("validating_audio", 12, "Validating audio signature and file size")

            let buffer = null
            if (fileBuffer && (Buffer.isBuffer(fileBuffer) || fileBuffer instanceof Uint8Array)) {
                buffer = Buffer.isBuffer(fileBuffer) ? fileBuffer : Buffer.from(fileBuffer)
            } else if (filePath) {
                try {
                    buffer = await fs.promises.readFile(filePath)
                } catch {
                    throw createCodedError(
                        404,
                        `Uploaded audio "${originalFilename}" is no longer available on disk.`,
                        "AUDIO_FILE_MISSING"
                    )
                }
            }

            const validated = validateAudioBuffer(buffer, { filename: originalFilename, maxBytes })

            await report(
                "transcribing_audio",
                40,
                `Transcribing ${validated.format.toUpperCase()} audio with Whisper`
            )

            const transcript = await transcriber(validated.buffer, {
                filename: originalFilename,
                maxBytes,
            })

            const contextText = buildBalancedTranscriptContext(
                transcript.segments,
                MAX_AUDIO_CONTEXT_CHARS
            )
            if (!contextText.trim()) {
                throw createCodedError(
                    422,
                    "No usable speech was transcribed from this audio recording.",
                    "AUDIO_TRANSCRIPT_EMPTY"
                )
            }

            await report(
                "synthesizing_notes",
                72,
                "Synthesizing Cornell Notes & Mind Map from audio transcript"
            )

            const baseFileName = String(originalFilename || "")
                .replace(/\.(mp3|wav|m4a|mp4|webm|ogg|flac)$/i, "")
                .trim()
            const fallbackTitle = title.trim() || baseFileName || "Audio Lecture Notes"

            const aiResult = await llm.complete({
                systemPrompt: AUDIO_SYSTEM_PROMPT,
                untrustedContext: contextText,
                userPrompt: `Synthesize high-yield Cornell Notes + Mind Map from this spoken audio recording for course "${course}". Preferred title: "${fallbackTitle}".`,
                expectJson: true,
            })

            const payload = aiResult?.data && typeof aiResult.data === "object" ? aiResult.data : {}
            const cleanCourse = course && course !== "All Courses" ? course : "General"

            await report("saving_note", 90, "Saving study suite and updating workspace")

            const savedNote = await noteRepo.create({
                userId: Number(userId),
                course: cleanCourse,
                sourceType: "Audio Rec",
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
                logger.error("Audio pipeline cache invalidation non-fatal error:", cacheErr.message)
            }

            try {
                await xpGranter(userId, "CHAT_SESSION")
            } catch (xpErr) {
                logger.error("Audio pipeline XP non-fatal error:", xpErr.message)
            }

            await report("completed", 100, "Study suite ready")

            return {
                note: savedNote,
                stats: {
                    format: transcript.format || validated.format,
                    durationSec: transcript.durationSec || 0,
                    language: transcript.language || "en",
                    segmentCount: transcript.segments?.length || 1,
                    whisperModel: transcript.model,
                },
                meta: {
                    model: aiResult?.model,
                    keySlot: aiResult?.keySlot,
                    latencyMs: aiResult?.latencyMs,
                },
            }
        } finally {
            await safeUnlinkAudio(filePath)
        }
    }

    return { run }
}

const defaultAudioPipeline = createAudioPipeline()
export default defaultAudioPipeline
