import { asyncHandler } from "../utils/asyncHandler.js"
import defaultCreditService from "../services/creditService.js"

/**
 * Strict daily + bonus credit guard enforcing HTTP 402 across all AI routes.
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
                message: `Daily AI credits exhausted (${receipt.totalAvailable} remaining). Upgrade plan or refer peers for +5 bonus credits.`,
                data: {
                    requiredCost: cost,
                    dailyLimit: receipt.dailyLimit,
                    dailyRemaining: receipt.dailyRemaining,
                    bonusRemaining: receipt.bonusRemaining,
                    totalAvailable: receipt.totalAvailable,
                    upgradeUrl: "/settings/billing",
                },
            })
        }

        req.creditReceipt = receipt
        next()
    })
