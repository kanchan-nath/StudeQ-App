import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultAudioTts from "../adapters/media/audioTts.js"
import { podcastRepository, ragRepository } from "../repositories/batch2.repository.js"
import { noteRepository } from "../repositories/batch1.repository.js"
import { ApiError } from "../utils/Async.js"

const PODCAST_PROMPT = `Generate a lively 2-host academic podcast dialogue between Maya (Synthesis Expert) and Leo (Exam Strategist).
Return ONLY valid JSON:
{
  "title": "Episode Title",
  "durationSec": 240,
  "transcript": [
    { "timeSec": 10, "speaker": "Maya", "line": "Engaging insight...", "citationPage": 1 }
  ]
}`

export const createPodcastService = ({
    podcastRepo = podcastRepository,
    ragRepo = ragRepository,
    noteRepo = noteRepository,
    llm = defaultLlmRouter,
    tts = defaultAudioTts,
} = {}) => {
    const generateEpisode = async ({ userId, docId = null, noteId = null, topic = "", course = "Organic Chemistry II" }) => {
        let contextText = topic
        let derivedTitle = topic

        if (docId) {
            const doc = await ragRepo.findDocOwned({ docId, userId })
            if (!doc) throw new ApiError(404, "RAG document not found")
            const chunks = await ragRepo.findChunksByDoc({ docId, userId })
            contextText = chunks.slice(0, 8).map((c) => `[p. ${c.pageNumber}] ${c.text}`).join("\n")
            derivedTitle = doc.title.replace(/\.pdf$/i, "")
        } else if (noteId) {
            const note = await noteRepo.findOneOwned({ id: noteId, userId })
            if (!note) throw new ApiError(404, "Note not found")
            contextText = `${note.title}\n${note.summary}\n${note.keyTakeaway}`
            derivedTitle = note.title
        }

        if (!contextText || !contextText.trim()) {
            throw new ApiError(400, "Provide docId, noteId, or topic to generate a podcast")
        }

        const aiRes = await llm.complete({
            systemPrompt: PODCAST_PROMPT,
            untrustedContext: contextText,
            userPrompt: `Create an exam-focused audio overview about "${derivedTitle || "Study Topic"}".`,
            expectJson: true,
        })

        const scriptData = aiRes?.data || {}
        const transcript = Array.isArray(scriptData.transcript) ? scriptData.transcript : []
        const ttsResult = await tts.synthesizeDialogueAudio(transcript)

        return podcastRepo.create({
            userId: Number(userId),
            course,
            docId: docId || null,
            noteId: noteId || null,
            title: scriptData.title || `${derivedTitle} (Dual Host)`,
            durationSec: Number(scriptData.durationSec || 240),
            audioMode: ttsResult.mode,
            audioBase64: ttsResult.audioBase64,
            transcript,
        })
    }

    const listEpisodes = ({ userId, course = "All Courses" }) =>
        podcastRepo.findByUser({ userId, course })

    const getEpisode = async ({ id, userId }) => {
        const ep = await podcastRepo.findOneOwned({ id, userId })
        if (!ep) throw new ApiError(404, "Podcast episode not found")
        return ep
    }

    const interruptHost = async ({ id, userId, question }) => {
        const ep = await getEpisode({ id, userId })
        const context = (ep.transcript || [])
            .map((t) => `[${t.timeSec}s][p.${t.citationPage}] ${t.speaker}: ${t.line}`)
            .join("\n")

        const aiRes = await llm.complete({
            systemPrompt: "Respond in-character as Maya (co-host) concisely answering the student's live interrupt question using the episode transcript, citing [p. N].",
            untrustedContext: context,
            userPrompt: question,
            expectJson: false,
        })

        return {
            speaker: "Maya",
            reply: String(aiRes.rawText || "").trim(),
        }
    }

    return { generateEpisode, listEpisodes, getEpisode, interruptHost }
}

const defaultPodcastService = createPodcastService()
export default defaultPodcastService
