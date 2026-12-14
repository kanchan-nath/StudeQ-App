import prisma from "../lib/prisma.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import {
    BUCKET_PRIORITY,
    DAILY_FREE_CREDITS,
    MAX_REFERRALS_PER_MONTH,
    PLAN_ROLLOVER_RATIO,
    REFERRAL_BONUS_CREDITS,
    REFERRAL_BONUS_TTL_DAYS,
    WELCOME_BONUS_CREDITS,
    WELCOME_BONUS_TTL_DAYS,
    getPlanDailyLimit,
    getPlanMonthlyCredits,
} from "../constants/credits.constant.js"
import { PLAN_CATALOG, TOPUP_PACKS } from "../constants/plans.constant.js"
import defaultEmailService from "./emailService.js"
import logger from "../logger/index.js"

export const getUtcDayKey = (now = new Date()) => {
    const d = now instanceof Date ? now : new Date(now)
    return d.toISOString().slice(0, 10)
}

export const getNextUtcMidnightIso = (now = new Date()) => {
    const d = now instanceof Date ? now : new Date(now)
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0))
    return next.toISOString()
}

export const getAvatarInitials = (name = "Scholar") => {
    const parts = String(name || "Scholar")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
    if (!parts.length) return "ST"
    return parts
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
}

const addDays = (date, days) => {
    const d = date instanceof Date ? new Date(date.getTime()) : new Date(date)
    d.setUTCDate(d.getUTCDate() + Number(days))
    return d
}

export const sweepExpiredGrants = async ({ userId, db = prisma, cache = defaultRedisAdapter, now = new Date() }) => {
    if (!userId || !db?.creditGrant?.findMany) return { expiredCount: 0, expiredAmount: 0 }

    const expired = await db.creditGrant.findMany({
        where: {
            userId: Number(userId),
            status: "active",
            expiresAt: { lte: now },
            remainingAmount: { gt: 0 },
        },
    })

    if (!expired.length) return { expiredCount: 0, expiredAmount: 0 }

    let expiredAmount = 0
    for (const grant of expired) {
        const rem = Math.max(0, Number(grant.remainingAmount || 0))
        expiredAmount += rem
        await db.creditGrant.update({
            where: { id: grant.id },
            data: { status: "expired", remainingAmount: 0 },
        })
        if (db?.creditTransaction?.create) {
            try {
                await db.creditTransaction.create({
                    data: {
                        userId: Number(userId),
                        delta: -rem,
                        bucket: grant.bucket,
                        reason: "credit_bucket_expired",
                        referenceId: String(grant.id),
                    },
                })
            } catch (err) {
                logger.error("Credit expiry audit log failed:", err.message)
            }
        }
    }

    if (expiredAmount > 0 && db?.user?.update) {
        try {
            const current = await db.user.findUnique({ where: { id: Number(userId) } })
            const nextBonus = Math.max(0, Number(current?.bonusCredits || 0) - expiredAmount)
            await db.user.update({
                where: { id: Number(userId) },
                data: { bonusCredits: nextBonus },
            })
            await cache.del(`user-cache:${userId}`)
        } catch (err) {
            logger.error("User bonusCredits sync after expiry failed:", err.message)
        }
    }

    return { expiredCount: expired.length, expiredAmount }
}

export const getCreditBalance = async (
    user,
    { cache = defaultRedisAdapter, db = prisma, now = new Date() } = {}
) => {
    const dayKey = getUtcDayKey(now)
    const dailyResetsAt = getNextUtcMidnightIso(now)
    const dailyKey = `credits:daily:${user.id}:${dayKey}`
    const planId = user.planId || "free"
    const dailyLimit = getPlanDailyLimit(planId)
    const usedRaw = await cache.get(dailyKey)
    const dailyUsed = Math.max(0, Number(usedRaw || 0))
    const dailyRemaining = Math.max(0, dailyLimit - dailyUsed)

    let activeBuckets = []
    if (db?.creditGrant?.findMany) {
        try {
            await sweepExpiredGrants({ userId: user.id, db, cache, now })
            activeBuckets = await db.creditGrant.findMany({
                where: {
                    userId: Number(user.id),
                    status: "active",
                    remainingAmount: { gt: 0 },
                },
                orderBy: [{ expiresAt: "asc" }, { priority: "asc" }],
            })
        } catch (err) {
            logger.warn("creditGrant lookup fallback:", err.message)
        }
    }

    let welcomeCredits = 0
    let referralCredits = 0
    let planCredits = 0
    let topupCredits = 0
    let grantTotal = 0

    for (const g of activeBuckets) {
        const rem = Math.max(0, Number(g.remainingAmount || 0))
        grantTotal += rem
        if (g.bucket === "welcome") welcomeCredits += rem
        else if (g.bucket === "referral" || g.bucket === "bonus") referralCredits += rem
        else if (g.bucket === "plan_monthly" || g.bucket === "plan_rollover") planCredits += rem
        else if (g.bucket === "topup") topupCredits += rem
    }

    const legacyBonus = Math.max(0, Number(user.bonusCredits || 0))
    const bonusCredits = activeBuckets.length > 0 ? grantTotal : legacyBonus
    const nextExpiring = activeBuckets.find((b) => b.expiresAt) || null

    return {
        planId,
        dayKey,
        dailyLimit,
        dailyUsed,
        dailyRemaining,
        dailyResetsAt,
        welcomeCredits,
        referralCredits,
        planCredits,
        topupCredits,
        bonusCredits,
        totalAvailable: dailyRemaining + bonusCredits,
        nextExpiringBucket: nextExpiring
            ? {
                  bucket: nextExpiring.bucket,
                  remainingAmount: nextExpiring.remainingAmount,
                  expiresAt: nextExpiring.expiresAt,
              }
            : null,
        activeBuckets: activeBuckets.map((b) => ({
            id: b.id,
            bucket: b.bucket,
            initialAmount: b.initialAmount,
            remainingAmount: b.remainingAmount,
            expiresAt: b.expiresAt,
            grantedAt: b.grantedAt,
        })),
    }
}

export const createCreditService = ({
    cache = defaultRedisAdapter,
    db = prisma,
    emailSvc = defaultEmailService,
} = {}) => {
    const grantBucket = async ({
        userId,
        bucket = "bonus",
        amount,
        ttlDays = null,
        reason = "credit_grant",
        sourceRef = null,
        now = new Date(),
    }) => {
        const cleanAmount = Math.max(0, Number(amount || 0))
        if (!userId || cleanAmount <= 0) return { granted: false, reason: "invalid_amount" }

        // Idempotency check if sourceRef is provided
        if (sourceRef && db?.creditGrant?.findFirst) {
            const existing = await db.creditGrant.findFirst({
                where: { userId: Number(userId), bucket, sourceRef: String(sourceRef) },
            })
            if (existing) {
                return { granted: false, reason: "already_granted", grant: existing }
            }
        }

        const expiresAt = ttlDays ? addDays(now, ttlDays) : null
        let grant = null

        if (db?.creditGrant?.create) {
            grant = await db.creditGrant.create({
                data: {
                    userId: Number(userId),
                    bucket,
                    priority: BUCKET_PRIORITY[bucket] || 3,
                    initialAmount: cleanAmount,
                    remainingAmount: cleanAmount,
                    status: "active",
                    sourceRef: sourceRef ? String(sourceRef) : null,
                    expiresAt,
                },
            })
        }

        if (db?.user?.update) {
            await db.user.update({
                where: { id: Number(userId) },
                data: { bonusCredits: { increment: cleanAmount } },
            })
            await cache.del(`user-cache:${userId}`)
        }

        if (db?.creditTransaction?.create) {
            try {
                await db.creditTransaction.create({
                    data: {
                        userId: Number(userId),
                        delta: cleanAmount,
                        bucket,
                        reason,
                        referenceId: sourceRef ? String(sourceRef) : null,
                    },
                })
            } catch (err) {
                logger.error("Credit grant tx log failed:", err.message)
            }
        }

        return { granted: true, amount: cleanAmount, expiresAt, grant }
    }

    const grantWelcomeBonus = async ({ userId, now = new Date() }) =>
        grantBucket({
            userId,
            bucket: "welcome",
            amount: WELCOME_BONUS_CREDITS,
            ttlDays: WELCOME_BONUS_TTL_DAYS,
            reason: "welcome_signup_bonus",
            sourceRef: `welcome:${userId}`,
            now,
        })

    const grantPlanCredits = async ({ userId, planId, billingCycle = "monthly", sourceRef = null, now = new Date() }) => {
        const monthlyCredits = getPlanMonthlyCredits(planId)
        if (monthlyCredits <= 0) return { granted: false, reason: "free_plan" }

        const plan = PLAN_CATALOG[planId]
        const rolloverCap = plan?.rolloverCap || Math.round(monthlyCredits * PLAN_ROLLOVER_RATIO)
        let rolledOver = 0

        if (db?.creditGrant?.findMany) {
            const prevMonthly = await db.creditGrant.findMany({
                where: { userId: Number(userId), bucket: "plan_monthly", status: "active", remainingAmount: { gt: 0 } },
            })
            const unused = prevMonthly.reduce((sum, g) => sum + Number(g.remainingAmount || 0), 0)
            rolledOver = Math.min(rolloverCap, Math.round(unused * PLAN_ROLLOVER_RATIO))
            for (const g of prevMonthly) {
                await db.creditGrant.update({ where: { id: g.id }, data: { status: "expired", remainingAmount: 0 } })
            }
        }

        if (rolledOver > 0) {
            await grantBucket({
                userId,
                bucket: "plan_rollover",
                amount: rolledOver,
                ttlDays: 60,
                reason: "plan_cycle_rollover",
                sourceRef: sourceRef ? `rollover:${sourceRef}` : null,
                now,
            })
        }

        const ttlDays = billingCycle === "yearly" ? 365 : 30
        const granted = await grantBucket({
            userId,
            bucket: "plan_monthly",
            amount: monthlyCredits,
            ttlDays,
            reason: `plan_${planId}_${billingCycle}`,
            sourceRef: sourceRef || `plan:${planId}:${getUtcDayKey(now)}`,
            now,
        })

        return { ...granted, rolledOver }
    }

    const grantTopupPack = async ({ userId, packId, sourceRef = null, now = new Date() }) => {
        const pack = TOPUP_PACKS[packId]
        if (!pack) return { granted: false, reason: "invalid_pack" }
        return grantBucket({
            userId,
            bucket: "topup",
            amount: pack.credits,
            ttlDays: pack.expiryMonths * 30,
            reason: `topup_${pack.id}`,
            sourceRef: sourceRef || `topup:${pack.id}:${Date.now()}`,
            now,
        })
    }

    const recordPendingReferral = async ({
        referrerId,
        refereeId,
        referralCodeUsed = null,
        emailVerified = false,
    }) => {
        if (!referrerId || !refereeId || Number(referrerId) === Number(refereeId)) {
            return { recorded: false, reason: "invalid_pair" }
        }
        if (!db?.referral?.findUnique) return { recorded: false, reason: "db_unavailable" }

        const existing = await db.referral.findUnique({ where: { refereeId: Number(refereeId) } })
        if (existing) return { recorded: false, reason: "already_recorded", referral: existing }

        const status = emailVerified ? "pending_first_ai" : "pending_verification"
        const referral = await db.referral.create({
            data: {
                referrerId: Number(referrerId),
                refereeId: Number(refereeId),
                referralCodeUsed,
                status,
                bonusGranted: false,
            },
        })
        return { recorded: true, referral }
    }

    const markReferralEmailVerified = async ({ refereeId }) => {
        if (!refereeId || !db?.referral?.findUnique) return { updated: false }
        const existing = await db.referral.findUnique({ where: { refereeId: Number(refereeId) } })
        if (!existing || existing.status !== "pending_verification") return { updated: false }

        const updated = await db.referral.update({
            where: { refereeId: Number(refereeId) },
            data: { status: "pending_first_ai" },
        })
        return { updated: true, referral: updated }
    }

    const unlockReferralOnFirstAiAction = async ({
        userId,
        bonusAmount = REFERRAL_BONUS_CREDITS,
        now = new Date(),
    }) => {
        if (!userId || !db?.referral?.findUnique) return { unlocked: false, reason: "db_unavailable" }
        const pending = await db.referral.findUnique({ where: { refereeId: Number(userId) } })
        if (!pending || pending.bonusGranted || pending.status === "rejected") {
            return { unlocked: false, reason: "no_pending_referral" }
        }

        // Verify referee email is verified before unlocking
        if (db?.user?.findUnique) {
            const referee = await db.user.findUnique({ where: { id: Number(userId) } })
            if (referee && referee.emailVerified === false) {
                return { unlocked: false, reason: "email_not_verified" }
            }
        }

        // Anti-abuse: enforce referrer monthly cap (10 rewarded referrals/month)
        if (db?.referral?.count) {
            const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0))
            const monthlyCount = await db.referral.count({
                where: {
                    referrerId: pending.referrerId,
                    bonusGranted: true,
                    rewardedAt: { gte: monthStart },
                },
            })
            if (monthlyCount >= MAX_REFERRALS_PER_MONTH) {
                return { unlocked: false, reason: "referrer_monthly_cap_reached" }
            }
        }

        const outcome = await grantReferralBonus({
            referrerId: pending.referrerId,
            refereeId: Number(userId),
            bonusAmount,
            referralCodeUsed: pending.referralCodeUsed,
            now,
        })

        return { unlocked: Boolean(outcome.granted), ...outcome }
    }

    const consume = async ({ user, cost, reason = "ai_action", referenceId = null, now = new Date() }) => {
        if (!user?.id) throw new Error("creditService.consume: user.id required")
        const cleanCost = Math.max(1, Number(cost || 1))
        const dayKey = getUtcDayKey(now)
        const dailyResetsAt = getNextUtcMidnightIso(now)
        const dailyKey = `credits:daily:${user.id}:${dayKey}`
        const dailyLimit = getPlanDailyLimit(user.planId)

        // Lazy expiry sweep before reading available bonus buckets
        await sweepExpiredGrants({ userId: user.id, db, cache, now }).catch(() => {})

        let activeGrants = []
        if (db?.creditGrant?.findMany) {
            try {
                activeGrants = await db.creditGrant.findMany({
                    where: { userId: Number(user.id), status: "active", remainingAmount: { gt: 0 } },
                    orderBy: [{ expiresAt: "asc" }, { priority: "asc" }],
                })
            } catch {
                activeGrants = []
            }
        }

        const grantBonusAvail = activeGrants.reduce((sum, g) => sum + Number(g.remainingAmount || 0), 0)
        const bonusAvail = activeGrants.length > 0 ? grantBonusAvail : Math.max(0, Number(user.bonusCredits || 0))

        let outcome
        try {
            outcome = await cache.consumeCreditsAtomic({
                dailyKey,
                dailyLimit,
                cost: cleanCost,
                bonusAvail,
                ttlSeconds: 86400,
            })
        } catch (err) {
            logger.warn("Redis atomic credit script unavailable, using read/write fallback:", err.message)
            const currentUsed = Number((await cache.get(dailyKey)) || 0)
            const remDaily = Math.max(0, dailyLimit - currentUsed)
            if (remDaily + bonusAvail < cleanCost) {
                return {
                    ok: false,
                    dailyLimit,
                    dailyRemaining: remDaily,
                    bonusRemaining: bonusAvail,
                    totalAvailable: remDaily + bonusAvail,
                    dailyResetsAt,
                    spentDaily: 0,
                    spentBonus: 0,
                    bucketAllocations: [],
                }
            }
            const spentDaily = Math.min(remDaily, cleanCost)
            const spentBonus = cleanCost - spentDaily
            if (spentDaily > 0) {
                await cache.set(dailyKey, currentUsed + spentDaily, 86400)
            }
            outcome = {
                ok: true,
                remainingDaily: remDaily - spentDaily,
                remainingBonus: bonusAvail - spentBonus,
                spentDaily,
                spentBonus,
            }
        }

        if (!outcome.ok) {
            return {
                ok: false,
                dailyLimit,
                dailyRemaining: outcome.remainingDaily,
                bonusRemaining: outcome.remainingBonus,
                totalAvailable: outcome.remainingDaily + outcome.remainingBonus,
                dailyResetsAt,
                spentDaily: 0,
                spentBonus: 0,
                bucketAllocations: [],
            }
        }

        // Deduct from soonest-expiring CreditGrant buckets when spentBonus > 0
        const bucketAllocations = []
        if (outcome.spentBonus > 0) {
            let remainingToDeduct = outcome.spentBonus
            for (const g of activeGrants) {
                if (remainingToDeduct <= 0) break
                const take = Math.min(Number(g.remainingAmount || 0), remainingToDeduct)
                if (take > 0 && db?.creditGrant?.update) {
                    const nextRem = Number(g.remainingAmount) - take
                    await db.creditGrant.update({
                        where: { id: g.id },
                        data: {
                            remainingAmount: nextRem,
                            status: nextRem <= 0 ? "depleted" : "active",
                        },
                    })
                    bucketAllocations.push({ grantId: g.id, bucket: g.bucket, amount: take })
                    remainingToDeduct -= take
                }
            }
            if (db?.user?.update) {
                await db.user.update({
                    where: { id: user.id },
                    data: { bonusCredits: { decrement: outcome.spentBonus } },
                })
                await cache.del(`user-cache:${user.id}`)
            }
        }

        const totalAvailable = outcome.remainingDaily + outcome.remainingBonus

        if (db?.creditTransaction?.create) {
            try {
                await db.creditTransaction.create({
                    data: {
                        userId: user.id,
                        delta: -cleanCost,
                        bucket: bucketAllocations[0]?.bucket || (outcome.spentBonus > 0 ? "bonus" : "daily"),
                        reason,
                        referenceId,
                        balanceAfter: totalAvailable,
                        metadata: bucketAllocations.length ? { bucketAllocations } : undefined,
                    },
                })
            } catch (err) {
                logger.error("Credit tx log failed:", err.message) // non-fatal audit log
            }
        }

        // Non-fatal: record firstAiActionAt & unlock pending referral on 1st AI action
        if (!user.firstAiActionAt) {
            try {
                if (db?.user?.update) {
                    await db.user.update({
                        where: { id: user.id },
                        data: { firstAiActionAt: now },
                    })
                }
                await unlockReferralOnFirstAiAction({ userId: user.id, now })
            } catch (err) {
                logger.warn("First AI action referral unlock skipped:", err.message)
            }
        }

        return {
            ok: true,
            dayKey,
            dailyKey,
            dailyLimit,
            dailyRemaining: outcome.remainingDaily,
            bonusRemaining: outcome.remainingBonus,
            totalAvailable,
            dailyResetsAt,
            spentDaily: outcome.spentDaily,
            spentBonus: outcome.spentBonus,
            bucketAllocations,
        }
    }

    const refund = async ({ userId, receipt, reason = "ai_rollback" }) => {
        if (!receipt?.ok) return false
        if (receipt.spentDaily > 0 && receipt.dailyKey) {
            const currentUsed = Number((await cache.get(receipt.dailyKey)) || 0)
            const reverted = Math.max(0, currentUsed - receipt.spentDaily)
            await cache.set(receipt.dailyKey, reverted, 86400)
        }
        if (Array.isArray(receipt.bucketAllocations) && db?.creditGrant?.update) {
            for (const alloc of receipt.bucketAllocations) {
                try {
                    await db.creditGrant.update({
                        where: { id: alloc.grantId },
                        data: { remainingAmount: { increment: alloc.amount }, status: "active" },
                    })
                } catch (err) {
                    logger.error("Grant refund failed:", err.message)
                }
            }
        }
        if (receipt.spentBonus > 0 && db?.user?.update) {
            await db.user.update({
                where: { id: userId },
                data: { bonusCredits: { increment: receipt.spentBonus } },
            })
            await cache.del(`user-cache:${userId}`)
        }
        if (db?.creditTransaction?.create) {
            try {
                await db.creditTransaction.create({
                    data: {
                        userId,
                        delta: receipt.spentDaily + receipt.spentBonus,
                        bucket: receipt.spentBonus > 0 ? "bonus" : "daily",
                        reason,
                    },
                })
            } catch (err) {
                logger.error("Credit refund log failed:", err.message)
            }
        }
        return true
    }

    const grantReferralBonus = async ({
        referrerId,
        refereeId,
        bonusAmount = REFERRAL_BONUS_CREDITS,
        referralCodeUsed = null,
        now = new Date(),
    }) => {
        if (!referrerId || !refereeId || Number(referrerId) === Number(refereeId)) {
            return { granted: false, reason: "invalid_pair" }
        }
        if (!db?.referral?.findUnique) {
            return { granted: false, reason: "db_unavailable" }
        }

        const existing = await db.referral.findUnique({ where: { refereeId: Number(refereeId) } })
        if (existing?.bonusGranted) {
            return { granted: false, reason: "already_granted" }
        }

        const expiresAt = addDays(now, REFERRAL_BONUS_TTL_DAYS)

        await db.$transaction(async (tx) => {
            await tx.referral.upsert({
                where: { refereeId: Number(refereeId) },
                create: {
                    referrerId: Number(referrerId),
                    refereeId: Number(refereeId),
                    referralCodeUsed,
                    status: "rewarded",
                    bonusGranted: true,
                    referrerCredits: bonusAmount,
                    refereeCredits: bonusAmount,
                    rewardedAt: now,
                },
                update: {
                    status: "rewarded",
                    bonusGranted: true,
                    referrerCredits: bonusAmount,
                    refereeCredits: bonusAmount,
                    rewardedAt: now,
                },
            })

            if (tx?.creditGrant?.createMany) {
                await tx.creditGrant.createMany({
                    data: [
                        {
                            userId: Number(referrerId),
                            bucket: "referral",
                            priority: BUCKET_PRIORITY.referral,
                            initialAmount: bonusAmount,
                            remainingAmount: bonusAmount,
                            status: "active",
                            sourceRef: `referral:${refereeId}`,
                            expiresAt,
                        },
                        {
                            userId: Number(refereeId),
                            bucket: "referral",
                            priority: BUCKET_PRIORITY.referral,
                            initialAmount: bonusAmount,
                            remainingAmount: bonusAmount,
                            status: "active",
                            sourceRef: `referred_by:${referrerId}`,
                            expiresAt,
                        },
                    ],
                })
            }

            await tx.user.update({
                where: { id: Number(referrerId) },
                data: { bonusCredits: { increment: bonusAmount } },
            })
            await tx.user.update({
                where: { id: Number(refereeId) },
                data: { bonusCredits: { increment: bonusAmount }, referredById: Number(referrerId) },
            })
            await tx.creditTransaction.createMany({
                data: [
                    {
                        userId: Number(referrerId),
                        delta: bonusAmount,
                        bucket: "bonus",
                        reason: "referral_referrer_bonus",
                        referenceId: String(refereeId),
                    },
                    {
                        userId: Number(refereeId),
                        delta: bonusAmount,
                        bucket: "bonus",
                        reason: "referral_referee_bonus",
                        referenceId: String(referrerId),
                    },
                ],
            })
        })

        await cache.del(`user-cache:${referrerId}`, `user-cache:${refereeId}`)

        // Non-fatal two-sided referral reward unlocked emails
        if (emailSvc?.sendTemplateEmail && db?.user?.findUnique) {
            Promise.all([
                db.user.findUnique({ where: { id: Number(referrerId) }, select: { id: true, name: true, email: true, notifyReferral: true } }),
                db.user.findUnique({ where: { id: Number(refereeId) }, select: { id: true, name: true, email: true, notifyReferral: true } }),
            ])
                .then(([referrer, referee]) => {
                    if (referrer?.email) {
                        emailSvc.sendTemplateEmail({
                            user: referrer,
                            templateKey: "referral_rewarded",
                            data: { creditsEarned: bonusAmount, friendName: referee?.name || "your friend" },
                        }).catch(() => {})
                    }
                    if (referee?.email) {
                        emailSvc.sendTemplateEmail({
                            user: referee,
                            templateKey: "referral_rewarded",
                            data: { creditsEarned: bonusAmount, friendName: referrer?.name || "your friend" },
                        }).catch(() => {})
                    }
                })
                .catch((err) => logger.error("Non-fatal referral reward email failed:", err?.message))
        }

        return { granted: true, bonusAmount, expiresAt }
    }

    const getCreditLedger = async ({ user, bucket = null, limit = 30, offset = 0, now = new Date() }) => {
        const balance = await getCreditBalance(user, { cache, db, now })
        let transactions = []
        let total = 0

        if (db?.creditTransaction?.findMany) {
            const where = {
                userId: Number(user.id),
                ...(bucket && bucket !== "all" ? { bucket } : {}),
            }
            transactions = await db.creditTransaction.findMany({
                where,
                orderBy: { createdAt: "desc" },
                take: Math.min(100, Math.max(1, Number(limit || 30))),
                skip: Math.max(0, Number(offset || 0)),
            })
            total = db.creditTransaction.count ? await db.creditTransaction.count({ where }) : transactions.length
        }

        return {
            balance,
            transactions,
            total,
        }
    }

    const getReferralDashboard = async ({ user, now = new Date() }) => {
        const userId = Number(user.id)
        const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0))

        let invitedRows = []
        let receivedRow = null

        if (db?.referral?.findMany) {
            invitedRows = await db.referral.findMany({
                where: { referrerId: userId },
                include: { referee: { select: { id: true, name: true, createdAt: true } } },
                orderBy: { createdAt: "desc" },
            })
        }

        if (db?.referral?.findUnique) {
            receivedRow = await db.referral.findUnique({
                where: { refereeId: userId },
                include: { referrer: { select: { id: true, name: true } } },
            })
        }

        const rewardedRows = invitedRows.filter((r) => r.bonusGranted || r.status === "rewarded")
        const monthlyRewardedCount = rewardedRows.filter(
            (r) => r.rewardedAt && new Date(r.rewardedAt) >= monthStart
        ).length
        const lifetimeCreditsEarned = rewardedRows.reduce(
            (sum, r) => sum + Number(r.referrerCredits || REFERRAL_BONUS_CREDITS),
            0
        )

        // Strictly Name + Avatar Initials only (no email exposed per privacy policy)
        const history = invitedRows.map((r) => {
            const name = r.referee?.name || "StudeQ Scholar"
            return {
                id: r.id,
                refereeName: name,
                refereeInitials: getAvatarInitials(name),
                joinedAt: r.referee?.createdAt || r.createdAt,
                status: r.bonusGranted ? "rewarded" : r.status || "pending_first_ai",
                creditsEarned: r.bonusGranted ? Number(r.referrerCredits || REFERRAL_BONUS_CREDITS) : 0,
                rewardedAt: r.rewardedAt || null,
            }
        })

        const referredBy = receivedRow
            ? {
                  referrerName: receivedRow.referrer?.name || "StudeQ Scholar",
                  referrerInitials: getAvatarInitials(receivedRow.referrer?.name || "StudeQ Scholar"),
                  joinedAt: receivedRow.createdAt,
                  status: receivedRow.bonusGranted ? "rewarded" : receivedRow.status || "pending_first_ai",
                  creditsReceived: receivedRow.bonusGranted
                      ? Number(receivedRow.refereeCredits || REFERRAL_BONUS_CREDITS)
                      : 0,
                  rewardedAt: receivedRow.rewardedAt || null,
              }
            : null

        return {
            referralCode: user.referralCode || null,
            rewardPerReferral: REFERRAL_BONUS_CREDITS,
            rewardExpiryDays: REFERRAL_BONUS_TTL_DAYS,
            unlockCondition: "Unlocked after email/OAuth verification + referee's 1st AI action",
            stats: {
                totalInvited: invitedRows.length,
                rewardedCount: rewardedRows.length,
                pendingCount: invitedRows.length - rewardedRows.length,
                lifetimeCreditsEarned,
                monthlyRewardedCount,
                monthlyCap: MAX_REFERRALS_PER_MONTH,
            },
            history,
            referredBy,
        }
    }

    return {
        consume,
        refund,
        grantBucket,
        grantWelcomeBonus,
        grantPlanCredits,
        grantTopupPack,
        recordPendingReferral,
        markReferralEmailVerified,
        unlockReferralOnFirstAiAction,
        grantReferralBonus,
        getCreditLedger,
        getReferralDashboard,
        getCreditBalance: (user, opts = {}) => getCreditBalance(user, { cache, db, ...opts }),
    }
}

const defaultCreditService = createCreditService()
export default defaultCreditService
