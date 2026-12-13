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

const INNERTUBE_PLAYER_URL = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"
const ANDROID_CLIENT_VERSION = "20.10.38"
const ANDROID_USER_AGENT = `com.google.android.youtube/${ANDROID_CLIENT_VERSION} (Linux; U; Android 14)`

const ANDROID_HEADERS = {
    "User-Agent": ANDROID_USER_AGENT,
    "Accept-Language": "en-US,en;q=0.9",
}

const WEB_HEADERS = {
    "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}

const createCodedError = (statusCode, message, code) => {
    const err = new ApiError(statusCode, message)
    err.code = code
    return err
}

// Strip XML/HTML markup before decoding entities so literal math like "x < y" is preserved
const decodeHtmlEntities = (str = "") =>
    String(str)
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<\/?(?:s|span|font|b|i|u)\b[^>]*>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, "\"")
        .replace(/&#39;/g, "'")
        .replace(/&#x27;/gi, "'")
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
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

const downloadTrackSegments = async (bestTrack, { fetchImpl, headers }) => {
    if (!bestTrack?.baseUrl) return []

    const captionUrl = bestTrack.baseUrl.includes("fmt=")
        ? bestTrack.baseUrl
        : `${bestTrack.baseUrl}&fmt=json3`

    let segments = []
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
    return segments
}

// Primary strategy: InnerTube ANDROID player endpoint (avoids desktop web PO-token empty timedtext responses)
const fetchPlayerViaInnerTube = async (videoId, { fetchImpl }) => {
    const res = await fetchImpl(INNERTUBE_PLAYER_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...ANDROID_HEADERS,
        },
        body: JSON.stringify({
            context: {
                client: {
                    clientName: "ANDROID",
                    clientVersion: ANDROID_CLIENT_VERSION,
                    hl: "en",
                    gl: "US",
                },
            },
            videoId,
        }),
    })
    if (!res.ok) {
        throw createCodedError(
            502,
            `YouTube InnerTube returned HTTP ${res.status} while loading video metadata.`,
            "YOUTUBE_FETCH_FAILED"
        )
    }
    const raw = await res.text()
    try {
        return JSON.parse(raw)
    } catch {
        return null
    }
}

// Fallback strategy: desktop watch page ytInitialPlayerResponse
const fetchPlayerViaWatchPage = async (videoId, { fetchImpl }) => {
    const watchRes = await fetchImpl(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
        headers: WEB_HEADERS,
    })
    if (!watchRes.ok) {
        throw createCodedError(
            502,
            `YouTube returned HTTP ${watchRes.status} while loading video metadata.`,
            "YOUTUBE_FETCH_FAILED"
        )
    }
    const watchHtml = await watchRes.text()
    return (
        extractBalancedJsonObject(watchHtml, "ytInitialPlayerResponse =") ||
        extractBalancedJsonObject(watchHtml, "var ytInitialPlayerResponse =")
    )
}

/**
 * Extracts timestamped captions from a YouTube video using InnerTube ANDROID
 * as primary (reliable srv3/JSON3 timedtext without web PO-token blocking)
 * with desktop watch page ytInitialPlayerResponse as fallback.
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

    const strategies = [
        { name: "innertube_android", fetchPlayer: fetchPlayerViaInnerTube, headers: ANDROID_HEADERS },
        { name: "watch_page", fetchPlayer: fetchPlayerViaWatchPage, headers: WEB_HEADERS },
    ]

    let lastFetchError = null
    let unavailableError = null
    let chosenMeta = null
    let bestTrack = null
    let segments = []

    for (const strategy of strategies) {
        let playerResponse = null
        try {
            playerResponse = await strategy.fetchPlayer(videoId, { fetchImpl })
        } catch (err) {
            logger.warn(`YouTube ${strategy.name} player fetch error:`, err.message)
            lastFetchError =
                err instanceof ApiError
                    ? err
                    : createCodedError(
                          502,
                          "Unable to reach YouTube right now to fetch captions. Please try again shortly.",
                          "YOUTUBE_FETCH_FAILED"
                      )
            continue
        }

        if (!playerResponse || typeof playerResponse !== "object") continue

        const playabilityStatus = playerResponse?.playabilityStatus?.status
        if (playabilityStatus && ["ERROR", "UNPLAYABLE", "LOGIN_REQUIRED"].includes(playabilityStatus)) {
            const reason =
                playerResponse?.playabilityStatus?.reason ||
                "This YouTube video is unavailable, private, or age-restricted."
            unavailableError = createCodedError(422, reason, "YOUTUBE_VIDEO_UNAVAILABLE")
            // Only retry fallback on LOGIN_REQUIRED; private/deleted videos are definitively unplayable
            if (playabilityStatus !== "LOGIN_REQUIRED") break
            continue
        }

        const videoDetails = playerResponse?.videoDetails || {}
        const tracks = playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks || []
        const candidateTrack = selectBestCaptionTrack(tracks, preferredLangs)

        if (!candidateTrack?.baseUrl) {
            chosenMeta = videoDetails
            continue
        }

        try {
            const downloaded = await downloadTrackSegments(candidateTrack, {
                fetchImpl,
                headers: strategy.headers,
            })
            if (downloaded.length > 0) {
                segments = downloaded
                bestTrack = candidateTrack
                chosenMeta = videoDetails
                break
            }
            logger.warn(`YouTube ${strategy.name} returned empty caption body for ${videoId}, trying next strategy`)
        } catch (err) {
            logger.warn(`YouTube ${strategy.name} caption track fetch failed:`, err.message)
            lastFetchError = createCodedError(
                502,
                "Failed to download captions from YouTube. Please try again.",
                "YOUTUBE_FETCH_FAILED"
            )
        }
    }

    if (segments.length === 0) {
        if (unavailableError) throw unavailableError
        if (lastFetchError && !chosenMeta) throw lastFetchError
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
        title: String(chosenMeta?.title || "").trim(),
        author: String(chosenMeta?.author || "").trim(),
        durationSec: Number(chosenMeta?.lengthSeconds || 0),
        languageCode: bestTrack?.languageCode || "en",
        isAutoGenerated: bestTrack?.kind === "asr",
        segments,
        fullText,
    }
}
