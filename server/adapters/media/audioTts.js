import OpenAI from "openai"
import logger from "../../logger/index.js"

/**
 * Isolates AI audio TTS generation behind a clean adapter:
 * uses OpenAI tts-1 when OPENAI_API_KEY is configured, otherwise returns transcript-only mode
 * so client seamlessly plays via Web Speech synthesis with zero crashes.
 */
export const createAudioTtsAdapter = ({ apiKey = process.env.OPENAI_API_KEY } = {}) => {
    let client = null
    const getClient = () => {
        if (!apiKey) return null
        if (!client) client = new OpenAI({ apiKey })
        return client
    }

    const synthesizeDialogueAudio = async (lines = []) => {
        const openai = getClient()
        if (!openai || !lines.length) {
            return { mode: "transcript-only", audioBase64: null }
        }

        try {
            const combined = lines
                .slice(0, 12)
                .map((l) => `${l.speaker}: ${l.line}`)
                .join("\n")
                .slice(0, 4000)

            const mp3 = await openai.audio.speech.create({
                model: "tts-1",
                voice: "nova",
                input: combined,
            })
            const buf = Buffer.from(await mp3.arrayBuffer())
            return {
                mode: "mp3-base64",
                audioBase64: buf.toString("base64"),
            }
        } catch (err) {
            logger.warn("Audio TTS fallback to transcript-only:", err.message)
            return { mode: "transcript-only", audioBase64: null }
        }
    }

    return { synthesizeDialogueAudio }
}

const defaultAudioTtsAdapter = createAudioTtsAdapter()
export default defaultAudioTtsAdapter
