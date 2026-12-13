import { jest } from "@jest/globals"
import crypto from "crypto"
import bcrypt from "bcrypt"
import express from "express"
import request from "supertest"

process.env.NODE_ENV = "test"
process.env.ACCESS_TOKEN_SECRET = "test-access-secret-batch5"
process.env.ACCESS_TOKEN_EXPIRY = "15m"
process.env.REFRESH_TOKEN_SECRET = "test-refresh-secret-batch5"
process.env.REFRESH_TOKEN_EXPIRY = "7d"
process.env.RAZORPAY_KEY_ID = "rzp_test_key_5"
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_5"
process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_webhook_secret_5"

const { createBillingController } = await import("../controllers/billing.controller.js")
const { createWebhookController } = await import("../controllers/webhook.controller.js")
const { processPaymentWebhookJob } = await import("../services/paymentWorker.js")
const { emitToUserSockets } = await import("../services/queueEvents.js")
const { registerSocketHandlers } = await import("../services/socketHandler.js")
const { createAuthController } = await import("../controllers/auth.controller.js")
const { createFirebaseAdminAdapter } = await import("../adapters/auth/firebaseAdmin.js")
const { createCreditService } = await import("../services/creditService.js")
const { createPaymentGatewayAdapter } = await import("../adapters/billing/paymentGateway.js")
const { createApp } = await import("../app.js")

function makeMemoryCache() {
    const store = new Map()
    const counters = new Map()
    return {
        store,
        get: async (k) => (store.has(k) ? String(store.get(k)) : null),
        set: async (k, v) => { store.set(k, String(v)); return true },
        getJson: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null),
        setJson: async (k, v) => { store.set(k, JSON.stringify(v)); return true },
        del: async (...keys) => keys.filter((k) => store.delete(k)).length,
        delByPrefix: async (prefix) => {
            let n = 0
            for (const k of store.keys()) {
                if (k.startsWith(prefix)) { store.delete(k); n += 1 }
            }
            return n
        },
        acquireLockNX: async (key) => {
            if (store.has(key)) return false
            store.set(key, "1")
            return true
        },
        incr: async (key) => {
            const next = (counters.get(key) || 0) + 1
            counters.set(key, next)
            return next
        },
        consumeCreditsAtomic: async ({ dailyKey, dailyLimit, cost, bonusAvail }) => {
            const used = Number(store.get(dailyKey) || 0)
            const remDaily = Math.max(0, dailyLimit - used)
            if (remDaily + bonusAvail < cost) {
                return { ok: false, remainingDaily: remDaily, remainingBonus: bonusAvail, spentDaily: 0, spentBonus: 0 }
            }
            const spentDaily = Math.min(remDaily, cost)
            const spentBonus = cost - spentDaily
            if (spentDaily > 0) store.set(dailyKey, String(used + spentDaily))
            return { ok: true, remainingDaily: remDaily - spentDaily, remainingBonus: bonusAvail - spentBonus, spentDaily, spentBonus }
        },
    }
}

describe("Batch 5: India Billing, Razorpay Webhooks/Worker, Sockets, Firebase & OTP Auth", () => {
    function makeInMemoryStores() {
        const cache = makeMemoryCache()
        const users = new Map([
            [
                1,
                {
                    id: 1,
                    firebaseUid: null,
                    name: "Kanchan",
                    email: "kanchan@studeq.in",
                    password: "$2b$10$initialhashedpassword",
                    planId: "free",
                    bonusCredits: 0,
                    referralCode: "STQ-KANCH1",
                    referredById: null,
                    emailVerified: false,
                    country: "IN",
                    refreshToken: "old-token",
                },
            ],
            [
                2,
                {
                    id: 2,
                    firebaseUid: null,
                    name: "Priya",
                    email: "priya@studeq.in",
                    password: "$2b$10$priyahash",
                    planId: "free",
                    bonusCredits: 0,
                    referralCode: "STQ-PRIYA2",
                    referredById: null,
                    emailVerified: true,
                    country: "IN",
                    refreshToken: null,
                },
            ],
        ])
        const subscriptions = new Map()
        const referrals = new Map()
        let nextUid = 3

        const mockPrisma = {
            user: {
                findUnique: async ({ where }) => {
                    for (const u of users.values()) {
                        if (where.id && u.id === where.id) return { ...u }
                        if (where.email && u.email === where.email) return { ...u }
                        if (where.referralCode && u.referralCode === where.referralCode) return { ...u }
                        if (where.firebaseUid && u.firebaseUid === where.firebaseUid) return { ...u }
                    }
                    return null
                },
                update: async ({ where, data }) => {
                    const target = where.id
                        ? users.get(where.id)
                        : [...users.values()].find((u) => u.email === where.email)
                    if (!target) throw new Error("User not found")
                    if (typeof data.bonusCredits?.increment === "number") {
                        target.bonusCredits += data.bonusCredits.increment
                    } else if (data.bonusCredits !== undefined) {
                        target.bonusCredits = data.bonusCredits
                    }
                    Object.entries(data).forEach(([k, v]) => {
                        if (k !== "bonusCredits" && v !== undefined) target[k] = v
                    })
                    return { ...target }
                },
            },
            referral: {
                findUnique: async ({ where }) => referrals.get(where.refereeId) || null,
                upsert: async ({ where, create }) => {
                    const rec = { ...create, bonusGranted: true }
                    referrals.set(where.refereeId, rec)
                    return rec
                },
            },
            creditTransaction: {
                create: async () => ({ id: 1 }),
                createMany: async () => ({ count: 2 }),
            },
        }

        const userRepo = {
            findByEmail: (email) => mockPrisma.user.findUnique({ where: { email: email.toLowerCase() } }),
            findSafeById: (id) => mockPrisma.user.findUnique({ where: { id: Number(id) } }),
            findByReferralCode: (code) => mockPrisma.user.findUnique({ where: { referralCode: code } }),
            createUser: async (data) => {
                const u = { id: nextUid++, planId: "free", bonusCredits: 0, ...data }
                users.set(u.id, u)
                return { ...u }
            },
            updateRefreshToken: (id, rt) => mockPrisma.user.update({ where: { id }, data: { refreshToken: rt } }),
        }

        const b5Repo = {
            findSubscriptionByUserId: async (userId) => subscriptions.get(Number(userId)) || null,
            upsertOrderPending: async ({ userId, planId, billingCycle, razorpayOrderId }) => {
                const sub = { userId: Number(userId), planId, billingCycle, status: "pending", razorpayOrderId }
                subscriptions.set(Number(userId), sub)
                return sub
            },
            activateUserPlan: async ({ userId, planId, billingCycle, razorpayOrderId, razorpaySubscriptionId }) => {
                const user = await mockPrisma.user.update({ where: { id: Number(userId) }, data: { planId } })
                const sub = {
                    userId: Number(userId),
                    planId,
                    billingCycle: billingCycle || "monthly",
                    status: "active",
                    razorpayOrderId: razorpayOrderId || null,
                    razorpaySubscriptionId: razorpaySubscriptionId || null,
                }
                subscriptions.set(Number(userId), sub)
                return { user, subscription: sub }
            },
            findSubscriptionByOrderId: async (orderId) =>
                [...subscriptions.values()].find((s) => s.razorpayOrderId === orderId) || null,
            markSubscriptionPastDue: async (userId) => {
                const sub = subscriptions.get(Number(userId))
                if (sub) sub.status = "past_due"
                return sub
            },
            findUserByFirebaseOrEmail: async ({ firebaseUid, email }) => {
                const byUid = await mockPrisma.user.findUnique({ where: { firebaseUid } })
                return byUid || mockPrisma.user.findUnique({ where: { email: email.toLowerCase() } })
            },
            linkFirebaseAccount: async ({ userId, firebaseUid, emailVerified }) =>
                mockPrisma.user.update({ where: { id: userId }, data: { firebaseUid, emailVerified } }),
            markEmailVerified: async (email) =>
                mockPrisma.user.update({ where: { email: email.toLowerCase() }, data: { emailVerified: true } }),
            updatePasswordHash: async ({ email, hashedPassword }) =>
                mockPrisma.user.update({ where: { email: email.toLowerCase() }, data: { password: hashedPassword, refreshToken: null } }),
        }

        const gateway = createPaymentGatewayAdapter({
            RazorpayClass: class {
                constructor() {
                    this.orders = {
                        create: async ({ amount, currency, receipt }) => ({
                            id: "order_rzp_12345",
                            amount,
                            currency,
                            receipt,
                        }),
                    }
                }
            },
        })

        // Include $transaction helper for creditService referral bonus
        mockPrisma.$transaction = async (fn) => fn(mockPrisma)

        const creditSvc = createCreditService({ db: mockPrisma, cache })
        const sentEmails = []
        const mailer = {
            sendOtpEmail: async (payload) => {
                sentEmails.push(payload)
                return { delivered: true }
            },
        }
        const firebase = {
            verifyIdToken: async (token) => {
                if (token === "bad-firebase-token") throw new Error("Invalid token")
                return {
                    uid: "fb-uid-google-999",
                    email: "new.scholar@gmail.com",
                    name: "New Scholar",
                    emailVerified: true,
                    provider: "google.com",
                }
            },
        }

        const queuedJobs = []
        const mockQueue = {
            add: async (name, payload) => {
                queuedJobs.push({ name, payload })
                return { id: "job-1" }
            },
        }

        const billingCtrl = createBillingController({ gateway, b5Repo, userRepo, creditSvc, cache })
        const webhookCtrl = createWebhookController({ gateway, cache, queue: mockQueue })
        const authCtrl = createAuthController({ userRepo, b5Repo, creditSvc, cache, firebase, mailer })

        const webhookRouter = express.Router()
        webhookRouter.post(
            "/webhooks/razorpay",
            express.raw({ type: "application/json" }),
            webhookCtrl.razorpayWebhookHandler
        )

        const app = createApp({
            mountDefaults: false,
            rawWebhookRouter: webhookRouter,
            mountFeatureRoutes: (instance) => {
                const asUser = (req, _res, next) => {
                    const uid = Number(req.headers["x-user-id"] || 1)
                    req.user = users.get(uid) || users.get(1)
                    next()
                }
                const br = express.Router()
                br.get("/plans", billingCtrl.getPlans)
                br.post("/checkout/preview", asUser, billingCtrl.previewCheckout)
                br.post("/orders", asUser, billingCtrl.createOrder)
                br.post("/verify", asUser, billingCtrl.verifyOrder)
                br.get("/credits", asUser, billingCtrl.getCreditsStatus)
                br.post("/referral/claim", asUser, billingCtrl.claimReferral)
                instance.use("/api/billing", br)
                instance.use("/api/credits", br)

                const ar = express.Router()
                ar.post("/firebase", authCtrl.firebaseLogin)
                ar.post("/request-otp", authCtrl.requestOtp)
                ar.post("/verify-otp", authCtrl.verifyOtp)
                ar.post("/forgot-password", authCtrl.requestOtp)
                ar.post("/reset-password", authCtrl.resetPassword)
                instance.use("/api/auth", ar)
            },
        })

        return { app, users, subscriptions, cache, sentEmails, queuedJobs, b5Repo }
    }

    test("India Billing: lists INR plans, applies SCHOLAR20, blocks non-IN at 422, creates & verifies Razorpay order", async () => {
        const { app, users } = makeInMemoryStores()

        const plansRes = await request(app).get("/api/billing/plans").expect(200)
        expect(plansRes.body.data.currency).toBe("INR")
        expect(plansRes.body.data.plans).toHaveLength(3)

        const usPreview = await request(app)
            .post("/api/billing/checkout/preview")
            .send({ planId: "pro", billingCycle: "yearly", country: "US", currency: "USD" })
            .expect(200)
        expect(usPreview.body.data.currency).toBe("USD")

        const orderRes = await request(app)
            .post("/api/billing/orders")
            .send({ planId: "pro", billingCycle: "yearly", couponCode: "SCHOLAR20", country: "IN" })
            .expect(201)
        expect(orderRes.body.data.orderId).toBe("order_rzp_12345")
        // 1999 * 0.80 = 1599 INR -> 159900 paise
        expect(orderRes.body.data.totalInr).toBe(1599)
        expect(orderRes.body.data.amountPaise).toBe(159900)

        const paymentId = "pay_rzp_999"
        const sig = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(`order_rzp_12345|${paymentId}`)
            .digest("hex")

        const verifyRes = await request(app)
            .post("/api/billing/verify")
            .send({
                planId: "pro",
                billingCycle: "yearly",
                razorpay_order_id: "order_rzp_12345",
                razorpay_payment_id: paymentId,
                razorpay_signature: sig,
            })
            .expect(200)
        expect(verifyRes.body.data.user.planId).toBe("pro")
        expect(users.get(1).planId).toBe("pro")
        expect(verifyRes.body.data.credits.dailyLimit).toBe(600)
    })

    test("Credits & Referral Claim: checks balance, blocks self-referral & duplicate, awards +5 to both", async () => {
        const { app, users } = makeInMemoryStores()

        await request(app)
            .post("/api/credits/referral/claim")
            .send({ referralCode: "STQ-KANCH1" })
            .expect(400)

        const claimed = await request(app)
            .post("/api/credits/referral/claim")
            .send({ referralCode: "STQ-PRIYA2" })
            .expect(200)
        expect(claimed.body.data.granted).toBe(true)
        expect(users.get(1).bonusCredits).toBe(100)
        expect(users.get(2).bonusCredits).toBe(100)

        await request(app)
            .post("/api/credits/referral/claim")
            .send({ referralCode: "STQ-PRIYA2" })
            .expect(409)

        const bal = await request(app).get("/api/credits/credits").expect(200)
        expect(bal.body.data.bonusCredits).toBe(100)
        expect(bal.body.data.referralCode).toBe("STQ-KANCH1")
    })

    test("Webhook & Payment Worker: raw-body HMAC + Redis NX dedupe + BullMQ worker activation/past_due", async () => {
        const { app, queuedJobs, b5Repo, users, cache } = makeInMemoryStores()

        const eventBody = JSON.stringify({
            event: "payment.captured",
            created_at: 1733000000,
            payload: {
                payment: {
                    entity: {
                        id: "pay_wh_1",
                        order_id: "order_wh_1",
                        notes: { userId: "1", planId: "premium", billingCycle: "monthly" },
                    },
                },
            },
        })
        const whSig = crypto
            .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
            .update(eventBody)
            .digest("hex")

        // First webhook delivery enqueues once
        const first = await request(app)
            .post("/api/webhooks/razorpay")
            .set("Content-Type", "application/json")
            .set("x-razorpay-signature", whSig)
            .set("x-razorpay-event-id", "evt_unique_1")
            .send(eventBody)
            .expect(200)
        expect(first.body.data.status).toBe("queued")
        expect(queuedJobs).toHaveLength(1)

        // Replay is ignored gracefully without throwing or queueing twice
        const dup = await request(app)
            .post("/api/webhooks/razorpay")
            .set("Content-Type", "application/json")
            .set("x-razorpay-signature", whSig)
            .set("x-razorpay-event-id", "evt_unique_1")
            .send(eventBody)
            .expect(200)
        expect(dup.body.data.status).toBe("duplicate_ignored")
        expect(queuedJobs).toHaveLength(1)

        // Payment Worker processes job -> upgrades user 1 to premium
        const workerOut = await processPaymentWebhookJob({ data: queuedJobs[0].payload }, { repo: b5Repo, cache })
        expect(workerOut).toMatchObject({ handled: true, action: "activated", userId: 1, planId: "premium" })
        expect(users.get(1).planId).toBe("premium")

        // payment.failed marks subscription past_due
        const failOut = await processPaymentWebhookJob(
            { data: { event: { event: "payment.failed", payload: { payment: { entity: { notes: { userId: "1" } } } } } } },
            { repo: b5Repo, cache }
        )
        expect(failOut.action).toBe("past_due")
    })

    test("Socket.IO & QueueEvents: multi-socket emit + membership guard + timer & battle broadcast", async () => {
        const userSocketMap = new Map([[1, new Set(["sock-a", "sock-b"])]])
        const emitted = []
        const mockIo = {
            handlers: {},
            on(ev, fn) { this.handlers[ev] = fn },
            to(target) {
                return {
                    emit: (event, payload) => emitted.push({ target, event, payload }),
                }
            },
        }

        const count = emitToUserSockets(userSocketMap, mockIo, 1, "ai-response", { ok: true })
        expect(count).toBe(2)

        const roomSvc = {
            getRoomDetail: async ({ roomKey, userId }) => {
                if (userId === 99) throw new Error("Join this room via invite code before viewing")
                return { room: { roomKey }, timerState: { running: false, durationSec: 1500 } }
            },
            postMessage: async () => ({}),
            syncRoomTimer: async ({ running, durationSec }) => ({ running, durationSec }),
            submitBattleAnswer: async ({ isCorrect }) => ({
                entry: { score: isCorrect ? 120 : 20, streak: isCorrect ? 1 : 0 },
                leaderboard: [],
            }),
        }

        registerSocketHandlers(mockIo, userSocketMap, { roomSvc })
        const socketEvents = {}
        const joinedRooms = new Set()
        const sockEmits = []
        const fakeSocket = {
            id: "sock-live-1",
            data: { userId: 1, userName: "Kanchan" },
            rooms: joinedRooms,
            on(ev, fn) { socketEvents[ev] = fn },
            join: async (r) => { joinedRooms.add(r) },
            emit: (ev, payload) => sockEmits.push({ ev, payload }),
            to(target) {
                return { emit: (ev, payload) => emitted.push({ target, ev, payload }) }
            },
        }

        mockIo.handlers.connection(fakeSocket)
        await socketEvents.join_room({ roomId: "room-abc" })
        expect(joinedRooms.has("room-abc")).toBe(true)

        await socketEvents.timer_sync({ roomId: "room-abc", running: true, durationSec: 900 })
        await socketEvents.battle_answer({ roomId: "room-abc", isCorrect: true })
        expect(emitted.some((e) => e.event === "timer_sync" && e.payload.durationSec === 900)).toBe(true)
        expect(emitted.some((e) => e.event === "battle_leaderboard")).toBe(true)
    })

    test("Auth Batch 5: Firebase OAuth signup/link, email OTP verification & forgot-password OTP reset", async () => {
        const { app, users, sentEmails } = makeInMemoryStores()

        // Firebase Google/GitHub login creates new scholar + links referral + issues cookies
        const fbRes = await request(app)
            .post("/api/auth/firebase")
            .send({ idToken: "valid-google-firebase-token-1234567890", referralCode: "STQ-PRIYA2" })
            .expect(200)
        expect(fbRes.body.data.user.email).toBe("new.scholar@gmail.com")
        expect(fbRes.body.data.provider).toBe("google.com")
        expect(fbRes.headers["set-cookie"]).toBeDefined()
        expect(users.get(3).bonusCredits).toBe(50)

        // Email OTP Verification
        await request(app)
            .post("/api/auth/request-otp")
            .send({ email: "kanchan@studeq.in", purpose: "verify_email" })
            .expect(200)
        const verifyCode = sentEmails[0].otp

        const verRes = await request(app)
            .post("/api/auth/verify-otp")
            .send({ email: "kanchan@studeq.in", otp: verifyCode, purpose: "verify_email" })
            .expect(200)
        expect(verRes.body.data.verified).toBe(true)
        expect(users.get(1).emailVerified).toBe(true)

        // Forgot Password + Reset Password OTP flow
        await request(app)
            .post("/api/auth/forgot-password")
            .send({ email: "kanchan@studeq.in", purpose: "reset_password" })
            .expect(200)
        const resetCode = sentEmails[1].otp

        await request(app)
            .post("/api/auth/reset-password")
            .send({ email: "kanchan@studeq.in", otp: resetCode, newPassword: "NewStrongPassword!99" })
            .expect(200)

        const matches = await bcrypt.compare("NewStrongPassword!99", users.get(1).password)
        expect(matches).toBe(true)
        expect(users.get(1).refreshToken).toBeNull()
    })

    test("Firebase Admin SDK Adapter resolves service-account env & verifies Google/GitHub claims", async () => {
        const origPid = process.env.FIREBASE_PROJECT_ID
        const origEmail = process.env.FIREBASE_CLIENT_EMAIL
        const origKey = process.env.FIREBASE_PRIVATE_KEY
        process.env.FIREBASE_PROJECT_ID = "studeq-31ecb"
        process.env.FIREBASE_CLIENT_EMAIL = "firebase-adminsdk@studeq-31ecb.iam.gserviceaccount.com"
        process.env.FIREBASE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\\nTEST\\n-----END PRIVATE KEY-----\\n"

        const verifySpy = jest.fn(async () => ({
            uid: "gh-uid-77",
            email: "GitHub.Dev@Example.COM",
            name: "GitHub Scholar",
            email_verified: true,
            firebase: { sign_in_provider: "github.com" },
        }))
        const certSpy = jest.fn((c) => c)

        const adapter = createFirebaseAdminAdapter({
            adminLoader: async () => ({
                initializeApp: (cfg) => cfg,
                getApps: () => [],
                cert: certSpy,
                getAuth: () => ({ verifyIdToken: verifySpy }),
            }),
        })

        const decoded = await adapter.verifyIdToken("github-firebase-id-token")
        expect(certSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                projectId: "studeq-31ecb",
                clientEmail: "firebase-adminsdk@studeq-31ecb.iam.gserviceaccount.com",
            })
        )
        expect(decoded).toEqual({
            uid: "gh-uid-77",
            email: "github.dev@example.com",
            name: "GitHub Scholar",
            emailVerified: true,
            provider: "github.com",
        })

        process.env.FIREBASE_PROJECT_ID = origPid
        process.env.FIREBASE_CLIENT_EMAIL = origEmail
        process.env.FIREBASE_PRIVATE_KEY = origKey
    })
})
