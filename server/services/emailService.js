import crypto from "crypto"
import prisma from "../lib/prisma.js"
import defaultSmtpTransport from "../adapters/mail/smtpTransport.js"
import { buildEmailTemplate, EMAIL_CATEGORIES } from "./emailTemplates.js"
import logger from "../logger/index.js"

const getSigningSecret = () =>
    process.env.EMAIL_ACTION_SECRET ||
    process.env.ACCESS_TOKEN_SECRET ||
    "studeq-email-action-dev-secret"

const getApiBaseUrl = () =>
    (process.env.API_BASE_URL || process.env.SERVER_URL || `http://localhost:${process.env.PORT || 2000}`).replace(/\/$/, "")

const getAppBaseUrl = () =>
    (process.env.APP_BASE_URL || process.env.CLIENT_URL || "https://studeq.onrender.com").replace(/\/$/, "")

const signPayload = (payloadObj) => {
    const encoded = Buffer.from(JSON.stringify(payloadObj)).toString("base64url")
    const sig = crypto.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url")
    return `${encoded}.${sig}`
}

export const verifySignedEmailToken = (token) => {
    if (!token || typeof token !== "string" || !token.includes(".")) return null
    const [encoded, sig] = token.split(".")
    if (!encoded || !sig) return null

    const expected = crypto.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url")
    const sigBuf = Buffer.from(sig)
    const expBuf = Buffer.from(expected)
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null
    }

    try {
        const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
        if (parsed.exp && Date.now() > parsed.exp) return null
        return parsed
    } catch {
        return null
    }
}

export const buildUnsubscribeUrl = ({ userId, category }) => {
    const token = signPayload({
        action: "unsubscribe",
        userId,
        category,
        exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
    return `${getApiBaseUrl()}/api/notifications/unsubscribe?token=${encodeURIComponent(token)}`
}

export const buildRevokeAllSessionsUrl = ({ userId }) => {
    const token = signPayload({
        action: "revoke_all_sessions",
        userId,
        exp: Date.now() + 24 * 60 * 60 * 1000,
    })
    return `${getApiBaseUrl()}/api/notifications/security/revoke-all?token=${encodeURIComponent(token)}`
}

const PREFERENCE_FIELD_BY_CATEGORY = {
    [EMAIL_CATEGORIES.REFERRAL]: "notifyReferral",
    [EMAIL_CATEGORIES.STUDY]: "notifyEmailDigest",
    [EMAIL_CATEGORIES.MARKETING]: "notifyMarketing",
    [EMAIL_CATEGORIES.PRODUCT]: "notifyProductUpdates",
}

const isUserOptedIn = (user, templateKey, category) => {
    // Security & transactional billing receipts/failures/refunds are always delivered
    if (category === EMAIL_CATEGORIES.SECURITY) return true
    if (templateKey === "payment_receipt" || templateKey === "payment_failed" || templateKey === "payment_refunded") {
        return true
    }
    if (!user) return true

    if (templateKey === "credits_expiring" || templateKey === "plan_expiring") {
        return user.notifyCreditExpiry !== false
    }

    const prefField = PREFERENCE_FIELD_BY_CATEGORY[category]
    if (!prefField) return true
    return user[prefField] !== false
}

export const createEmailService = ({
    smtpTransport = defaultSmtpTransport,
    prismaClient = prisma,
} = {}) => {
    const sendTemplateEmail = async ({
        to,
        user = null,
        userId = null,
        templateKey,
        data = {},
        attachments = [],
        forceSend = false,
    }) => {
        const recipientEmail = (to || user?.email || "").trim()
        if (!recipientEmail) {
            return { skipped: true, reason: "Missing recipient email" }
        }

        const resolvedUserId = userId ?? user?.id ?? null

        // Build once to know category, then attach unsubscribe / security links if applicable
        const preview = buildEmailTemplate(templateKey, {
            name: user?.name || data.name,
            ...data,
        })

        if (!forceSend && !isUserOptedIn(user, templateKey, preview.category)) {
            return { skipped: true, reason: `User opted out of ${preview.category} emails` }
        }

        const enrichedData = {
            name: user?.name || data.name || "Scholar",
            ...data,
        }

        if (resolvedUserId && preview.category !== EMAIL_CATEGORIES.SECURITY && !enrichedData.unsubscribeUrl) {
            enrichedData.unsubscribeUrl = buildUnsubscribeUrl({
                userId: resolvedUserId,
                category: preview.category,
            })
        }

        if (
            resolvedUserId &&
            (templateKey === "new_device_login" || templateKey === "suspicious_activity") &&
            !enrichedData.revokeAllUrl
        ) {
            enrichedData.revokeAllUrl = buildRevokeAllSessionsUrl({ userId: resolvedUserId })
        }

        const rendered = buildEmailTemplate(templateKey, enrichedData)
        const headers = enrichedData.unsubscribeUrl
            ? {
                  "List-Unsubscribe": `<${enrichedData.unsubscribeUrl}>`,
                  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
              }
            : {}

        let result
        let status = "sent"
        let errorMessage = null

        try {
            result = await smtpTransport.sendMail({
                to: recipientEmail,
                subject: rendered.subject,
                html: rendered.html,
                text: rendered.text,
                attachments,
                headers,
            })
            if (result?.previewMode) status = "preview"
        } catch (err) {
            status = "failed"
            errorMessage = err?.message || "SMTP send error"
            logger.error(`Email send failed [${templateKey}] to ${recipientEmail}:`, err)
            result = { delivered: false, error: errorMessage }
        }

        // Non-fatal delivery log to PostgreSQL EmailLog
        try {
            if (prismaClient?.emailLog?.create) {
                await prismaClient.emailLog.create({
                    data: {
                        userId: resolvedUserId,
                        toEmail: recipientEmail,
                        templateKey,
                        category: rendered.category,
                        subject: rendered.subject,
                        status,
                        messageId: result?.messageId || null,
                        errorMessage,
                        sentAt: status === "sent" ? new Date() : null,
                        metadata: {
                            previewMode: Boolean(result?.previewMode),
                        },
                    },
                })
            }
        } catch (logErr) {
            logger.error("Non-fatal EmailLog write failed:", logErr)
        }

        return {
            delivered: Boolean(result?.delivered),
            previewMode: Boolean(result?.previewMode),
            status,
            messageId: result?.messageId || null,
            subject: rendered.subject,
            category: rendered.category,
            error: errorMessage,
        }
    }

    const sendBroadcast = async ({ templateKey, payload = {}, testOnlyEmail = null }) => {
        if (templateKey !== "blog_post_published" && templateKey !== "feature_announcement") {
            throw new Error("Unsupported broadcast template")
        }

        if (testOnlyEmail) {
            const single = await sendTemplateEmail({
                to: testOnlyEmail,
                templateKey,
                data: { name: "Admin Preview", ...payload },
                forceSend: true,
            })
            return {
                mode: "test_preview",
                totalTargeted: 1,
                sentCount: single.delivered || single.previewMode ? 1 : 0,
                failedCount: single.status === "failed" ? 1 : 0,
                results: [single],
            }
        }

        const prefWhere =
            templateKey === "blog_post_published"
                ? { notifyMarketing: true }
                : { notifyProductUpdates: true }

        const users = await prismaClient.user.findMany({
            where: prefWhere,
            select: {
                id: true,
                name: true,
                email: true,
                notifyMarketing: true,
                notifyProductUpdates: true,
            },
        })

        let sentCount = 0
        let failedCount = 0
        let skippedCount = 0

        // Send in controlled chunks of 10 to stay well within Gmail SMTP rate limits
        const BATCH_SIZE = 10
        for (let i = 0; i < users.length; i += BATCH_SIZE) {
            const batch = users.slice(i, i + BATCH_SIZE)
            const outcomes = await Promise.all(
                batch.map((user) =>
                    sendTemplateEmail({
                        user,
                        templateKey,
                        data: payload,
                    })
                )
            )
            for (const o of outcomes) {
                if (o.skipped) skippedCount += 1
                else if (o.status === "failed") failedCount += 1
                else sentCount += 1
            }
        }

        return {
            mode: "broadcast",
            totalTargeted: users.length,
            sentCount,
            failedCount,
            skippedCount,
        }
    }

    return {
        sendTemplateEmail,
        sendBroadcast,
        getAppBaseUrl,
    }
}

const defaultEmailService = createEmailService()
export default defaultEmailService
