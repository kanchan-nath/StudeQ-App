import "./configs/env.js"
import { app } from "./app.js"
import { connectDB } from "./lib/mongoClient.js"
import http from "http"
import net from "net"
import jwt from "jsonwebtoken"
import { ApiError } from "./utils/Async.js"
import { initSocket } from "./lib/socket.js"
import { aiQueueEvents, closeAIQueueEvents } from "./services/queueEvents.js"
import { startAIWorker, stopAIWorker } from "./services/worker.js"
import { startPaymentWorker, stopPaymentWorker } from "./services/paymentWorker.js"
import {
    startPdfSynthesisWorker,
    stopPdfSynthesisWorker,
    shouldStartEmbeddedWorkers,
} from "./worker/pdfSynthesis.worker.js"
import { registerSocketHandlers } from "./services/socketHandler.js"
import logger from "./logger/index.js"
import { shutdownRedis } from "./lib/redisClient.js"
import { closeAIResponseQueue } from "./services/queue.js"
import { closePdfSynthesisQueue } from "./queue/pdfSynthesis.queue.js"
import { disconnectPrisma } from "./lib/prisma.js"
import { shutdownPostHog } from "./adapters/analytics/posthogAdapter.js"
import cookie from "cookie"

const isProd = process.env.NODE_ENV || "production"

const server = http.createServer(app)
const userSocketMap = new Map() //Need to improve more using redis

const io = initSocket(server)
app.set("io", io)
app.set("userSocketMap", userSocketMap)
aiQueueEvents(userSocketMap, io)

export const createSocketAuthMiddleware = ({
    cookieParse = cookie.parse,
    jwtVerify = jwt.verify,
    accessTokenSecret = process.env.ACCESS_TOKEN_SECRET,
} = {}) => (socket, next) => {
    try {
        const rawCookie = socket.handshake.headers.cookie || ""
        const token =
            socket.handshake.auth?.token ||
            socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, "") ||
            cookieParse(rawCookie).accessToken

        if (!token) {
            return next(new Error("Unauthorized: no token"))
        }

        const decodedToken = jwtVerify(token, accessTokenSecret)

        if (!decodedToken?.userId) {
            return next(new Error("Unauthorized: invalid token payload"))
        }
        socket.data.userId = decodedToken.userId
        socket.data.userName = decodedToken.name || decodedToken.email || `Scholar ${decodedToken.userId}`
        next()
    } catch (error) {
        next(new Error(`Unauthorized: ${error.message}`))
    }
}

io.use(createSocketAuthMiddleware())

registerSocketHandlers(io, userSocketMap)

const getAvailablePort = (preferredPort) => {
    return new Promise((resolve, reject) => {
        const tryPort = (port) => {
            const tester = net.createServer()

            tester.once("error", (error) => {
                if (error.code === "EADDRINUSE") {
                    tryPort(port + 1)
                    return
                }

                tester.close(() => reject(error))
            })

            tester.once("listening", () => {
                const address = tester.address()
                tester.close(() => resolve(address.port))
            })

            tester.listen(port, "0.0.0.0")
        }

        tryPort(preferredPort)
    })
}

const preferredPort = Number(process.env.PORT || 2000)
if (!preferredPort) {
    console.error("FATAL: PORT env var not set")
    process.exit(1)
}

let httpServer
let embeddedWorkersStarted = false

const startEmbeddedWorkersOnce = () => {
    if (embeddedWorkersStarted || !shouldStartEmbeddedWorkers()) return
    embeddedWorkersStarted = true
    startAIWorker()
    startPaymentWorker()
    startPdfSynthesisWorker({ userSocketMap, io })
}

const connectMongoWithRetry = async () => {
    try {
        await connectDB()
        console.log("[BOOT] MongoDB connected")
        startEmbeddedWorkersOnce()
    } catch (error) {
        logger.error("MONGO db connection failed (retrying in 30s):", error.message)
        const timer = setTimeout(connectMongoWithRetry, 30000)
        timer.unref()
    }
}

httpServer = server.listen(preferredPort, "0.0.0.0", () => {
    console.log(`Server is running at ${preferredPort}`)
    connectMongoWithRetry()
})

httpServer.on("error", (error) => {
    console.error("HTTP server failed to start", error)
    process.exit(1)
})

const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down gracefully...`)

    io.close(() => logger.info(`Socket.io closed`))
    await stopAIWorker()
    await stopPaymentWorker()
    await stopPdfSynthesisWorker()
    await closeAIQueueEvents()
    await shutdownRedis()
    await closeAIResponseQueue()
    await closePdfSynthesisQueue()
    await shutdownPostHog()
    await disconnectPrisma()
    httpServer?.close(() => {
        logger.info("HTTP server closed")
        process.exit(0)
    })
    setTimeout(() => process.exit(1), 10000)

}

process.on("SIGTERM", () => shutdown("SIGTERM"))
process.on("SIGINT", () => shutdown("SIGINT"))