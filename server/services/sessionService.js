import crypto from "crypto"
import prisma from "../lib/prisma.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import logger from "../logger/index.js"

const REVOKED_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60 // 7 days (matches refresh token lifetime)
const FAILED_LOGIN_WINDOW_SECONDS = 15 * 60 // 15 minutes
const SUSPICIOUS_LOGIN_THRESHOLD = 3

/**
 * Lightweight zero-dependency User-Agent parser for device/browser/OS labels.
 */
export const parseDeviceInfo = (req) => {
    const userAgent = String(req?.headers?.["user-agent"] || req?.get?.("user-agent") || "Unknown").slice(0, 500)
    const rawIp =
        req?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req?.ip ||
        req?.socket?.remoteAddress ||
        "Unknown"
    const ipAddress = String(rawIp).replace(/^::ffff:/, "")

    let browser = "Browser"
    if (/Edg\//i.test(userAgent)) browser = "Microsoft Edge"
    else if (/OPR\/|Opera/i.test(userAgent)) browser = "Opera"
    else if (/Chrome\//i.test(userAgent) && !/Chromium/i.test(userAgent)) browser = "Chrome"
    else if (/Safari\//i.test(userAgent) && !/Chrome/i.test(userAgent)) browser = "Safari"
    else if (/Firefox\//i.test(userAgent)) browser = "Firefox"
    else if (/curl|Postman|Insomnia|node/i.test(userAgent)) browser = "API Client"

    let os = "Unknown OS"
    if (/iPhone|iPad|iPod/i.test(userAgent)) os = "iOS"
    else if (/Android/i.test(userAgent)) os = "Android"
    else if (/Mac OS X|Macintosh/i.test(userAgent)) os = "macOS"
    else if (/Windows/i.test(userAgent)) os = "Windows"
    else if (/Linux/i.test(userAgent)) os = "Linux"

    let deviceType = "desktop"
    if (/iPad|Tablet/i.test(userAgent)) deviceType = "tablet"
    else if (/Mobi|Android|iPhone|iPod/i.test(userAgent)) deviceType = "mobile"

    const deviceName = `${browser} on ${os}`
    const deviceFingerprint = crypto
        .createHash("sha256")
        .update(`${browser}|${os}|${deviceType}`)
        .digest("hex")
        .slice(0, 24)

    return {
        userAgent,
        ipAddress,
        browser,
        os,
        deviceType,
        deviceName,
        deviceFingerprint,
    }
}

const hashToken = (token) =>
    token ? crypto.createHash("sha256").update(String(token)).digest("hex") : null

export const createSessionService = ({
    prismaClient = prisma,
    redisAdapter = defaultRedisAdapter,
} = {}) => {
    const createSession = async ({ userId, req, refreshToken = null }) => {
        const info = parseDeviceInfo(req)

        // Check if this device fingerprint has ever logged in before for this user
        const existingForDevice = await prismaClient.userSession.findFirst({
            where: {
                userId,
                deviceFingerprint: info.deviceFingerprint,
            },
            select: { id: true },
        })

        const isNewDevice = !existingForDevice

        const session = await prismaClient.userSession.create({
            data: {
                userId,
                deviceFingerprint: info.deviceFingerprint,
                deviceName: info.deviceName,
                browser: info.browser,
                os: info.os,
                deviceType: info.deviceType,
                ipAddress: info.ipAddress,
                userAgent: info.userAgent,
                refreshTokenHash: hashToken(refreshToken),
                lastActiveAt: new Date(),
            },
        })

        return { session, isNewDevice, deviceInfo: info }
    }

    const updateSessionRefreshToken = async ({ sessionId, refreshToken }) => {
        if (!sessionId) return null
        return prismaClient.userSession.update({
            where: { id: sessionId },
            data: {
                refreshTokenHash: hashToken(refreshToken),
                lastActiveAt: new Date(),
            },
        })
    }

    const isSessionRevoked = async (sessionId) => {
        if (!sessionId) return false
        const key = `revoked-session:${sessionId}`
        try {
            const cached = await redisAdapter.getJson(key)
            if (cached?.revoked) return true
        } catch (err) {
            logger.error("Non-fatal Redis session revocation read error:", err)
        }

        try {
            const session = await prismaClient.userSession.findUnique({
                where: { id: sessionId },
                select: { revokedAt: true },
            })
            if (session?.revokedAt) {
                await redisAdapter.setJson(key, { revoked: true }, REVOKED_SESSION_TTL_SECONDS).catch(() => {})
                return true
            }
        } catch (err) {
            logger.error("Non-fatal DB session check error:", err)
        }
        return false
    }

    const listActiveSessions = async ({ userId, currentSessionId = null }) => {
        const rows = await prismaClient.userSession.findMany({
            where: {
                userId,
                revokedAt: null,
            },
            orderBy: { lastActiveAt: "desc" },
            select: {
                id: true,
                deviceName: true,
                browser: true,
                os: true,
                deviceType: true,
                ipAddress: true,
                lastActiveAt: true,
                createdAt: true,
            },
        })

        return rows.map((row) => ({
            ...row,
            isCurrent: Boolean(currentSessionId && row.id === currentSessionId),
        }))
    }

    const revokeSession = async ({ userId, sessionId }) => {
        const session = await prismaClient.userSession.findFirst({
            where: { id: sessionId, userId, revokedAt: null },
        })
        if (!session) return null

        const updated = await prismaClient.userSession.update({
            where: { id: session.id },
            data: { revokedAt: new Date(), refreshTokenHash: null },
        })

        await redisAdapter
            .setJson(`revoked-session:${session.id}`, { revoked: true }, REVOKED_SESSION_TTL_SECONDS)
            .catch(() => {})

        return updated
    }

    const revokeAllSessions = async ({ userId, exceptSessionId = null }) => {
        const active = await prismaClient.userSession.findMany({
            where: {
                userId,
                revokedAt: null,
                ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
            },
            select: { id: true },
        })

        if (active.length === 0) {
            if (!exceptSessionId) {
                await prismaClient.user.update({
                    where: { id: userId },
                    data: { refreshToken: null },
                }).catch(() => {})
                await redisAdapter.del(`user-cache:${userId}`).catch(() => {})
            }
            return { revokedCount: 0 }
        }

        const ids = active.map((s) => s.id)
        const now = new Date()

        await prismaClient.userSession.updateMany({
            where: { id: { in: ids } },
            data: { revokedAt: now, refreshTokenHash: null },
        })

        if (!exceptSessionId) {
            await prismaClient.user.update({
                where: { id: userId },
                data: { refreshToken: null },
            }).catch(() => {})
            await redisAdapter.del(`user-cache:${userId}`).catch(() => {})
        }

        await Promise.all(
            ids.map((sid) =>
                redisAdapter
                    .setJson(`revoked-session:${sid}`, { revoked: true }, REVOKED_SESSION_TTL_SECONDS)
                    .catch(() => {})
            )
        )

        return { revokedCount: ids.length }
    }

    const recordFailedLoginAttempt = async ({ email, ipAddress = "Unknown" }) => {
        const normEmail = String(email || "").trim().toLowerCase()
        const key = `failed-login:${normEmail}`
        let count = 1
        try {
            const existing = await redisAdapter.getJson(key)
            count = (existing?.count || 0) + 1
            await redisAdapter.setJson(
                key,
                { count, lastIp: ipAddress, updatedAt: Date.now() },
                FAILED_LOGIN_WINDOW_SECONDS
            )
        } catch (err) {
            logger.error("Non-fatal Redis failed-login tracker error:", err)
        }
        return {
            count,
            shouldAlertSuspicious: count === SUSPICIOUS_LOGIN_THRESHOLD || (count > SUSPICIOUS_LOGIN_THRESHOLD && count % 5 === 0),
        }
    }

    const clearFailedLoginAttempts = async ({ email }) => {
        const normEmail = String(email || "").trim().toLowerCase()
        await redisAdapter.del(`failed-login:${normEmail}`).catch(() => {})
    }

    return {
        createSession,
        updateSessionRefreshToken,
        isSessionRevoked,
        listActiveSessions,
        revokeSession,
        revokeAllSessions,
        recordFailedLoginAttempt,
        clearFailedLoginAttempts,
    }
}

const defaultSessionService = createSessionService()
export default defaultSessionService
