import prisma from "../lib/prisma.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { getPlanDailyLimit, REFERRAL_BONUS_CREDITS } from "../constants/credits.constant.js"
import logger from "../logger/index.js"

export const getUtcDayKey = (now = new Date()) => {
    const d = now instanceof Date ? now : new Date(now)
    return d.toISOString().slice(0, 10)
}

export const getCreditBalance = async (
    user,
    { cache = defaultRedisAdapter, now = new Date() } = {}
) => {
    const dayKey = getUtcDayKey(now)
    const dailyKey = `credits:daily:${user.id}:${dayKey}`
    const dailyLimit = getPlanDailyLimit(user.planId)
    const usedRaw = await cache.get(dailyKey)
    const dailyUsed = Math.max(0, Number(usedRaw || 0))
    const dailyRemaining = Math.max(0, dailyLimit - dailyUsed)
    const bonusCredits = Math.max(0, Number(user.bonusCredits || 0))

    return {
        planId: user.planId || "free",
        dayKey,
        dailyLimit,
        dailyUsed,
        dailyRemaining,
        bonusCredits,
        totalAvailable: dailyRemaining + bonusCredits,
    }
}

export const createCreditService = ({
    cache = defaultRedisAdapter,
    db = prisma,
} = {}) => {
    const consume = async ({ user, cost, reason = "ai_action", referenceId = null, now = new Date() }) => {
        if (!user?.id) throw new Error("creditService.consume: user.id required")
        const cleanCost = Math.max(1, Number(cost || 1))
        const dayKey = getUtcDayKey(now)
        const dailyKey = `credits:daily:${user.id}:${dayKey}`
        const dailyLimit = getPlanDailyLimit(user.planId)
        const bonusAvail = Math.max(0, Number(user.bonusCredits || 0))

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
                    spentDaily: 0,
                    spentBonus: 0,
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
                spentDaily: 0,
                spentBonus: 0,
            }
        }

        if (outcome.spentBonus > 0 && db?.user?.update) {
            await db.user.update({
                where: { id: user.id },
                data: { bonusCredits: { decrement: outcome.spentBonus } },
            })
            await cache.del(`user-cache:${user.id}`)
        }

        if (db?.creditTransaction?.create) {
            try {
                await db.creditTransaction.create({
                    data: {
                        userId: user.id,
                        delta: -cleanCost,
                        bucket: outcome.spentBonus > 0 ? "bonus" : "daily",
                        reason,
                        referenceId,
                    },
                })
            } catch (err) {
                logger.error("Credit tx log failed:", err.message) // non-fatal audit log
            }
        }

        return {
            ok: true,
            dayKey,
            dailyKey,
            dailyLimit,
            dailyRemaining: outcome.remainingDaily,
            bonusRemaining: outcome.remainingBonus,
            totalAvailable: outcome.remainingDaily + outcome.remainingBonus,
            spentDaily: outcome.spentDaily,
            spentBonus: outcome.spentBonus,
        }
    }

    const refund = async ({ userId, receipt, reason = "ai_rollback" }) => {
        if (!receipt?.ok) return false
        if (receipt.spentDaily > 0 && receipt.dailyKey) {
            const currentUsed = Number((await cache.get(receipt.dailyKey)) || 0)
            const reverted = Math.max(0, currentUsed - receipt.spentDaily)
            await cache.set(receipt.dailyKey, reverted, 86400)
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
    }) => {
        if (!referrerId || !refereeId || referrerId === refereeId) {
            return { granted: false, reason: "invalid_pair" }
        }
        if (!db?.referral?.findUnique) {
            return { granted: false, reason: "db_unavailable" }
        }

        const existing = await db.referral.findUnique({ where: { refereeId } })
        if (existing?.bonusGranted) {
            return { granted: false, reason: "already_granted" }
        }

        await db.$transaction(async (tx) => {
            await tx.referral.upsert({
                where: { refereeId },
                create: { referrerId, refereeId, bonusGranted: true },
                update: { bonusGranted: true },
            })
            await tx.user.update({
                where: { id: referrerId },
                data: { bonusCredits: { increment: bonusAmount } },
            })
            await tx.user.update({
                where: { id: refereeId },
                data: { bonusCredits: { increment: bonusAmount }, referredById: referrerId },
            })
            await tx.creditTransaction.createMany({
                data: [
                    { userId: referrerId, delta: bonusAmount, bucket: "bonus", reason: "referral_referrer_bonus" },
                    { userId: refereeId, delta: bonusAmount, bucket: "bonus", reason: "referral_referee_bonus" },
                ],
            })
        })

        await cache.del(`user-cache:${referrerId}`, `user-cache:${refereeId}`)
        return { granted: true, bonusAmount }
    }

    return { consume, refund, grantReferralBonus, getCreditBalance: (user) => getCreditBalance(user, { cache }) }
}

const defaultCreditService = createCreditService()
export default defaultCreditService
