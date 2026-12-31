import Redis from "ioredis"
import logger from "../logger/index.js"

const redisClient = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
    tls: process.env.REDIS_URL?.startsWith("rediss://") ? {} : undefined,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: (times) => Math.min(times * 2000, 30000),
})

redisClient.on("connect", () => logger.info("Redis connected"))
redisClient.on("ready", () => logger.info(" Redis: ready to accept commands"))
redisClient.on("reconnecting", () => logger.warn("Redis: reconnecting..."))
redisClient.on("end", () => logger.warn("Redis: connection ended permanently"))
redisClient.on("error", (err) => logger.error("Redis error:", err.message))

let inflightReadyPromise = null

// Single-flight lazyConnect handshake so startup callers (e.g. rate-limit-redis) connect cleanly without listener bloat
export const ensureRedisConnected = async (timeoutMs = 1500) => {
    if (redisClient.status === "ready") return true
    if (
        redisClient.status === "end" ||
        redisClient.status === "close" ||
        redisClient.status === "reconnecting"
    ) {
        return false
    }
    if (inflightReadyPromise) return inflightReadyPromise

    inflightReadyPromise = new Promise((resolve) => {
        let settled = false
        const finish = (ok) => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            redisClient.off("ready", onReady)
            redisClient.off("error", onError)
            redisClient.off("end", onError)
            inflightReadyPromise = null
            resolve(ok)
        }
        const onReady = () => finish(true)
        const onError = () => finish(false)
        const timer = setTimeout(() => finish(redisClient.status === "ready"), timeoutMs)
        timer.unref?.()

        redisClient.once("ready", onReady)
        redisClient.once("error", onError)
        redisClient.once("end", onError)

        if (redisClient.status === "wait") {
            redisClient.connect().catch(() => finish(false))
        }
    })

    return inflightReadyPromise
}

export const shutdownRedis = async () => {
    try {
        if (redisClient.status === "wait" || redisClient.status === "end") {
            redisClient.disconnect()
            return
        }
        await redisClient.quit(() => logger.info(" Redis: gracefully disconnected"))
    } catch (error) {
        logger.error(error)
        redisClient.disconnect()
    }
}
export default redisClient