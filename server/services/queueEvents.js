import { QueueEvents } from "bullmq"
import { Redis } from "ioredis"
import { Note } from "../models/note.model.js"
import logger from "../logger/index.js"

let connection = null
let queueEvent = null

const deriveNoteTitle = (text = "") => {
    const firstLine = String(text || "")
        .split("\n")
        .map((s) => s.replace(/^#+\s*/, "").trim())
        .find(Boolean)
    return (firstLine || "AI Synthesized Note").slice(0, 100)
}

export const emitToUserSockets = (userSocketMap, io, userId, eventName, payload) => {
    const sockets = userSocketMap?.get(Number(userId)) || userSocketMap?.get(userId)
    if (!sockets) return 0
    const targets = sockets instanceof Set ? Array.from(sockets) : [sockets]
    for (const socketId of targets) {
        io.to(socketId).emit(eventName, payload)
    }
    return targets.length
}

const aiQueueEvents = async (userSocketMap, io) => {
    if (!process.env.REDIS_URL) {
        logger.warn("REDIS_URL not configured — skipping BullMQ QueueEvents listener")
        return null
    }

    connection = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: null,
        tls: process.env.REDIS_URL?.startsWith("rediss://") ? {} : undefined,
        retryStrategy: (times) => Math.min(times * 2000, 30000),
    })
    connection.on("error", (err) => {
        logger.error("AI QueueEvents Redis error:", err.message)
    })

    queueEvent = new QueueEvents("ai-response-handler", { connection })
    queueEvent.on("error", (err) => {
        logger.error("AI QueueEvents error:", err.message)
    })

    queueEvent.on("progress", ({ jobId, data }) => {
        if (data?.userId) {
            emitToUserSockets(userSocketMap, io, data.userId, "ai-progress", { jobId, ...data })
        }
    })

    queueEvent.on("completed", async (event) => {
        try {
            const { result, userId, content } = event.returnvalue || {}
            if (!result || !userId) return

            const responseData = await Note.create({
                userId: Number(userId),
                title: deriveNoteTitle(result),
                summary: typeof result === "string" ? result : JSON.stringify(result),
                sections: [{ heading: "Key Synthesis", body: String(content || result) }],
                keyTakeaway: deriveNoteTitle(result),
            })

            emitToUserSockets(userSocketMap, io, userId, "ai-response", responseData)
        } catch (err) {
            logger.error("QueueEvents completed handler failed:", err.message)
        }
    })

    queueEvent.on("failed", (event) => {
        logger.error("AI queue job failed:", event?.failedReason || "unknown")
    })

    return queueEvent
}

const closeAIQueueEvents = async () => {
    if (queueEvent) {
        await queueEvent.close()
        queueEvent = null
    }
    if (connection) {
        connection.disconnect()
        connection = null
    }
}

export { aiQueueEvents, closeAIQueueEvents }
