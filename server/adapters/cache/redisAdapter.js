import redisClient from "../../lib/redisClient.js"
import logger from "../../logger/index.js"

const CONSUME_CREDITS_LUA = `
local dailyKey = KEYS[1]
local dailyLimit = tonumber(ARGV[1])
local cost = tonumber(ARGV[2])
local bonusAvail = tonumber(ARGV[3])
local ttl = tonumber(ARGV[4])

local usedStr = redis.call("GET", dailyKey)
local usedDaily = tonumber(usedStr or "0")
local dailyRemaining = math.max(0, dailyLimit - usedDaily)

if (dailyRemaining + bonusAvail) < cost then
    return {0, dailyRemaining, bonusAvail, 0, 0}
end

local takeDaily = math.min(dailyRemaining, cost)
local takeBonus = cost - takeDaily

if takeDaily > 0 then
    local newUsed = redis.call("INCRBY", dailyKey, takeDaily)
    if newUsed == takeDaily then
        redis.call("EXPIRE", dailyKey, ttl)
    end
end

return {1, dailyRemaining - takeDaily, bonusAvail - takeBonus, takeDaily, takeBonus}
`

export const createRedisAdapter = (client = redisClient) => {
    // Process-local TTL fallback prevents ioredis offline-queue hangs when Redis is down
    const memStore = new Map()
    let connectStarted = false

    const isRedisReady = () => {
        if (typeof client?.status !== "string") return true
        if (client.status === "ready") return true
        if (!connectStarted && client.status === "wait" && typeof client.connect === "function") {
            connectStarted = true
            client.connect().catch(() => {})
        }
        return false
    }

    const memGet = (key) => {
        const entry = memStore.get(key)
        if (!entry) return null
        if (entry.expiresAt && entry.expiresAt <= Date.now()) {
            memStore.delete(key)
            return null
        }
        return entry.value
    }

    const memSet = (key, value, ttlSeconds = 300) => {
        const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0
        memStore.set(key, { value: String(value), expiresAt })
        return true
    }

    const get = async (key) => {
        if (!isRedisReady()) return memGet(key)
        try {
            return await client.get(key)
        } catch (err) {
            logger.error("Redis get failed:", err.message)
            return null
        }
    }

    const set = async (key, value, ttlSeconds = 300) => {
        if (!isRedisReady()) return memSet(key, value, ttlSeconds)
        try {
            if (ttlSeconds > 0) {
                await client.set(key, String(value), "EX", ttlSeconds)
            } else {
                await client.set(key, String(value))
            }
            return true
        } catch (err) {
            logger.error("Redis set failed:", err.message)
            return false
        }
    }

    const getJson = async (key) => {
        const raw = await get(key)
        if (!raw) return null
        try {
            return JSON.parse(raw)
        } catch {
            return null
        }
    }

    const setJson = async (key, data, ttlSeconds = 300) => {
        return set(key, JSON.stringify(data), ttlSeconds)
    }

    const del = async (...keys) => {
        const clean = keys.filter(Boolean)
        if (!clean.length) return 0
        if (!isRedisReady()) {
            return clean.reduce((count, k) => count + (memStore.delete(k) ? 1 : 0), 0)
        }
        try {
            return await client.del(...clean)
        } catch (err) {
            logger.error("Redis del failed:", err.message)
            return 0
        }
    }

    const delByPrefix = async (prefix) => {
        if (!prefix) return 0
        if (!isRedisReady()) {
            let deleted = 0
            for (const key of Array.from(memStore.keys())) {
                if (key.startsWith(prefix)) {
                    memStore.delete(key)
                    deleted += 1
                }
            }
            return deleted
        }
        if (typeof client.scan !== "function") return 0
        let cursor = "0"
        let deleted = 0
        try {
            do {
                const [nextCursor, keys] = await client.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100)
                cursor = nextCursor
                if (keys?.length) {
                    deleted += await client.del(...keys)
                }
            } while (cursor !== "0")
        } catch (err) {
            logger.error("Redis scan/del failed:", err.message)
        }
        return deleted
    }

    const acquireLockNX = async (key, ttlSeconds = 86400) => {
        if (!isRedisReady()) {
            if (memGet(key) !== null) return false
            return memSet(key, "1", ttlSeconds)
        }
        try {
            const res = await client.set(key, "1", "EX", ttlSeconds, "NX")
            return res === "OK"
        } catch (err) {
            logger.error("Redis lock failed:", err.message)
            return false
        }
    }

    const incr = async (key, ttlSeconds = 0) => {
        if (!isRedisReady()) {
            const next = Number(memGet(key) || 0) + 1
            const existing = memStore.get(key)
            const expiresAt =
                next === 1 && ttlSeconds > 0
                    ? Date.now() + ttlSeconds * 1000
                    : existing?.expiresAt || 0
            memStore.set(key, { value: String(next), expiresAt })
            return next
        }
        try {
            const val = await client.incr(key)
            if (ttlSeconds > 0 && val === 1) {
                await client.expire(key, ttlSeconds)
            }
            return val
        } catch (err) {
            logger.error("Redis incr failed:", err.message)
            return 0
        }
    }

    const consumeCreditsAtomic = async ({ dailyKey, dailyLimit, cost, bonusAvail, ttlSeconds = 86400 }) => {
        if (!isRedisReady()) {
            throw new Error("Redis unavailable")
        }
        const res = await client.eval(
            CONSUME_CREDITS_LUA,
            1,
            dailyKey,
            String(dailyLimit),
            String(cost),
            String(bonusAvail),
            String(ttlSeconds)
        )
        return {
            ok: Number(res[0]) === 1,
            remainingDaily: Number(res[1]),
            remainingBonus: Number(res[2]),
            spentDaily: Number(res[3]),
            spentBonus: Number(res[4]),
        }
    }

    return {
        get,
        set,
        getJson,
        setJson,
        del,
        delByPrefix,
        acquireLockNX,
        incr,
        consumeCreditsAtomic,
    }
}

const defaultRedisAdapter = createRedisAdapter()
export default defaultRedisAdapter
