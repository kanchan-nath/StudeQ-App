import { QueueEvents } from "bullmq"
import { Redis } from "ioredis"
import { ApiError } from "../utils/Async.js"
import { titleExtract } from "../controllers/note.controller.js"
import { Note } from "../models/note.model.js"
import logger from "../logger/index.js"

let connection = null
let queueEvent = null

const aiQueueEvents = async (userSocketMap, io) => {
    if (!process.env.REDIS_URL) {
        logger.warn("REDIS_URL not configured — skipping BullMQ QueueEvents listener")
        return null
    }

    connection = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: null,
        tls: process.env.REDIS_URL?.startsWith("rediss://") ? {} : undefined,
    })

    queueEvent = new QueueEvents("ai-response-handler", { connection })

    queueEvent.on("completed", async (event) => {
        console.log("Job Id Finished with ID:", event.jobId)
        const { result, userId, content } = event.returnvalue
        const title = titleExtract(result)

        const responseData = await Note.create({
            userId,
            title,
            content,
            summary: result,
        })

        if (!responseData) {
            throw new ApiError(404, "Data not saved")
        }

        const socketId = userSocketMap.get(userId)
        if (!socketId) {
            throw new ApiError(404, "Invalid Socket Id")
        }

        io.to(socketId).emit("ai-response", responseData)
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
