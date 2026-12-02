import crypto from "crypto"
import { extractPagesFromPdfBuffer } from "../adapters/media/pdfParser.js"
import defaultVectorStore from "../adapters/rag/vectorStore.js"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { ragRepository } from "../repositories/batch2.repository.js"
import { ApiError } from "../utils/Async.js"

export const splitPagesIntoChunks = (pages = [], chunkSize = 900, overlap = 150) => {
    const chunks = []
    let chunkIndex = 0
    for (const p of pages) {
        const text = String(p.text || "").trim()
        if (!text) continue
        let cursor = 0
        while (cursor < text.length) {
            const slice = text.slice(cursor, cursor + chunkSize).trim()
            if (slice) {
                chunks.push({ pageNumber: p.pageNumber, chunkIndex, text: slice })
                chunkIndex += 1
            }
            if (cursor + chunkSize >= text.length) break
            cursor += Math.max(100, chunkSize - overlap)
        }
    }
    return chunks
}

export const extractCitationPages = (answerText = "") => {
    const pages = new Set()
    const regex = /\[(?:p\.?\s*|Page\s*)(\d+)\]/gi
    let match
    while ((match = regex.exec(String(answerText))) !== null) {
        const num = Number(match[1])
        if (Number.isInteger(num) && num > 0) pages.add(num)
    }
    return Array.from(pages).sort((a, b) => a - b)
}

const MODE_PROMPTS = {
    strict: "Answer strictly from the numbered <source page='N'> passages. Cite page numbers inline as [p. N]. If unsupported by sources, reply 'Not found in uploaded sources.'",
    socratic: "Guide the student step by step with Socratic questions grounded strictly in <source page='N'> passages, citing [p. N].",
    intuitive: "Explain intuitively with concrete analogies anchored strictly to <source page='N'> passages and inline [p. N] citations.",
}

export const createRagService = ({
    ragRepo = ragRepository,
    vectorStore = defaultVectorStore,
    llm = defaultLlmRouter,
    cache = defaultRedisAdapter,
    pdfExtractor = extractPagesFromPdfBuffer,
} = {}) => {
    const uploadAndIndexDocument = async ({ userId, title, course = "Organic Chemistry II", file = null, rawText = "" }) => {
        let pages = []
        if (file?.buffer) {
            pages = await pdfExtractor(file.buffer)
        } else if (rawText?.trim()) {
            pages = [{ pageNumber: 1, text: rawText.trim() }]
        }

        if (!pages.length) {
            throw new ApiError(400, "Upload a readable PDF or provide source text to index")
        }

        const cleanTitle = title?.trim() || file?.originalname || "Indexed Study Source.pdf"
        const cleanCourse = course && course !== "All Courses" ? course : "Organic Chemistry II"
        const pageExcerpts = {}
        for (const p of pages) {
            pageExcerpts[String(p.pageNumber)] = `Page ${p.pageNumber} — ${p.text.slice(0, 600)}`
        }

        const chunks = splitPagesIntoChunks(pages)
        const doc = await ragRepo.createDocument({
            userId: Number(userId),
            course: cleanCourse,
            title: cleanTitle,
            mimeType: file?.mimetype || "application/pdf",
            pages: pages.length,
            vectors: chunks.length,
            pageExcerpts,
            messages: [
                {
                    role: "assistant",
                    text: `Indexed ${pages.length} page(s) (${chunks.length} chunks). Ask any question and tap citation chips like [p. 1] to inspect exact passages.`,
                    citations: [pages[0].pageNumber],
                },
            ],
        })

        try {
            await ragRepo.insertChunks(
                chunks.map((c) => ({
                    userId: Number(userId),
                    docId: doc._id,
                    ...c,
                }))
            )
            await vectorStore.upsertChunks({ userId, docId: doc._id, chunks })
        } catch (err) {
            await ragRepo.deleteDocOwned({ docId: doc._id, userId })
            throw err
        }

        await cache.delByPrefix(`dash:${userId}:`)
        return doc
    }

    const listDocuments = ({ userId, course = "All Courses" }) =>
        ragRepo.findDocsByUser({ userId, course })

    const getDocumentDetail = async ({ docId, userId }) => {
        const doc = await ragRepo.findDocOwned({ docId, userId })
        if (!doc) throw new ApiError(404, "RAG document not found")
        return doc
    }

    const getPageExcerpt = async ({ docId, userId, pageNumber }) => {
        const doc = await getDocumentDetail({ docId, userId })
        const key = String(pageNumber)
        const excerpt =
            doc.pageExcerpts instanceof Map ? doc.pageExcerpts.get(key) : doc.pageExcerpts?.[key]
        if (!excerpt) throw new ApiError(404, `Page ${pageNumber} not indexed`)
        return { pageNumber: Number(pageNumber), excerpt }
    }

    const askQuestion = async ({ docId, userId, query, mode = "strict" }) => {
        const doc = await getDocumentDetail({ docId, userId })
        const queryHash = crypto
            .createHash("sha256")
            .update(`${mode}:${query.trim().toLowerCase()}`)
            .digest("hex")
            .slice(0, 16)
        const cacheKey = `rag:q:${docId}:${queryHash}`

        let cachedAnswer = await cache.getJson(cacheKey)
        let answerPayload

        if (cachedAnswer) {
            answerPayload = { ...cachedAnswer, cached: true }
        } else {
            const docChunks = await ragRepo.findChunksByDoc({ docId, userId })
            const topChunks = await vectorStore.hybridQuery({
                userId,
                docId,
                query,
                fallbackChunks: docChunks,
                topK: 5,
            })

            const groundedXml = topChunks
                .map((c) => `<source page="${c.pageNumber}">${c.text}</source>`)
                .join("\n")

            const aiRes = await llm.complete({
                systemPrompt: MODE_PROMPTS[mode] || MODE_PROMPTS.strict,
                untrustedContext: groundedXml,
                userPrompt: query,
                expectJson: false,
            })

            const text = String(aiRes?.rawText || "").trim()
            let citations = extractCitationPages(text)
            if (!citations.length && topChunks.length) {
                citations = Array.from(new Set(topChunks.slice(0, 2).map((c) => c.pageNumber)))
            }

            answerPayload = {
                text,
                citations,
                sourcesUsed: topChunks.length,
                cached: false,
            }
            await cache.setJson(cacheKey, answerPayload, 86400)
        }

        const updatedDoc = await ragRepo.appendMessages({
            docId,
            userId,
            newMessages: [
                { role: "user", text: query, citations: [] },
                { role: "assistant", text: answerPayload.text, citations: answerPayload.citations },
            ],
        })

        return {
            answer: answerPayload,
            document: updatedDoc,
        }
    }

    const deleteDocument = async ({ docId, userId }) => {
        const deleted = await ragRepo.deleteDocOwned({ docId, userId })
        if (!deleted) throw new ApiError(404, "RAG document not found")
        await cache.delByPrefix(`rag:q:${docId}:`)
        await cache.delByPrefix(`dash:${userId}:`)
        return deleted
    }

    return {
        uploadAndIndexDocument,
        listDocuments,
        getDocumentDetail,
        getPageExcerpt,
        askQuestion,
        deleteDocument,
    }
}

const defaultRagService = createRagService()
export default defaultRagService
