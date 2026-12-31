import { rateLimit } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import redisClient, { ensureRedisConnected } from "../lib/redisClient.js"

const shouldUseRedisStore = () =>
    process.env.NODE_ENV !== "test" && Boolean(process.env.REDIS_URL)

const isProduction = () => process.env.NODE_ENV === "production"

const resolveLimit = (prodLimit, devLimit) =>
    isProduction() ? prodLimit : devLimit

const createLimiter = ({ windowMs, limit, devLimit = limit, prefix }) => {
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
        limit: resolveLimit(limit, devLimit),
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
    devLimit: 2000,
    prefix: "general",
})
export const authLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 5,
    devLimit: 200,
    prefix: "auth",
})
export const aiLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 10,
    devLimit: 200,
    prefix: "ai",
})
export const mcpLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 60,
    devLimit: 600,
    prefix: "mcp",
})
export default generalLimiter
