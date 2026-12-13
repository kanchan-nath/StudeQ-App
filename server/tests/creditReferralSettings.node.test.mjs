import test from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import express from "express"
import request from "supertest"

process.env.NODE_ENV = "test"
process.env.ACCESS_TOKEN_SECRET = "test-credit-access-secret"
process.env.REFRESH_TOKEN_SECRET = "test-credit-refresh-secret"
process.env.RAZORPAY_KEY_ID = "rzp_test_credit_key"
process.env.RAZORPAY_KEY_SECRET = "rzp_test_credit_secret"

const { createCreditService } = await import("../services/creditService.js")
const { createBillingController } = await import("../controllers/billing.controller.js")
const { createAuthController } = await import("../controllers/auth.controller.js")
const { createPaymentGatewayAdapter } = await import("../adapters/billing/paymentGateway.js")
const {
    DAILY_FREE_CREDITS,
    WELCOME_BONUS_CREDITS,
    REFERRAL_BONUS_CREDITS,
    MAX_REFERRALS_PER_MONTH,
} = await import("../constants/credits.constant.js")

function makeMemoryEnv() {
    const store = new Map()
    const cache = {
        get: async (k) => (store.has(k) ? String(store.get(k)) : null),
        set: async (k, v) => { store.set(k, String(v)); return true },
        del: async (...keys) => keys.filter((k) => store.delete(k)).length,
        delByPrefix: async (prefix) => {
            let n = 0
            for (const k of store.keys()) {
                if (k.startsWith(prefix)) { store.delete(k); n += 1 }
            }
            return n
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
            return {
                ok: true,
                remainingDaily: remDaily - spentDaily,
                remainingBonus: bonusAvail - spentBonus,
                spentDaily,
                spentBonus,
            }
        },
    }

    const users = new Map([
        [
            1,
            {
                id: 1,
                name: "Kanchan Nath",
                email: "kanchan@studeq.in",
                password: null,
                planId: "free",
                bonusCredits: 0,
                referralCode: "STQ-KANC01",
                referredById: null,
                emailVerified: true,
                firstAiActionAt: new Date("2026-12-01T00:00:00Z"),
                country: "IN",
                preferredCurrency: "INR",
                createdAt: new Date("2026-12-01T00:00:00Z"),
            },
        ],
        [
            2,
            {
                id: 2,
                name: "Aarav Sharma",
                email: "aarav.private@gmail.com",
                password: null,
                planId: "free",
                bonusCredits: 0,
                referralCode: "STQ-AARV02",
                referredById: 1,
                emailVerified: false,
                firstAiActionAt: null,
                country: "IN",
                preferredCurrency: "INR",
                createdAt: new Date("2026-12-13T10:00:00Z"),
            },
        ],
    ])

    let nextGrantId = 1
    let nextTxId = 1
    let nextRefId = 1
    const grants = []
    const txs = []
    const referrals = new Map()
    const subscriptions = new Map()

    const db = {
        user: {
            findUnique: async ({ where }) => {
                for (const u of users.values()) {
                    if (where.id && u.id === Number(where.id)) return { ...u }
                    if (where.email && u.email === where.email) return { ...u }
                    if (where.referralCode && u.referralCode === where.referralCode) return { ...u }
                }
                return null
            },
            update: async ({ where, data }) => {
                const u = users.get(Number(where.id))
                if (!u) throw new Error("User not found")
                if (typeof data.bonusCredits?.increment === "number") u.bonusCredits += data.bonusCredits.increment
                else if (typeof data.bonusCredits?.decrement === "number") u.bonusCredits -= data.bonusCredits.decrement
                else if (data.bonusCredits !== undefined) u.bonusCredits = data.bonusCredits
                for (const [k, v] of Object.entries(data)) {
                    if (k !== "bonusCredits" && v !== undefined) u[k] = v
                }
                return { ...u }
            },
        },
        creditGrant: {
            findFirst: async ({ where }) =>
                grants.find(
                    (g) =>
                        g.userId === where.userId &&
                        g.bucket === where.bucket &&
                        g.sourceRef === where.sourceRef
                ) || null,
            findMany: async ({ where }) =>
                grants
                    .filter((g) => {
                        if (where.userId && g.userId !== Number(where.userId)) return false
                        if (where.bucket && g.bucket !== where.bucket) return false
                        if (where.status && g.status !== where.status) return false
                        if (where.remainingAmount?.gt !== undefined && !(g.remainingAmount > where.remainingAmount.gt)) return false
                        if (where.expiresAt?.lte && !(g.expiresAt && new Date(g.expiresAt) <= new Date(where.expiresAt.lte))) return false
                        return true
                    })
                    .sort((a, b) => {
                        const ta = a.expiresAt ? new Date(a.expiresAt).getTime() : Infinity
                        const tb = b.expiresAt ? new Date(b.expiresAt).getTime() : Infinity
                        if (ta !== tb) return ta - tb
                        return (a.priority || 3) - (b.priority || 3)
                    }),
            create: async ({ data }) => {
                const rec = { id: nextGrantId++, grantedAt: new Date(), ...data }
                grants.push(rec)
                return { ...rec }
            },
            createMany: async ({ data }) => {
                for (const item of data) {
                    grants.push({ id: nextGrantId++, grantedAt: new Date(), ...item })
                }
                return { count: data.length }
            },
            update: async ({ where, data }) => {
                const rec = grants.find((g) => g.id === where.id)
                if (!rec) throw new Error("Grant not found")
                if (typeof data.remainingAmount?.increment === "number") {
                    rec.remainingAmount += data.remainingAmount.increment
                } else if (data.remainingAmount !== undefined) {
                    rec.remainingAmount = data.remainingAmount
                }
                if (data.status !== undefined) rec.status = data.status
                return { ...rec }
            },
        },
        creditTransaction: {
            create: async ({ data }) => {
                const rec = { id: nextTxId++, createdAt: new Date(), ...data }
                txs.push(rec)
                return rec
            },
            createMany: async ({ data }) => {
                for (const item of data) txs.push({ id: nextTxId++, createdAt: new Date(), ...item })
                return { count: data.length }
            },
            findMany: async ({ where, take = 30, skip = 0 }) =>
                txs
                    .filter((t) => t.userId === where.userId && (!where.bucket || t.bucket === where.bucket))
                    .slice()
                    .reverse()
                    .slice(skip, skip + take),
            count: async ({ where }) =>
                txs.filter((t) => t.userId === where.userId && (!where.bucket || t.bucket === where.bucket)).length,
        },
        referral: {
            findUnique: async ({ where, include }) => {
                const rec = referrals.get(Number(where.refereeId))
                if (!rec) return null
                return {
                    ...rec,
                    ...(include?.referrer ? { referrer: users.get(rec.referrerId) } : {}),
                    ...(include?.referee ? { referee: users.get(rec.refereeId) } : {}),
                }
            },
            findMany: async ({ where, include }) =>
                [...referrals.values()]
                    .filter((r) => r.referrerId === Number(where.referrerId))
                    .map((r) => ({
                        ...r,
                        ...(include?.referee ? { referee: users.get(r.refereeId) } : {}),
                    })),
            count: async ({ where }) =>
                [...referrals.values()].filter((r) => {
                    if (where.referrerId && r.referrerId !== where.referrerId) return false
                    if (where.bonusGranted !== undefined && r.bonusGranted !== where.bonusGranted) return false
                    if (where.rewardedAt?.gte && !(r.rewardedAt && new Date(r.rewardedAt) >= new Date(where.rewardedAt.gte))) return false
                    return true
                }).length,
            create: async ({ data }) => {
                const rec = { id: nextRefId++, createdAt: new Date(), ...data }
                referrals.set(Number(data.refereeId), rec)
                return { ...rec }
            },
            update: async ({ where, data }) => {
                const rec = referrals.get(Number(where.refereeId))
                if (!rec) throw new Error("Referral not found")
                Object.assign(rec, data)
                return { ...rec }
            },
            upsert: async ({ where, create, update }) => {
                const existing = referrals.get(Number(where.refereeId))
                if (existing) {
                    Object.assign(existing, update)
                    return { ...existing }
                }
                const rec = { id: nextRefId++, createdAt: new Date(), ...create }
                referrals.set(Number(where.refereeId), rec)
                return { ...rec }
            },
        },
        $transaction: async (fn) => fn(db),
    }

    const creditSvc = createCreditService({ db, cache })
    return { db, cache, users, grants, txs, referrals, subscriptions, creditSvc }
}

test("Credit Engine: grants 50 welcome bonus, sweeps expired buckets at 00:00 UTC, consumes soonest-expiring first & refunds cleanly", async () => {
    const { users, grants, txs, creditSvc } = makeMemoryEnv()
    const day1 = new Date("2026-12-13T12:00:00Z")

    const welcome = await creditSvc.grantWelcomeBonus({ userId: 1, now: day1 })
    assert.equal(welcome.granted, true)
    assert.equal(welcome.amount, WELCOME_BONUS_CREDITS)

    // Duplicate welcome bonus is idempotent
    const dup = await creditSvc.grantWelcomeBonus({ userId: 1, now: day1 })
    assert.equal(dup.granted, false)
    assert.equal(dup.reason, "already_granted")

    // Balance: 15 daily + 50 welcome = 65 total
    const bal = await creditSvc.getCreditBalance(users.get(1), { now: day1 })
    assert.equal(bal.dailyLimit, DAILY_FREE_CREDITS)
    assert.equal(bal.welcomeCredits, 50)
    assert.equal(bal.totalAvailable, 65)
    assert.equal(bal.dailyResetsAt, "2026-12-14T00:00:00.000Z")

    // Consume 20 credits: takes 15 from daily (expires tonight) + 5 from welcome bonus
    const receipt = await creditSvc.consume({ user: users.get(1), cost: 20, reason: "note_and_quiz", now: day1 })
    assert.equal(receipt.ok, true)
    assert.equal(receipt.spentDaily, 15)
    assert.equal(receipt.spentBonus, 5)
    assert.equal(receipt.totalAvailable, 45)

    // Refund restores both daily and welcome bucket
    await creditSvc.refund({ userId: 1, receipt, reason: "ai_failed_rollback" })
    const afterRefund = await creditSvc.getCreditBalance(users.get(1), { now: day1 })
    assert.equal(afterRefund.dailyRemaining, 15)
    assert.equal(afterRefund.welcomeCredits, 50)

    // Advance 15 days -> 14-day welcome bonus expires lazily & logs audit tx
    const day16 = new Date("2026-12-28T01:00:00Z")
    const afterExpiry = await creditSvc.getCreditBalance(users.get(1), { now: day16 })
    assert.equal(afterExpiry.welcomeCredits, 0)
    assert.equal(afterExpiry.dailyRemaining, 15)
    assert.equal(grants[0].status, "expired")
    assert.ok(txs.some((t) => t.reason === "credit_bucket_expired"))
})

test("Two-Sided Referrals: stays pending until emailVerified + 1st AI action, grants +100 each, hides email in history", async () => {
    const { users, creditSvc } = makeMemoryEnv()
    const now = new Date("2026-12-13T12:00:00Z")

    // Record pending referral on signup (unverified email)
    const rec = await creditSvc.recordPendingReferral({
        referrerId: 1,
        refereeId: 2,
        referralCodeUsed: "STQ-KANC01",
        emailVerified: false,
    })
    assert.equal(rec.recorded, true)
    assert.equal(rec.referral.status, "pending_verification")
    assert.equal(users.get(1).bonusCredits, 0)
    assert.equal(users.get(2).bonusCredits, 0)

    // Email verification advances status to pending_first_ai (still 0 credits granted)
    const verified = await creditSvc.markReferralEmailVerified({ refereeId: 2 })
    assert.equal(verified.updated, true)
    assert.equal(verified.referral.status, "pending_first_ai")
    users.get(2).emailVerified = true

    // Referee performs 1st AI action -> automatically unlocks +100 each!
    const consumeRes = await creditSvc.consume({
        user: users.get(2),
        cost: 6,
        reason: "quiz_generate",
        now,
    })
    assert.equal(consumeRes.ok, true)
    assert.equal(users.get(1).bonusCredits, REFERRAL_BONUS_CREDITS)
    assert.equal(users.get(2).bonusCredits, REFERRAL_BONUS_CREDITS)

    // Check Referrer Dashboard: Name + Initials ONLY, ZERO email leaked
    const referrerDash = await creditSvc.getReferralDashboard({ user: users.get(1), now })
    assert.equal(referrerDash.stats.rewardedCount, 1)
    assert.equal(referrerDash.stats.lifetimeCreditsEarned, 100)
    assert.equal(referrerDash.stats.monthlyCap, MAX_REFERRALS_PER_MONTH)
    assert.equal(referrerDash.history[0].refereeName, "Aarav Sharma")
    assert.equal(referrerDash.history[0].refereeInitials, "AS")
    assert.equal("email" in referrerDash.history[0], false)
    assert.equal("refereeEmail" in referrerDash.history[0], false)

    // Check Referee Dashboard: sees who referred them + credits received
    const refereeDash = await creditSvc.getReferralDashboard({ user: users.get(2), now })
    assert.equal(refereeDash.referredBy.referrerName, "Kanchan Nath")
    assert.equal(refereeDash.referredBy.creditsReceived, 100)
})

test("Billing & Settings APIs: USD/INR plans, Top-Up pack purchase, Profile update & Data export", async () => {
    const { db, cache, users, creditSvc } = makeMemoryEnv()
    const userRepo = {
        findByEmail: (email) => db.user.findUnique({ where: { email } }),
        findSafeById: (id) => db.user.findUnique({ where: { id } }),
        findByReferralCode: (code) => db.user.findUnique({ where: { referralCode: code } }),
        updateRefreshToken: async () => {},
    }
    const b5Repo = {
        findSubscriptionByUserId: async () => null,
        upsertOrderPending: async () => ({}),
        activateUserPlan: async ({ userId, planId }) => ({
            user: await db.user.update({ where: { id: userId }, data: { planId } }),
            subscription: { userId, planId, status: "active" },
        }),
    }
    const gateway = createPaymentGatewayAdapter({
        RazorpayClass: class {
            constructor() {
                this.orders = {
                    create: async ({ amount, currency, receipt }) => ({
                        id: "order_pack_001",
                        amount,
                        currency,
                        receipt,
                    }),
                }
            }
        },
    })

    const billingCtrl = createBillingController({ gateway, b5Repo, userRepo, creditSvc, cache })
    const authCtrl = createAuthController({ userRepo, b5Repo, creditSvc, cache, db })

    const invoke = (handler, { body = {}, params = {}, query = {}, user = users.get(1) } = {}) =>
        new Promise((resolve, reject) => {
            const req = { body, params, query, user, headers: {} }
            const res = {
                statusCode: 200,
                headers: {},
                status(code) { this.statusCode = code; return this },
                setHeader(k, v) { this.headers[k] = v; return this },
                json(payload) { resolve({ status: this.statusCode, body: payload }); return this },
            }
            Promise.resolve(handler(req, res, (err) => (err ? reject(err) : resolve({ status: res.statusCode, body: null })))).catch(reject)
        })

    // 1. Plans + Top-Up packs + Feature Credit Chart
    const plansRes = await invoke(billingCtrl.getPlans)
    assert.equal(plansRes.status, 200)
    assert.deepEqual(plansRes.body.data.currencies, ["INR", "USD"])
    assert.equal(plansRes.body.data.topupPacks.length, 2)
    assert.ok(plansRes.body.data.featureCreditChart.length >= 15)

    // 2. Validate referral code returns first name only (no email)
    const valRes = await invoke(billingCtrl.validateReferralCode, { params: { code: "STQ-KANC01" } })
    assert.equal(valRes.status, 200)
    assert.equal(valRes.body.data.valid, true)
    assert.equal(valRes.body.data.referrerFirstName, "Kanchan")
    assert.equal(valRes.body.data.rewardCredits, 100)

    // 3. Purchase Exam Cram Pack (300 credits, ₹149 + 18% GST = ₹175.82)
    const orderRes = await invoke(billingCtrl.createOrder, { body: { packId: "cram_300", country: "IN" } })
    assert.equal(orderRes.status, 201)
    assert.equal(orderRes.body.data.subtotalInr, 149)
    assert.equal(orderRes.body.data.gstInr, 26.82)
    assert.equal(orderRes.body.data.totalInr, 175.82)
    assert.equal(orderRes.body.data.creditsGranted, 300)

    const payId = "pay_cram_1"
    const sig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`order_pack_001|${payId}`)
        .digest("hex")

    const verifyRes = await invoke(billingCtrl.verifyOrder, {
        body: {
            packId: "cram_300",
            razorpay_order_id: "order_pack_001",
            razorpay_payment_id: payId,
            razorpay_signature: sig,
        },
    })
    assert.equal(verifyRes.status, 200)
    assert.equal(verifyRes.body.data.credits.topupCredits, 300)

    // 4. Update Profile Settings (USD preference + bio + institution)
    const profRes = await invoke(authCtrl.updateProfile, {
        body: {
            bio: "Preparing for GATE CS 2027",
            institution: "IIT Delhi",
            preferredCurrency: "USD",
            focusMinutes: 50,
            notifyCreditExpiry: true,
        },
    })
    assert.equal(profRes.status, 200)
    assert.equal(profRes.body.data.preferredCurrency, "USD")
    assert.equal(profRes.body.data.focusMinutes, 50)

    // 5. Export user data includes profile + credits + referrals + transactions
    const expRes = await invoke(authCtrl.exportUserData, { user: users.get(1) })
    assert.equal(expRes.status, 200)
    assert.equal(expRes.body.data.profile.institution, "IIT Delhi")
    assert.equal(expRes.body.data.credits.topupCredits, 300)
})
