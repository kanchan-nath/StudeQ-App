import { Worker } from "bullmq"
import { Redis } from "ioredis"
import { pathToFileURL } from "url"
import { summarizeText } from "../lib/groq/summarizer.js"
import logger from "../logger/index.js"

let workerConnection = null
let aiResponseWorker = null

export const processAIJob = async (job) => {
    const { data, userId } = job.data
    const result = await summarizeText(data)
    const content = job.data.data
    return { result, userId, content }
}

export const startAIWorker = ({ WorkerClass = Worker, RedisClass = Redis } = {}) => {
    if (aiResponseWorker) return aiResponseWorker

    const redisUrl = process.env.REDIS_URL
    if (!redisUrl) {
        logger.warn("REDIS_URL not set — embedded AI worker disabled")
        return null
    }

    workerConnection = new RedisClass(redisUrl, {
        maxRetriesPerRequest: null,
        tls: redisUrl.startsWith("rediss://") ? {} : undefined,
        retryStrategy: (times) => Math.min(times * 2000, 30000),
    })
    workerConnection?.on?.("error", (err) => {
        logger.error("AI Worker Redis error:", err.message)
    })

    aiResponseWorker = new WorkerClass("ai-response-handler", processAIJob, {
        connection: workerConnection,
    })

    aiResponseWorker.on("active", (job) => {
        logger.info(`>>> ACTIVE: ${job.id}`)
    })
    aiResponseWorker.on("completed", (job, result) => {
        logger.info(`>>> COMPLETED: ${job.id}`, { userId: result?.userId })
    })
    aiResponseWorker.on("failed", (job, err) => {
        logger.error(`>>> FAILED: ${job?.id} ${err.message}`)
    })
    aiResponseWorker.on("error", (err) => {
        logger.error("AI Worker runtime error:", err.message)
    })

    logger.info("BullMQ AI worker started")
    return aiResponseWorker
}

export const stopAIWorker = async () => {
    if (aiResponseWorker) {
        await aiResponseWorker.close()
        aiResponseWorker = null
    }
    if (workerConnection) {
        workerConnection.disconnect()
        workerConnection = null
    }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
    startAIWorker()
}
