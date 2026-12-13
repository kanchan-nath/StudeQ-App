import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import {
    PLAN_CATALOG,
    TOPUP_PACKS,
    COUPONS,
    SUPPORTED_COUNTRY,
    FEATURE_CREDIT_CHART,
} from "../constants/plans.constant.js"
import { REFERRAL_BONUS_CREDITS } from "../constants/credits.constant.js"
import defaultPaymentGateway, { computeIndiaCheckout } from "../adapters/billing/paymentGateway.js"
import defaultCreditService from "../services/creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { batch5Repository } from "../repositories/batch5.repository.js"
import { userRepository } from "../repositories/batch1.repository.js"
import {
    checkoutPreviewSchema,
    verifyBillingSchema,
    claimReferralSchema,
} from "../validators/batch5.validator.js"

export const createBillingController = ({
    gateway = defaultPaymentGateway,
    b5Repo = batch5Repository,
    userRepo = userRepository,
    creditSvc = defaultCreditService,
    cache = defaultRedisAdapter,
} = {}) => {
    const getPlans = asyncHandler(async (_req, res) => {
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    supportedCountry: SUPPORTED_COUNTRY,
                    currency: "INR",
                    currencies: ["INR", "USD"],
                    plans: Object.values(PLAN_CATALOG),
                    topupPacks: Object.values(TOPUP_PACKS),
                    featureCreditChart: FEATURE_CREDIT_CHART,
                    coupons: Object.values(COUPONS).filter((c) => c.active),
                },
                "Billing plans, top-up packs, and credit chart fetched"
            )
        )
    })

    const previewCheckout = asyncHandler(async (req, res) => {
        const { data, error } = checkoutPreviewSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const summary = computeIndiaCheckout(data)
        return res.status(200).json(new ApiResponse(200, summary, "Checkout summary computed"))
    })

    const createOrder = asyncHandler(async (req, res) => {
        const { data, error } = checkoutPreviewSchema.safeParse({
            ...req.body,
            country: req.body?.country || req.user?.country || SUPPORTED_COUNTRY,
        })
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const pricing = computeIndiaCheckout(data)
        const receipt = `rcpt_${req.user.id}_${Date.now()}`
        const order = await gateway.createOrder({
            amountPaise: pricing.amountPaise,
            receipt,
            notes: {
                userId: String(req.user.id),
                itemType: pricing.itemType,
                planId: pricing.planId || "",
                packId: pricing.packId || "",
                billingCycle: pricing.billingCycle,
            },
        })

        if (pricing.itemType === "subscription" && pricing.planId) {
            await b5Repo.upsertOrderPending({
                userId: req.user.id,
                planId: pricing.planId,
                billingCycle: pricing.billingCycle,
                razorpayOrderId: order.id,
            })
        }

        return res.status(201).json(
            new ApiResponse(
                201,
                {
                    orderId: order.id,
                    keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_key",
                    ...pricing,
                },
                "Razorpay INR order created"
            )
        )
    })

    const verifyOrder = asyncHandler(async (req, res) => {
        const { data, error } = verifyBillingSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const valid = gateway.verifyCheckoutSignature({
            orderId: data.razorpay_order_id,
            paymentId: data.razorpay_payment_id,
            signature: data.razorpay_signature,
        })
        if (!valid) {
            throw new ApiError(400, "Invalid Razorpay payment signature")
        }

        if (data.packId) {
            const grantResult = await creditSvc.grantTopupPack({
                userId: req.user.id,
                packId: data.packId,
                sourceRef: data.razorpay_payment_id,
            })
            await Promise.all([
                cache.del(`user-cache:${req.user.id}`),
                cache.delByPrefix(`dash:${req.user.id}:`),
            ])
            const credits = await creditSvc.getCreditBalance(req.user)
            return res
                .status(200)
                .json(new ApiResponse(200, { packId: data.packId, grantResult, credits }, "Credit top-up pack activated"))
        }

        const resolvedPlanId = data.planId || "pro"
        const updated = await b5Repo.activateUserPlan({
            userId: req.user.id,
            planId: resolvedPlanId,
            billingCycle: data.billingCycle,
            razorpayOrderId: data.razorpay_order_id,
        })

        if (creditSvc.grantPlanCredits) {
            await creditSvc.grantPlanCredits({
                userId: req.user.id,
                planId: resolvedPlanId,
                billingCycle: data.billingCycle,
                sourceRef: data.razorpay_payment_id,
            })
        }

        await Promise.all([
            cache.del(`user-cache:${req.user.id}`),
            cache.delByPrefix(`dash:${req.user.id}:`),
        ])

        const credits = await creditSvc.getCreditBalance(updated.user)
        return res
            .status(200)
            .json(new ApiResponse(200, { ...updated, credits }, "Subscription activated"))
    })

    const getCreditsStatus = asyncHandler(async (req, res) => {
        const balance = await creditSvc.getCreditBalance(req.user)
        const subscription = await b5Repo.findSubscriptionByUserId(req.user.id).catch(() => null)
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    ...balance,
                    referralCode: req.user.referralCode || null,
                    subscription,
                    featureCreditChart: FEATURE_CREDIT_CHART,
                },
                "Credit balance fetched"
            )
        )
    })

    const getCreditLedger = asyncHandler(async (req, res) => {
        const bucket = req.query.bucket ? String(req.query.bucket) : "all"
        const limit = Number(req.query.limit || 30)
        const offset = Number(req.query.offset || 0)
        const ledger = await creditSvc.getCreditLedger({
            user: req.user,
            bucket,
            limit,
            offset,
        })
        return res.status(200).json(new ApiResponse(200, ledger, "Credit ledger fetched"))
    })

    const validateReferralCode = asyncHandler(async (req, res) => {
        const code = String(req.params.code || "").trim().toUpperCase()
        if (!code || code.length < 4) {
            return res.status(200).json(new ApiResponse(200, { valid: false }, "Invalid referral code"))
        }
        const referrer = await userRepo.findByReferralCode(code)
        if (!referrer?.id) {
            return res.status(200).json(new ApiResponse(200, { valid: false }, "Referral code not found"))
        }
        const firstName = String(referrer.name || "A StudeQ Scholar").trim().split(/\s+/)[0]
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    valid: true,
                    code,
                    referrerFirstName: firstName,
                    rewardCredits: REFERRAL_BONUS_CREDITS,
                },
                "Referral code verified"
            )
        )
    })

    const getReferralDashboard = asyncHandler(async (req, res) => {
        const dashboard = await creditSvc.getReferralDashboard({ user: req.user })
        return res.status(200).json(new ApiResponse(200, dashboard, "Referral dashboard fetched"))
    })

    const claimReferral = asyncHandler(async (req, res) => {
        const { data, error } = claimReferralSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const code = data.referralCode.trim().toUpperCase()
        const referrer = await userRepo.findByReferralCode(code)
        if (!referrer?.id) {
            throw new ApiError(404, "Referral code not found")
        }
        if (referrer.id === req.user.id) {
            throw new ApiError(400, "Cannot apply your own referral code")
        }

        const outcome = await creditSvc.grantReferralBonus({
            referrerId: referrer.id,
            refereeId: req.user.id,
            referralCodeUsed: code,
        })
        if (!outcome.granted && outcome.reason === "already_granted") {
            throw new ApiError(409, "Referral bonus already claimed on this account")
        }
        if (!outcome.granted) {
            throw new ApiError(400, `Unable to claim referral (${outcome.reason})`)
        }

        return res
            .status(200)
            .json(
                new ApiResponse(
                    200,
                    outcome,
                    `+${outcome.bonusAmount} bonus credits unlocked for both scholars`
                )
            )
    })

    return {
        getPlans,
        previewCheckout,
        createOrder,
        verifyOrder,
        getCreditsStatus,
        getCreditLedger,
        validateReferralCode,
        getReferralDashboard,
        claimReferral,
    }
}

const defaultBillingCtrl = createBillingController()
export const {
    getPlans,
    previewCheckout,
    createOrder,
    verifyOrder,
    getCreditsStatus,
    getCreditLedger,
    validateReferralCode,
    getReferralDashboard,
    claimReferral,
} = defaultBillingCtrl
