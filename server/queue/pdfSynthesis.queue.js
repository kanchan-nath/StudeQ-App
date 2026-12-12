import { Queue } from "bullmq"
import { Redis } from "ioredis"
import logger from "../logger/index.js"
import { ApiError } from "../utils/Async.js"

export const PDF_SYNTHESIS_QUEUE_NAME = "pdf-synthesis"

let queueConnection = null
let pdfSynthesisQueue = null

export const getPdfSynthesisQueue = ({ QueueClass = Queue, RedisClass = Redis } = {}) => {
    if (pdfSynthesisQueue) return pdfSynthesisQueue

    const redisUrl = process.env.REDIS_URL
    if (!redisUrl) {
        const err = new ApiError(
            503,
            "PDF synthesis background queue is unavailable (REDIS_URL not configured)."
        )
        err.code = "QUEUE_UNAVAILABLE"
        throw err
    }

    queueConnection = new RedisClass(redisUrl, {
        maxRetriesPerRequest: null,
        tls: redisUrl.startsWith("rediss://") ? {} : undefined,
        retryStrategy: (times) => Math.min(times * 1000, 15000),
    })
    queueConnection?.on?.("error", (err) => {
        logger.error("PDF Synthesis Queue Redis error:", err.message)
    })

    pdfSynthesisQueue = new QueueClass(PDF_SYNTHESIS_QUEUE_NAME, {
        connection: queueConnection,
    })

    return pdfSynthesisQueue
}

export const enqueuePdfSynthesisJob = async (
    payload,
    { getQueue = getPdfSynthesisQueue } = {}
) => {
    if (!payload?.jobId || !payload?.userId) {
        throw new ApiError(400, "enqueuePdfSynthesisJob requires jobId and userId")
    }

    const queue = getQueue()
    try {
        await queue.add("pdf-synthesize", payload, {
            jobId: payload.jobId,
            attempts: 3,
            backoff: {
                type: "exponential",
                delay: 2000,
            },
            removeOnComplete: {
                age: 24 * 3600,
                count: 500,
            },
            removeOnFail: {
                age: 48 * 3600,
                count: 1000,
            },
        })
        return { jobId: payload.jobId }
    } catch (err) {
        logger.error(`Failed to enqueue PDF synthesis job ${payload.jobId}:`, err.message)
        const queueErr = new ApiError(
            503,
            "Could not queue PDF synthesis job. Please retry in a moment."
        )
        queueErr.code = "QUEUE_ENQUEUE_FAILED"
        throw queueErr
    }
}

export const closePdfSynthesisQueue = async () => {
    if (pdfSynthesisQueue) {
        await pdfSynthesisQueue.close()
        pdfSynthesisQueue = null
    }
    if (queueConnection) {
        queueConnection.disconnect()
        queueConnection = null
    }
}
