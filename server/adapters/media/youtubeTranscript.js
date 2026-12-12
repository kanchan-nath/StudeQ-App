import { ApiError } from "../../utils/Async.js"
import logger from "../../logger/index.js"

export const MIN_TRANSCRIPT_CHARS = 20

const ALLOWED_YOUTUBE_HOSTS = new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "www.youtu.be",
])

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/

const createCodedError = (statusCode, message, code) => {
    const err = new ApiError(statusCode, message)
    err.code = code
    return err
}

const decodeHtmlEntities = (str = "") =>
    String(str)
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, "\"")
        .replace(/&#39;/g, "'")
        .replace(/&#x27;/gi, "'")
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()

/**
 * Strictly parses a YouTube video ID from standard watch, short, embed, live, or youtu.be URLs.
 * Rejects non-YouTube domains and malformed IDs.
 */
export const parseYouTubeVideoId = (rawUrl = "") => {
    const input = String(rawUrl || "").trim()
    if (!input) return null

    let parsed
    try {
        const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`
        parsed = new URL(normalized)
    } catch {
        return null
    }

    const host = parsed.hostname.toLowerCase()
    if (!ALLOWED_YOUTUBE_HOSTS.has(host)) return null

    let candidate = null
    if (host === "youtu.be" || host === "www.youtu.be") {
        candidate = parsed.pathname.split("/").filter(Boolean)[0] || null
    } else if (parsed.pathname === "/watch") {
        candidate = parsed.searchParams.get("v")
    } else {
        const parts = parsed.pathname.split("/").filter(Boolean)
        if (["shorts", "embed", "live", "v"].includes(parts[0]) && parts[1]) {
            candidate = parts[1]
        }
    }

    if (!candidate || !VIDEO_ID_REGEX.test(candidate)) return null
    return candidate
}

const extractBalancedJsonObject = (html, marker) => {
    const markerIdx = html.indexOf(marker)
    if (markerIdx === -1) return null
    const startIdx = html.indexOf("{", markerIdx + marker.length)
    if (startIdx === -1) return null

    let depth = 0
    let inString = false
    let escaped = false
    for (let i = startIdx; i < html.length; i++) {
        const ch = html[i]
        if (inString) {
            if (escaped) {
                escaped = false
            } else if (ch === "\\") {
                escaped = true
            } else if (ch === "\"") {
                inString = false
            }
            continue
        }
        if (ch === "\"") {
            inString = true
        } else if (ch === "{") {
            depth++
        } else if (ch === "}") {
            depth--
            if (depth === 0) {
                try {
                    return JSON.parse(html.slice(startIdx, i + 1))
                } catch {
                    return null
                }
            }
        }
    }
    return null
}

const parseJson3Captions = (rawJson) => {
    const data = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson
    const events = Array.isArray(data?.events) ? data.events : []
    const segments = []
    for (const ev of events) {
        if (!Array.isArray(ev?.segs)) continue
        const text = decodeHtmlEntities(ev.segs.map((s) => s?.utf8 || "").join(""))
        if (!text) continue
        const startSec = Math.max(0, Math.round(Number(ev.tStartMs || 0) / 1000))
        segments.push({ startSec, text })
    }
    return segments
}

const parseXmlCaptions = (xml = "") => {
    const segments = []
    const textRegex = /<text\b[^>]*start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/gi
    let match
    while ((match = textRegex.exec(xml)) !== null) {
        const cleanText = decodeHtmlEntities(match[2])
        if (cleanText) {
            segments.push({ startSec: Math.max(0, Math.round(Number(match[1]))), text: cleanText })
        }
    }
    if (segments.length > 0) return segments

    const srv3Regex = /<p\b[^>]*t="(\d+)"[^>]*>([\s\S]*?)<\/p>/gi
    while ((match = srv3Regex.exec(xml)) !== null) {
        const cleanText = decodeHtmlEntities(match[2])
        if (cleanText) {
            segments.push({ startSec: Math.max(0, Math.round(Number(match[1]) / 1000)), text: cleanText })
        }
    }
    return segments
}

const parseCaptionBody = (body = "") => {
    const trimmed = String(body || "").trim()
    if (!trimmed) return []
    if (trimmed.startsWith("{")) {
        try {
            return parseJson3Captions(trimmed)
        } catch {
            return []
        }
    }
    return parseXmlCaptions(trimmed)
}

const selectBestCaptionTrack = (tracks = [], preferredLangs = ["en", "en-US", "en-GB"]) => {
    if (!Array.isArray(tracks) || tracks.length === 0) return null
    const lowerPrefs = preferredLangs.map((l) => l.toLowerCase())

    const matchesLang = (track) => {
        const code = String(track?.languageCode || "").toLowerCase()
        return lowerPrefs.some((p) => code === p || code.startsWith(`${p.split("-")[0]}-`) || code === p.split("-")[0])
    }

    const manualPreferred = tracks.find((t) => t?.baseUrl && t.kind !== "asr" && matchesLang(t))
    if (manualPreferred) return manualPreferred

    const asrPreferred = tracks.find((t) => t?.baseUrl && matchesLang(t))
    if (asrPreferred) return asrPreferred

    const manualAny = tracks.find((t) => t?.baseUrl && t.kind !== "asr")
    if (manualAny) return manualAny

    return tracks.find((t) => t?.baseUrl) || null
}

/**
 * Extracts timestamped captions from a YouTube video via the watch page's
 * ytInitialPlayerResponse captionTracks (supporting JSON3 & XML), with strict
 * error codes and zero silent empty fallbacks.
 */
export const fetchYouTubeTranscript = async (
    url,
    { fetchImpl = fetch, preferredLangs = ["en", "en-US", "en-GB"] } = {}
) => {
    const videoId = parseYouTubeVideoId(url)
    if (!videoId) {
        throw createCodedError(
            400,
            "Please enter a valid YouTube video URL (youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...).",
            "INVALID_YOUTUBE_URL"
        )
    }

    const headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
    }

    let watchHtml = ""
    try {
        const watchRes = await fetchImpl(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
            headers,
        })
        if (!watchRes.ok) {
            throw createCodedError(
                502,
                `YouTube returned HTTP ${watchRes.status} while loading video metadata.`,
                "YOUTUBE_FETCH_FAILED"
            )
        }
        watchHtml = await watchRes.text()
    } catch (err) {
        if (err instanceof ApiError) throw err
        logger.warn("YouTube watch page fetch error:", err.message)
        throw createCodedError(
            502,
            "Unable to reach YouTube right now to fetch captions. Please try again shortly.",
            "YOUTUBE_FETCH_FAILED"
        )
    }

    const playerResponse =
        extractBalancedJsonObject(watchHtml, "ytInitialPlayerResponse =") ||
        extractBalancedJsonObject(watchHtml, "var ytInitialPlayerResponse =")

    const playabilityStatus = playerResponse?.playabilityStatus?.status
    if (playabilityStatus && ["ERROR", "UNPLAYABLE", "LOGIN_REQUIRED"].includes(playabilityStatus)) {
        const reason =
            playerResponse?.playabilityStatus?.reason ||
            "This YouTube video is unavailable, private, or age-restricted."
        throw createCodedError(422, reason, "YOUTUBE_VIDEO_UNAVAILABLE")
    }

    const videoDetails = playerResponse?.videoDetails || {}
    const tracks = playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks || []
    const bestTrack = selectBestCaptionTrack(tracks, preferredLangs)

    let segments = []
    if (bestTrack?.baseUrl) {
        try {
            const captionUrl = bestTrack.baseUrl.includes("fmt=")
                ? bestTrack.baseUrl
                : `${bestTrack.baseUrl}&fmt=json3`
            const capRes = await fetchImpl(captionUrl, { headers })
            if (capRes.ok) {
                segments = parseCaptionBody(await capRes.text())
            }
            if (segments.length === 0 && captionUrl !== bestTrack.baseUrl) {
                const xmlRes = await fetchImpl(bestTrack.baseUrl, { headers })
                if (xmlRes.ok) {
                    segments = parseCaptionBody(await xmlRes.text())
                }
            }
        } catch (err) {
            logger.warn("YouTube caption track fetch failed:", err.message)
            throw createCodedError(
                502,
                "Failed to download captions from YouTube. Please try again.",
                "YOUTUBE_FETCH_FAILED"
            )
        }
    }

    if (segments.length === 0) {
        throw createCodedError(
            422,
            "This YouTube video does not have captions or subtitles available to transcribe.",
            "YOUTUBE_NO_CAPTIONS"
        )
    }

    const fullText = segments.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim()
    if (fullText.length < MIN_TRANSCRIPT_CHARS) {
        throw createCodedError(
            422,
            "The YouTube video captions are too short to synthesize meaningful study notes.",
            "YOUTUBE_TRANSCRIPT_TOO_SHORT"
        )
    }

    return {
        videoId,
        title: String(videoDetails.title || "").trim(),
        author: String(videoDetails.author || "").trim(),
        durationSec: Number(videoDetails.lengthSeconds || 0),
        languageCode: bestTrack?.languageCode || "en",
        isAutoGenerated: bestTrack?.kind === "asr",
        segments,
        fullText,
    }
}
