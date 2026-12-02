import { rateLimit } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import redisClient from "../lib/redisClient.js"

const shouldUseRedisStore = () =>
    process.env.NODE_ENV !== "test" && Boolean(process.env.REDIS_URL)

const createLimiter = ({ windowMs, limit, prefix }) => {
    const store = shouldUseRedisStore()
        ? new RedisStore({
              sendCommand: (...args) => redisClient.call(...args),
              prefix: `rl:${prefix}:`,
          })
        : undefined

    return rateLimit({
        windowMs,
        limit,
        statusCode: 429,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        ...(store ? { store } : {}),
        handler: (req, res) => {
            res.status(429).json({
                success: false,
                message: "Too many requests. Please try again later.",
            })
        },
    })
}

export const generalLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 100,
    prefix: "general",
})
export const authLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 5,
    prefix: "auth",
})
export const aiLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 10,
    prefix: "ai",
})
export default generalLimiter
