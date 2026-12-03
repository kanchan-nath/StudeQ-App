import { Redis } from "@upstash/redis"

let upstashInstance = null

export const getUpstashRedis = () => {
    if (upstashInstance) return upstashInstance
    const url = process.env.UPSTASH_REDIS_REST_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN
    if (!url || !token) return null

    upstashInstance = new Redis({ url, token })
    return upstashInstance
}

export const redis =
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
        ? getUpstashRedis()
        : null

export default redis
