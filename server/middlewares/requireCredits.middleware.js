import { asyncHandler } from "../utils/asyncHandler.js"
import defaultCreditService from "../services/creditService.js"
import { REFERRAL_BONUS_CREDITS } from "../constants/credits.constant.js"

/**
 * Strict credit guard enforcing HTTP 402 across all AI routes,
 * returning live bucket breakdown + next 00:00 UTC reset timestamp.
 */
export const requireCredits = (cost = 1, reason = "ai_action", creditSvc = defaultCreditService) =>
    asyncHandler(async (req, res, next) => {
        if (!req.user?.id) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized request",
            })
        }

        const receipt = await creditSvc.consume({
            user: req.user,
            cost,
            reason,
        })

        if (!receipt.ok) {
            return res.status(402).json({
                success: false,
                code: "QUOTA_EXCEEDED",
                message: `Not enough AI credits (${receipt.totalAvailable} remaining, ${cost} required). Daily credits reset at 00:00 UTC, or refer a friend for +${REFERRAL_BONUS_CREDITS} credits each.`,
                data: {
                    requiredCost: cost,
                    dailyLimit: receipt.dailyLimit,
                    dailyRemaining: receipt.dailyRemaining,
                    bonusRemaining: receipt.bonusRemaining,
                    totalAvailable: receipt.totalAvailable,
                    dailyResetsAt: receipt.dailyResetsAt,
                    upgradeUrl: "/settings/billing",
                },
            })
        }

        req.creditReceipt = receipt
        res.setHeader("X-Credits-Remaining", String(receipt.totalAvailable))
        next()
    })
