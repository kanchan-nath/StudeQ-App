import logger from "../../logger/index.js"

export const parseYouTubeVideoId = (url = "") => {
    const match = String(url).match(/(?:v=|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{6,15})/)
    return match ? match[1] : null
}

/**
 * Isolates YouTube caption extraction via public timedtext XML fetch without brittle native binaries.
 */
export const fetchYouTubeTranscript = async (url, { fetchImpl = fetch } = {}) => {
    const videoId = parseYouTubeVideoId(url)
    if (!videoId) {
        throw new Error("youtubeTranscript: Invalid YouTube URL")
    }

    try {
        const res = await fetchImpl(
            `https://www.youtube.com/api/timedtext?lang=en&v=${encodeURIComponent(videoId)}`
        )
        if (!res.ok) return { videoId, segments: [] }
        const xml = await res.text()
        const segments = []
        const regex = /<text start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g
        let m
        while ((m = regex.exec(xml)) !== null) {
            const cleanText = m[2]
                .replace(/&amp;/g, "&")
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&#39;/g, "'")
                .replace(/&quot;/g, "\"")
                .replace(/\s+/g, " ")
                .trim()
            if (cleanText) {
                segments.push({ startSec: Math.round(Number(m[1])), text: cleanText })
            }
        }
        return { videoId, segments }
    } catch (err) {
        logger.warn("YouTube transcript fetch fallback:", err.message)
        return { videoId, segments: [] }
    }
}
