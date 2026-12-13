import Groq from "groq-sdk"
import { ApiError } from "../../utils/Async.js"
import { getEnvConfig } from "../../configs/env.js"
import logger from "../../logger/index.js"

export const DEFAULT_MAX_AUDIO_BYTES = 25 * 1024 * 1024 // 25 MB
export const MIN_AUDIO_TRANSCRIPT_CHARS = 15
export const WHISPER_MODEL = process.env.GROQ_WHISPER_MODEL || "whisper-large-v3-turbo"

const createCodedError = (statusCode, message, code) => {
    const err = new ApiError(statusCode, message)
    err.code = code
    return err
}

/**
 * Inspects binary magic bytes to identify supported audio containers
 * (WAV, MP3/ID3, OGG, WebM/EBML, M4A/MP4, FLAC) without trusting MIME headers.
 */
export const detectAudioFormat = (buffer) => {
    if (!buffer || buffer.length < 4) return null

    // WAV: RIFF....WAVE
    if (
        buffer.length >= 12 &&
        buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
        buffer[8] === 0x57 && buffer[9] === 0x41 && buffer[10] === 0x56 && buffer[11] === 0x45
    ) {
        return { format: "wav", mime: "audio/wav", ext: "wav" }
    }

    // OGG: OggS
    if (buffer[0] === 0x4f && buffer[1] === 0x67 && buffer[2] === 0x67 && buffer[3] === 0x53) {
        return { format: "ogg", mime: "audio/ogg", ext: "ogg" }
    }

    // WebM / Matroska EBML: 1A 45 DF A3
    if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
        return { format: "webm", mime: "audio/webm", ext: "webm" }
    }

    // FLAC: fLaC
    if (buffer[0] === 0x66 && buffer[1] === 0x4c && buffer[2] === 0x61 && buffer[3] === 0x43) {
        return { format: "flac", mime: "audio/flac", ext: "flac" }
    }

    // MP3 with ID3 tag: "ID3"
    if (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) {
        return { format: "mp3", mime: "audio/mpeg", ext: "mp3" }
    }

    // Raw MPEG audio frame sync: 0xFF 0xE0..0xFF (exclude JPEG 0xFF 0xD8)
    if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) {
        return { format: "mp3", mime: "audio/mpeg", ext: "mp3" }
    }

    // ISO Base Media / M4A / MP4: bytes 4..7 === "ftyp"
    if (
        buffer.length >= 12 &&
        buffer[4] === 0x66 && buffer[5] === 0x74 && buffer[6] === 0x79 && buffer[7] === 0x70
    ) {
        return { format: "m4a", mime: "audio/mp4", ext: "m4a" }
    }

    return null
}

export const validateAudioBuffer = (
    buffer,
    { filename = "recording", maxBytes = DEFAULT_MAX_AUDIO_BYTES } = {}
) => {
    if (!buffer || !(Buffer.isBuffer(buffer) || buffer instanceof Uint8Array)) {
        throw createCodedError(400, `Missing audio data for "${filename}".`, "MISSING_AUDIO_BUFFER")
    }
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
    if (buf.length === 0) {
        throw createCodedError(400, `Audio file "${filename}" is empty (0 bytes).`, "EMPTY_AUDIO_FILE")
    }
    if (buf.length > maxBytes) {
        const mb = Math.round(maxBytes / (1024 * 1024))
        throw createCodedError(
            413,
            `Audio file "${filename}" exceeds the ${mb} MB limit.`,
            "AUDIO_TOO_LARGE"
        )
    }

    const detected = detectAudioFormat(buf)
    if (!detected) {
        throw createCodedError(
            400,
            `File "${filename}" is not a supported audio format (MP3, WAV, M4A, WebM, OGG, or FLAC).`,
            "INVALID_AUDIO_FORMAT"
        )
    }

    return { buffer: buf, ...detected }
}

const defaultGroqClientFactory = (apiKey) => new Groq({ apiKey })

/**
 * Transcribes a validated audio buffer using Groq Whisper (whisper-large-v3-turbo)
 * with key rotation and strict error codes.
 */
export const transcribeAudioBuffer = async (
    buffer,
    {
        filename = "recording.webm",
        maxBytes = DEFAULT_MAX_AUDIO_BYTES,
        apiKeys = null,
        clientFactory = defaultGroqClientFactory,
        model = WHISPER_MODEL,
    } = {}
) => {
    const validated = validateAudioBuffer(buffer, { filename, maxBytes })
    const keys = Array.isArray(apiKeys) ? apiKeys : getEnvConfig().groqKeys || []

    if (!keys.length) {
        throw createCodedError(
            503,
            "Audio transcription is not configured (missing GROQ_API_KEY).",
            "AUDIO_TRANSCRIPTION_UNAVAILABLE"
        )
    }

    const safeName = filename.includes(".") ? filename : `${filename}.${validated.ext}`
    const errors = []

    for (let i = 0; i < keys.length; i++) {
        try {
            const client = clientFactory(keys[i])
            const fileObj = new File([validated.buffer], safeName, { type: validated.mime })
            const response = await client.audio.transcriptions.create({
                file: fileObj,
                model,
                response_format: "verbose_json",
                temperature: 0,
            })

            const rawText = String(response?.text || "").replace(/\s+/g, " ").trim()
            if (rawText.length < MIN_AUDIO_TRANSCRIPT_CHARS) {
                throw createCodedError(
                    422,
                    "No clear speech could be transcribed from this audio recording. Please try a clearer recording.",
                    "AUDIO_TRANSCRIPT_EMPTY"
                )
            }

            const segments = Array.isArray(response?.segments)
                ? response.segments
                      .filter((s) => s?.text && String(s.text).trim())
                      .map((s) => ({
                          startSec: Math.max(0, Math.round(Number(s.start || 0))),
                          text: String(s.text).trim(),
                      }))
                : [{ startSec: 0, text: rawText }]

            return {
                text: rawText,
                segments,
                durationSec: Math.round(Number(response?.duration || 0)),
                language: String(response?.language || "en"),
                format: validated.format,
                model,
                keySlot: i,
            }
        } catch (err) {
            if (err instanceof ApiError) throw err
            const status = err?.status || err?.statusCode || "ERR"
            errors.push(`key[${i}]:${status}:${err.message}`)
            logger.warn(`Groq Whisper transcription failed on key[${i}]:`, err.message)
        }
    }

    throw createCodedError(
        502,
        `Audio transcription failed across configured keys: ${errors.join(" | ")}`,
        "AUDIO_TRANSCRIPTION_FAILED"
    )
}
