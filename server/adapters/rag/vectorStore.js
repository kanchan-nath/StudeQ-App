import { Pinecone } from "@pinecone-database/pinecone"
import logger from "../../logger/index.js"
import defaultEmbedder from "./embedder.js"

/**
 * Pure keyword/BM25-style TF scorer used for exact technical acronym hits & offline fallback.
 */
export const scoreKeywordChunks = (query = "", chunks = []) => {
    const terms = String(query)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((t) => t.length > 1)

    if (!terms.length || !chunks.length) return []

    return chunks
        .map((chunk) => {
            const haystack = String(chunk.text || "").toLowerCase()
            let score = 0
            for (const term of terms) {
                if (haystack.includes(term)) score += 1
            }
            return { ...chunk, keywordScore: score / terms.length }
        })
        .filter((c) => c.keywordScore > 0)
        .sort((a, b) => b.keywordScore - a.keywordScore)
}

/**
 * Reciprocal Rank Fusion merges semantic dense hits & keyword hits into unified grounded ranking.
 */
export const reciprocalRankFusion = (semanticList = [], keywordList = [], k = 60, topN = 5) => {
    const merged = new Map()

    const accumulate = (list) => {
        list.forEach((item, rank) => {
            const key = `${item.docId || ""}:${item.pageNumber || 1}:${item.chunkIndex ?? rank}`
            const existing = merged.get(key) || { ...item, rrfScore: 0 }
            existing.rrfScore += 1 / (k + rank + 1)
            merged.set(key, existing)
        })
    }

    accumulate(semanticList)
    accumulate(keywordList)

    return Array.from(merged.values())
        .sort((a, b) => b.rrfScore - a.rrfScore)
        .slice(0, topN)
}

export const createVectorStoreAdapter = ({
    apiKey = process.env.PINECONE_API_KEY,
    indexName = process.env.PINECONE_INDEX_NAME || "studeq",
    embedder = defaultEmbedder,
    PineconeClass = Pinecone,
} = {}) => {
    let indexInstance = null

    const getIndex = () => {
        if (!apiKey || process.env.NODE_ENV === "test") return null
        if (!indexInstance) {
            const pc = new PineconeClass({ apiKey })
            indexInstance = pc.index(indexName)
        }
        return indexInstance
    }

    const upsertChunks = async ({ userId, docId, chunks = [] }) => {
        const index = getIndex()
        if (!index || !chunks.length) return { upserted: chunks.length, target: "mongo-only" }

        try {
            const vectors = []
            for (const c of chunks) {
                const values = await embedder.embedText(c.text)
                vectors.push({
                    id: `${docId}_chunk_${c.chunkIndex}`,
                    values,
                    metadata: {
                        docId: String(docId),
                        userId: Number(userId),
                        pageNumber: Number(c.pageNumber || 1),
                        chunkIndex: Number(c.chunkIndex || 0),
                        text: String(c.text).slice(0, 1500),
                    },
                })
            }
            await index.namespace(`user_${userId}`).upsert(vectors)
            return { upserted: vectors.length, target: "pinecone+mongo" }
        } catch (err) {
            logger.warn("Pinecone upsert skipped (Mongo fallback active):", err.message)
            return { upserted: chunks.length, target: "mongo-fallback" }
        }
    }

    const hybridQuery = async ({ userId, docId, query, fallbackChunks = [], topK = 5 }) => {
        let semanticHits = []
        const index = getIndex()

        if (index) {
            try {
                const vector = await embedder.embedText(query)
                const res = await index.namespace(`user_${userId}`).query({
                    vector,
                    topK: 8,
                    includeMetadata: true,
                    ...(docId ? { filter: { docId: { $eq: String(docId) } } } : {}),
                })
                semanticHits = (res?.matches || []).map((m) => ({
                    docId: m.metadata?.docId || docId,
                    pageNumber: Number(m.metadata?.pageNumber || 1),
                    chunkIndex: Number(m.metadata?.chunkIndex || 0),
                    text: m.metadata?.text || "",
                    score: m.score || 0,
                }))
            } catch (err) {
                logger.warn("Pinecone query fallback to BM25/Mongo:", err.message)
            }
        }

        const keywordHits = scoreKeywordChunks(query, fallbackChunks).slice(0, 8)
        const fused = reciprocalRankFusion(semanticHits, keywordHits, 60, topK)
        return fused.length ? fused : fallbackChunks.slice(0, topK)
    }

    return { upsertChunks, hybridQuery }
}

const defaultVectorStore = createVectorStoreAdapter()
export default defaultVectorStore
