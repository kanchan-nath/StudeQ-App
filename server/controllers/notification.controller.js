import crypto from "crypto"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import prisma from "../lib/prisma.js"
import defaultEmailService, { verifySignedEmailToken } from "../services/emailService.js"
import defaultSessionService from "../services/sessionService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { EMAIL_TEMPLATE_CATALOG, EMAIL_CATEGORIES, BRAND_TOKENS, escapeHtml } from "../services/emailTemplates.js"
import { isAdminEmail } from "./auth.controller.js"
import {
    blogBroadcastSchema,
    featureBroadcastSchema,
    studyRoomInviteEmailSchema,
} from "../validators/notification.validator.js"

const verifyAdminSecretHeader = (req) => {
    const configured = (process.env.ADMIN_BROADCAST_SECRET || "").trim()
    const supplied = String(req.headers["x-admin-secret"] || "").trim()
    if (!configured || !supplied) return false
    const a = Buffer.from(configured)
    const b = Buffer.from(supplied)
    if (a.length !== b.length) return false
    return crypto.timingSafeEqual(a, b)
}

const assertAdminAuthorized = (req) => {
    if (verifyAdminSecretHeader(req)) return true
    if (req.user?.email && isAdminEmail(req.user.email)) return true
    throw new ApiError(403, "Admin authorization required for broadcasts")
}

const renderActionConfirmationPage = ({ title, message, ctaLabel, ctaHref }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(title)} — StudeQ</title>
</head>
<body style="margin:0;padding:40px 16px;background:${BRAND_TOKENS.paperBg};font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${BRAND_TOKENS.ink};">
  <div style="max-width:480px;margin:0 auto;background:${BRAND_TOKENS.cardBg};border:1px solid ${BRAND_TOKENS.border};border-radius:18px;padding:32px;text-align:center;">
    <div style="font-size:22px;font-weight:800;letter-spacing:-0.03em;margin-bottom:18px;">
      Stude<span style="color:${BRAND_TOKENS.primary};">Q</span>
    </div>
    <h1 style="margin:0 0 10px 0;font-size:20px;font-weight:800;color:${BRAND_TOKENS.ink};">${escapeHtml(title)}</h1>
    <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:${BRAND_TOKENS.muted};">${escapeHtml(message)}</p>
    <a href="${escapeHtml(ctaHref)}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:${BRAND_TOKENS.primary};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;">
      ${escapeHtml(ctaLabel)}
    </a>
  </div>
</body>
</html>`

export const createNotificationController = ({
    emailSvc = defaultEmailService,
    sessionSvc = defaultSessionService,
    prismaClient = prisma,
    cache = defaultRedisAdapter,
} = {}) => {
    const getCatalogAndHistory = asyncHandler(async (req, res) => {
        const recentLogs = await prismaClient.emailLog.findMany({
            where: { userId: req.user.id },
            orderBy: { createdAt: "desc" },
            take: 25,
            select: {
                id: true,
                templateKey: true,
                category: true,
                subject: true,
                status: true,
                sentAt: true,
                createdAt: true,
            },
        })

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    catalog: EMAIL_TEMPLATE_CATALOG,
                    isAdmin: isAdminEmail(req.user.email),
                    preferences: {
                        notifyEmailDigest: req.user.notifyEmailDigest !== false,
                        notifyReferral: req.user.notifyReferral !== false,
                        notifyCreditExpiry: req.user.notifyCreditExpiry !== false,
                        notifyMarketing: req.user.notifyMarketing !== false,
                        notifyProductUpdates: req.user.notifyProductUpdates !== false,
                    },
                    recentLogs,
                },
                "Notification catalog loaded"
            )
        )
    })

    const handleOneClickUnsubscribe = asyncHandler(async (req, res) => {
        const token = req.query?.token || req.body?.token
        const payload = verifySignedEmailToken(token)
        if (!payload || payload.action !== "unsubscribe" || !payload.userId) {
            return res.status(400).send(
                renderActionConfirmationPage({
                    title: "Link Expired or Invalid",
                    message: "This unsubscribe link is invalid or has expired. You can update your email preferences anytime from StudeQ Settings.",
                    ctaLabel: "Open Email Preferences",
                    ctaHref: `${emailSvc.getAppBaseUrl()}/settings/preferences`,
                })
            )
        }

        const fieldByCategory = {
            [EMAIL_CATEGORIES.MARKETING]: "notifyMarketing",
            [EMAIL_CATEGORIES.PRODUCT]: "notifyProductUpdates",
            [EMAIL_CATEGORIES.STUDY]: "notifyEmailDigest",
            [EMAIL_CATEGORIES.REFERRAL]: "notifyReferral",
            [EMAIL_CATEGORIES.BILLING]: "notifyCreditExpiry",
        }
        const field = fieldByCategory[payload.category] || "notifyMarketing"

        await prismaClient.user.update({
            where: { id: Number(payload.userId) },
            data: { [field]: false },
        }).catch(() => {})
        await cache.del(`user-cache:${payload.userId}`).catch(() => {})

        return res.status(200).send(
            renderActionConfirmationPage({
                title: "You've Been Unsubscribed",
                message: `We've turned off ${payload.category || "promotional"} emails for your StudeQ account. Essential security and billing receipts remain active.`,
                ctaLabel: "Manage All Preferences",
                ctaHref: `${emailSvc.getAppBaseUrl()}/settings/preferences`,
            })
        )
    })

    const handleEmailRevokeAllSessions = asyncHandler(async (req, res) => {
        const token = req.query?.token || req.body?.token
        const payload = verifySignedEmailToken(token)
        if (!payload || payload.action !== "revoke_all_sessions" || !payload.userId) {
            return res.status(400).send(
                renderActionConfirmationPage({
                    title: "Security Link Expired",
                    message: "This quick-action link has expired. Sign in to StudeQ and open Settings -> Active Devices to revoke sessions.",
                    ctaLabel: "Go to StudeQ Login",
                    ctaHref: `${emailSvc.getAppBaseUrl()}/login`,
                })
            )
        }

        const result = await sessionSvc.revokeAllSessions({
            userId: Number(payload.userId),
            exceptSessionId: null,
        })

        const user = await prismaClient.user.findUnique({
            where: { id: Number(payload.userId) },
            select: { id: true, name: true, email: true },
        })
        if (user) {
            emailSvc.sendTemplateEmail({
                user,
                templateKey: "all_devices_logged_out",
                data: {
                    revokedCount: result.revokedCount,
                    revokedAt: new Date(),
                    deviceName: "1-Click Email Security Link",
                },
            }).catch(() => {})
        }

        return res.status(200).send(
            renderActionConfirmationPage({
                title: "All Devices Signed Out",
                message: `We signed out ${result.revokedCount} active session(s) on your StudeQ account. We strongly recommend changing your password next.`,
                ctaLabel: "Reset / Change Password",
                ctaHref: `${emailSvc.getAppBaseUrl()}/login`,
            })
        )
    })

    const broadcastBlogPost = asyncHandler(async (req, res) => {
        assertAdminAuthorized(req)
        const { data, error } = blogBroadcastSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const out = await emailSvc.sendBroadcast({
            templateKey: "blog_post_published",
            payload: {
                title: data.title,
                excerpt: data.excerpt,
                url: data.url,
                tag: data.tag,
                readTime: data.readTime,
                ctaLabel: data.ctaLabel,
            },
            testOnlyEmail: data.testOnlyEmail || null,
        })

        return res.status(200).json(
            new ApiResponse(
                200,
                out,
                out.mode === "test_preview"
                    ? `Test blog email sent to ${data.testOnlyEmail}`
                    : `Blog post announcement sent to ${out.sentCount} of ${out.totalTargeted} opted-in users`
            )
        )
    })

    const broadcastFeatureAnnouncement = asyncHandler(async (req, res) => {
        assertAdminAuthorized(req)
        const { data, error } = featureBroadcastSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const out = await emailSvc.sendBroadcast({
            templateKey: "feature_announcement",
            payload: {
                title: data.title,
                summary: data.summary,
                highlights: data.highlights,
                url: data.url || `${emailSvc.getAppBaseUrl()}/dashboard`,
                ctaLabel: data.ctaLabel,
            },
            testOnlyEmail: data.testOnlyEmail || null,
        })

        return res.status(200).json(
            new ApiResponse(
                200,
                out,
                out.mode === "test_preview"
                    ? `Test feature email sent to ${data.testOnlyEmail}`
                    : `Feature announcement sent to ${out.sentCount} of ${out.totalTargeted} opted-in users`
            )
        )
    })

    const sendStudyRoomInvite = asyncHandler(async (req, res) => {
        const { data, error } = studyRoomInviteEmailSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const out = await emailSvc.sendTemplateEmail({
            to: data.toEmail,
            templateKey: "study_room_invite",
            data: {
                name: data.recipientName || "Scholar",
                inviterName: req.user.name || "A StudeQ Scholar",
                roomName: data.roomName,
                inviteCode: data.inviteCode,
                joinUrl: data.joinUrl || `${emailSvc.getAppBaseUrl()}/rooms`,
            },
            forceSend: true,
        })

        return res.status(200).json(new ApiResponse(200, out, "Study room invite email sent"))
    })

    return {
        getCatalogAndHistory,
        handleOneClickUnsubscribe,
        handleEmailRevokeAllSessions,
        broadcastBlogPost,
        broadcastFeatureAnnouncement,
        sendStudyRoomInvite,
    }
}

const defaultNotificationController = createNotificationController()
export const {
    getCatalogAndHistory,
    handleOneClickUnsubscribe,
    handleEmailRevokeAllSessions,
    broadcastBlogPost,
    broadcastFeatureAnnouncement,
    sendStudyRoomInvite,
} = defaultNotificationController
