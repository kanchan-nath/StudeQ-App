import { Queue } from "bullmq"
import crypto from "crypto"
import { Redis } from "ioredis"
import logger from "../logger/index.js"

let connection = null
let aiResponseQueueInstance = null

const getAIResponseQueue = () => {
    if (aiResponseQueueInstance) return aiResponseQueueInstance

    connection = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
        maxRetriesPerRequest: null,
        tls: process.env.REDIS_URL?.startsWith("rediss://") ? {} : undefined,
        lazyConnect: true,
    })
    connection.on("error", (err) => {
        logger.error("AI Queue Redis error:", err.message)
    })

    aiResponseQueueInstance = new Queue("ai-response-handler", { connection })
    return aiResponseQueueInstance
}

const AIResponseQueue = async (userId, data) => {
    if (!userId) {
        throw new Error("AIResponseQueue: userId is required")
    }

    const queue = getAIResponseQueue()
    logger.info("Queue created:", queue.name)

    const jobData = { userId, data }
    const jobId = crypto
        .createHash("sha256")
        .update(userId + JSON.stringify(data))
        .digest("hex")

    try {
        await queue.add("ai-response-handler", jobData, {
            attempts: 3,
            backoff: {
                type: "exponential",
                delay: 1000,
            },
            removeOnComplete: true,
            removeOnFail: {
                age: 24 * 3600,
                count: 1000,
            },
            jobId,
        })
    } catch (error) {
        logger.error(`Failed to queue AI response job for user ${userId}:`, error)
        throw error
    }
}

export const closeAIResponseQueue = async () => {
    if (aiResponseQueueInstance) {
        await aiResponseQueueInstance.close()
        aiResponseQueueInstance = null
    }
    if (connection) {
        connection.disconnect()
        connection = null
    }
}

export { AIResponseQueue }
