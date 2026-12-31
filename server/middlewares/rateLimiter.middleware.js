import { rateLimit } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import redisClient, { ensureRedisConnected } from "../lib/redisClient.js"

const shouldUseRedisStore = () =>
    process.env.NODE_ENV !== "test" && Boolean(process.env.REDIS_URL)

const createLimiter = ({ windowMs, limit, prefix }) => {
    const store = shouldUseRedisStore()
        ? new RedisStore({
              sendCommand: async (...args) => {
                  const ready = await ensureRedisConnected()
                  if (!ready) {
                      throw new Error("Redis unavailable")
                  }
                  return redisClient.call(...args)
              },
              prefix: `rl:${prefix}:`,
          })
        : undefined

    return rateLimit({
        windowMs,
        limit,
        statusCode: 429,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        passOnStoreError: true,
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
export const mcpLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 60,
    prefix: "mcp",
})
export default generalLimiter
