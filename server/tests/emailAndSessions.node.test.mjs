import test from "node:test"
import assert from "node:assert/strict"
import {
    EMAIL_TEMPLATE_CATALOG,
    BRAND_TOKENS,
    buildEmailTemplate,
} from "../services/emailTemplates.js"
import {
    createEmailService,
    buildUnsubscribeUrl,
    buildRevokeAllSessionsUrl,
    verifySignedEmailToken,
} from "../services/emailService.js"
import { createSessionService, parseDeviceInfo } from "../services/sessionService.js"

const SAMPLE_BLOG_URL = ["https:", "", "studeq.local", "blog", "active-recall"].join("/")

test("all 20 StudeQ email templates render valid Academic Violet Studio branded HTML and text", () => {
    assert.equal(EMAIL_TEMPLATE_CATALOG.length, 20)
    for (const entry of EMAIL_TEMPLATE_CATALOG) {
        const rendered = buildEmailTemplate(entry.key, {
            name: "Kanchan",
            otp: "482910",
            deviceName: "Chrome on macOS",
            browser: "Chrome",
            os: "macOS",
            ipAddress: "103.21.58.10",
            receiptNumber: "STQ-20261214-1-ABC",
            currency: "INR",
            subtotalMinor: 24900,
            taxRatePercent: 18,
            taxMinor: 4482,
            totalMinor: 29382,
            title: "How Active Recall Doubles Exam Retention",
            excerpt: "A practical breakdown of spaced repetition and active recall workflows.",
            summary: "Introducing Active Devices & Branded Email Alerts across StudeQ.",
            highlights: ["Device session tracking", "One-click logout everywhere"],
            url: SAMPLE_BLOG_URL,
        })
        assert.ok(rendered.subject.length > 5, `${entry.key} has subject`)
        assert.ok(rendered.html.includes(BRAND_TOKENS.primary), `${entry.key} includes brand violet #7c3aed`)
        assert.ok(rendered.html.includes(BRAND_TOKENS.paperBg), `${entry.key} includes warm paper #fbfaf6`)
        assert.ok(rendered.html.includes("Stude<span"), `${entry.key} includes StudeQ wordmark`)
        assert.ok(rendered.text.length > 10, `${entry.key} has plain-text fallback`)
    }
})

test("signed email tokens verify cleanly and reject tampered tokens", () => {
    const unsubUrl = buildUnsubscribeUrl({ userId: 42, category: "marketing" })
    const token = new URL(unsubUrl).searchParams.get("token")
    const decoded = verifySignedEmailToken(token)
    assert.equal(decoded.action, "unsubscribe")
    assert.equal(decoded.userId, 42)
    assert.equal(decoded.category, "marketing")

    const tampered = `${token.slice(0, -3)}xxx`
    assert.equal(verifySignedEmailToken(tampered), null)

    const revokeUrl = buildRevokeAllSessionsUrl({ userId: 42 })
    const revokeToken = new URL(revokeUrl).searchParams.get("token")
    const decodedRevoke = verifySignedEmailToken(revokeToken)
    assert.equal(decodedRevoke.action, "revoke_all_sessions")
    assert.equal(decodedRevoke.userId, 42)
})

test("emailService respects opt-out preferences for marketing while always delivering security and receipts", async () => {
    const sent = []
    const logs = []
    const mockTransport = {
        sendMail: async (mail) => {
            sent.push(mail)
            return { delivered: true, previewMode: false, messageId: `msg_${sent.length}` }
        },
    }
    const mockPrisma = {
        emailLog: {
            create: async ({ data }) => {
                logs.push(data)
                return { id: logs.length, ...data }
            },
        },
    }
    const svc = createEmailService({ smtpTransport: mockTransport, prismaClient: mockPrisma })

    const optedOutUser = {
        id: 7,
        name: "Aarav",
        email: "aarav@example.com",
        notifyMarketing: false,
        notifyProductUpdates: false,
    }

    const blogRes = await svc.sendTemplateEmail({
        user: optedOutUser,
        templateKey: "blog_post_published",
        data: { title: "Study Guide", excerpt: "Read now", url: SAMPLE_BLOG_URL },
    })
    assert.equal(blogRes.skipped, true)
    assert.equal(sent.length, 0)

    const secRes = await svc.sendTemplateEmail({
        user: optedOutUser,
        templateKey: "new_device_login",
        data: { deviceName: "Safari on iOS", browser: "Safari", os: "iOS", ipAddress: "1.2.3.4" },
    })
    assert.equal(secRes.delivered, true)
    assert.equal(sent.length, 1)
    assert.ok(sent[0].html.includes("/api/notifications/security/revoke-all"))

    const receiptRes = await svc.sendTemplateEmail({
        user: optedOutUser,
        templateKey: "payment_receipt",
        data: { receiptNumber: "STQ-1", currency: "INR", subtotalMinor: 24900, taxMinor: 4482, totalMinor: 29382 },
    })
    assert.equal(receiptRes.delivered, true)
    assert.equal(sent.length, 2)
    assert.equal(logs.length, 2)
})

test("sessionService tracks new vs known devices, revokes immediately, and flags repeated failed logins", async () => {
    const sessions = []
    const redisStore = new Map()

    const mockPrisma = {
        userSession: {
            findFirst: async ({ where }) =>
                sessions.find(
                    (s) =>
                        s.userId === where.userId &&
                        (!where.deviceFingerprint || s.deviceFingerprint === where.deviceFingerprint) &&
                        (!where.id || s.id === where.id) &&
                        (where.revokedAt === undefined || s.revokedAt === where.revokedAt)
                ) || null,
            findUnique: async ({ where }) => sessions.find((s) => s.id === where.id) || null,
            findMany: async ({ where }) =>
                sessions.filter(
                    (s) =>
                        s.userId === where.userId &&
                        s.revokedAt === null &&
                        (!where.id?.not || s.id !== where.id.not)
                ),
            create: async ({ data }) => {
                const row = { id: `sid_${sessions.length + 1}`, revokedAt: null, createdAt: new Date(), ...data }
                sessions.push(row)
                return row
            },
            update: async ({ where, data }) => {
                const row = sessions.find((s) => s.id === where.id)
                Object.assign(row, data)
                return row
            },
            updateMany: async ({ where, data }) => {
                let count = 0
                for (const row of sessions) {
                    if (where.id.in.includes(row.id)) {
                        Object.assign(row, data)
                        count += 1
                    }
                }
                return { count }
            },
        },
        user: {
            update: async () => ({}),
        },
    }

    const mockRedis = {
        getJson: async (k) => redisStore.get(k) || null,
        setJson: async (k, v) => redisStore.set(k, v),
        del: async (k) => redisStore.delete(k),
    }

    const svc = createSessionService({ prismaClient: mockPrisma, redisAdapter: mockRedis })

    const macChromeReq = {
        headers: {
            "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            "x-forwarded-for": "103.21.58.10",
        },
    }
    const iphoneReq = {
        headers: {
            "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
            "x-forwarded-for": "49.36.10.22",
        },
    }

    const parsed = parseDeviceInfo(macChromeReq)
    assert.equal(parsed.deviceName, "Chrome on macOS")
    assert.equal(parsed.deviceType, "desktop")

    const first = await svc.createSession({ userId: 10, req: macChromeReq })
    assert.equal(first.isNewDevice, true)

    const repeat = await svc.createSession({ userId: 10, req: macChromeReq })
    assert.equal(repeat.isNewDevice, false)

    const secondDevice = await svc.createSession({ userId: 10, req: iphoneReq })
    assert.equal(secondDevice.isNewDevice, true)
    assert.equal(secondDevice.deviceInfo.deviceName, "Safari on iOS")

    await svc.revokeSession({ userId: 10, sessionId: secondDevice.session.id })
    assert.equal(await svc.isSessionRevoked(secondDevice.session.id), true)
    assert.equal(await svc.isSessionRevoked(first.session.id), false)

    const allOut = await svc.revokeAllSessions({ userId: 10, exceptSessionId: null })
    assert.equal(allOut.revokedCount, 2)
    assert.equal(await svc.isSessionRevoked(first.session.id), true)

    const a1 = await svc.recordFailedLoginAttempt({ email: "user@example.com", ipAddress: "9.9.9.9" })
    const a2 = await svc.recordFailedLoginAttempt({ email: "user@example.com", ipAddress: "9.9.9.9" })
    const a3 = await svc.recordFailedLoginAttempt({ email: "user@example.com", ipAddress: "9.9.9.9" })
    assert.equal(a1.shouldAlertSuspicious, false)
    assert.equal(a2.shouldAlertSuspicious, false)
    assert.equal(a3.shouldAlertSuspicious, true)
})
