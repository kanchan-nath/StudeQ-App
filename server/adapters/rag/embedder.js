import logger from "../../logger/index.js"

const DEFAULT_DIM = 384

/**
 * Deterministic L2-normalized projection vector used in offline test mode
 * or when no external embedding HTTP API key is configured.
 */
export const deterministicEmbed = (text = "", dim = DEFAULT_DIM) => {
    const vec = new Float32Array(dim)
    const words = String(text)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter(Boolean)

    for (const w of words) {
        let hash = 2166136261
        for (let i = 0; i < w.length; i++) {
            hash ^= w.charCodeAt(i)
            hash = Math.imul(hash, 16777619)
        }
        const bucket = Math.abs(hash) % dim
        vec[bucket] += 1
    }

    let norm = 0
    for (let i = 0; i < dim; i++) norm += vec[i] * vec[i]
    norm = Math.sqrt(norm) || 1
    return Array.from(vec, (v) => Number((v / norm).toFixed(6)))
}

/**
 * Render 512MB RAM safe Embedding Adapter.
 * Uses lightweight HTTP API embeddings (~15MB RAM) by default and cleanly supports
 * local ONNX switching later when running on high-RAM hosts.
 */
export const createEmbedderAdapter = ({
    provider = process.env.EMBEDDING_PROVIDER || "api",
    hfToken = process.env.HF_API_TOKEN || "",
    fetchImpl = fetch,
} = {}) => {
    const embedText = async (text) => {
        if (!text || !String(text).trim()) {
            throw new Error("embedder: Non-empty text required")
        }

        if (provider === "api" && hfToken && process.env.NODE_ENV !== "test") {
            try {
                const res = await fetchImpl(
                    "https://api-inference.huggingface.co/pipeline/feature-extraction/BAAI/bge-small-en-v1.5",
                    {
                        method: "POST",
                        headers: {
                            Authorization: `Bearer ${hfToken}`,
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({ inputs: String(text).slice(0, 4000) }),
                    }
                )
                if (res.ok) {
                    const data = await res.json()
                    if (Array.isArray(data) && typeof data[0] === "number") {
                        return data
                    }
                }
            } catch (err) {
                logger.warn("HF API embedder fallback to local projection:", err.message)
            }
        }

        return deterministicEmbed(text)
    }

    return { embedText }
}

const defaultEmbedder = createEmbedderAdapter()
export default defaultEmbedder
