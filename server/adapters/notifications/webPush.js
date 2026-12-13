import { createRequire } from "module"
import { pushSubscriptionRepository } from "../../repositories/pdfSynthesis.repository.js"
import logger from "../../logger/index.js"

const require = createRequire(import.meta.url)
const webpush = require("web-push")

let vapidConfiguredKey = null

export const getPublicVapidKey = (env = process.env) => {
    const key = String(env?.VAPID_PUBLIC_KEY || "").trim()
    return key || null
}

export const isPushConfigured = (env = process.env) => {
    const pub = String(env?.VAPID_PUBLIC_KEY || "").trim()
    const priv = String(env?.VAPID_PRIVATE_KEY || "").trim()
    return Boolean(pub && priv)
}

const ensureVapidConfigured = (webPushLib = webpush, env = process.env) => {
    if (!isPushConfigured(env)) return false
    const pub = String(env.VAPID_PUBLIC_KEY).trim()
    const priv = String(env.VAPID_PRIVATE_KEY).trim()
    const subject = String(env.VAPID_SUBJECT || "mailto:support@studeq.app").trim()
    const cacheKey = `${subject}:${pub}`
    if (vapidConfiguredKey !== cacheKey) {
        webPushLib.setVapidDetails(subject, pub, priv)
        vapidConfiguredKey = cacheKey
    }
    return true
}

/**
 * Sends a Web Push notification to all active push subscriptions for a user.
 * Non-fatal by design and automatically prunes expired/revoked (404/410) endpoints.
 */
export const sendWebPushToUser = async ({
    userId,
    payload,
    subRepo = pushSubscriptionRepository,
    webPushLib = webpush,
    env = process.env,
} = {}) => {
    if (!userId || !payload) return { sent: 0, failed: 0, pruned: 0, skipped: true }
    if (!ensureVapidConfigured(webPushLib, env)) {
        return { sent: 0, failed: 0, pruned: 0, skipped: true }
    }

    let subscriptions = []
    try {
        subscriptions = await subRepo.listForUser(userId)
    } catch (err) {
        logger.warn("Web Push subscription lookup failed (non-fatal):", err.message)
        return { sent: 0, failed: 0, pruned: 0 }
    }

    if (!Array.isArray(subscriptions) || subscriptions.length === 0) {
        return { sent: 0, failed: 0, pruned: 0 }
    }

    const serialized = JSON.stringify({
        id: String(payload._id || payload.id || `push-${Date.now()}`),
        type: payload.type || "system",
        title: payload.title || "StudeQ Alert",
        message: payload.message || "",
        link: payload.link || "/dashboard",
        tag: String(payload._id || payload.id || payload.tag || "studeq-alert"),
        timestamp: payload.createdAt || new Date().toISOString(),
    })

    let sent = 0
    let failed = 0
    let pruned = 0

    await Promise.allSettled(
        subscriptions.map(async (sub) => {
            if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return
            try {
                await webPushLib.sendNotification(
                    {
                        endpoint: sub.endpoint,
                        keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
                    },
                    serialized,
                    { TTL: 60 * 60 * 12 }
                )
                sent++
            } catch (err) {
                failed++
                const status = Number(err?.statusCode || 0)
                // Prune permanently expired or unsubscribed browser endpoints
                if (status === 404 || status === 410) {
                    pruned++
                    try {
                        await subRepo.deleteStaleEndpoint(sub.endpoint)
                    } catch (pruneErr) {
                        logger.warn("Failed to prune stale push endpoint:", pruneErr.message)
                    }
                } else {
                    logger.warn(`Web Push delivery failed (${status || "ERR"}):`, err?.message)
                }
            }
        })
    )

    return { sent, failed, pruned }
}

export const resetVapidConfigForTest = () => {
    vapidConfiguredKey = null
}
