import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import { PLAN_CATALOG, COUPONS, SUPPORTED_COUNTRY } from "../constants/plans.constant.js"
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
                    plans: Object.values(PLAN_CATALOG),
                    coupons: Object.values(COUPONS).filter((c) => c.active),
                },
                "India billing plans fetched"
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
                planId: pricing.planId,
                billingCycle: pricing.billingCycle,
            },
        })

        await b5Repo.upsertOrderPending({
            userId: req.user.id,
            planId: pricing.planId,
            billingCycle: pricing.billingCycle,
            razorpayOrderId: order.id,
        })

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

        const updated = await b5Repo.activateUserPlan({
            userId: req.user.id,
            planId: data.planId,
            billingCycle: data.billingCycle,
            razorpayOrderId: data.razorpay_order_id,
        })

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
                },
                "Credit balance fetched"
            )
        )
    })

    const claimReferral = asyncHandler(async (req, res) => {
        const { data, error } = claimReferralSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const referrer = await userRepo.findByReferralCode(data.referralCode.trim().toUpperCase())
        if (!referrer?.id) {
            throw new ApiError(404, "Referral code not found")
        }
        if (referrer.id === req.user.id) {
            throw new ApiError(400, "Cannot apply your own referral code")
        }

        const outcome = await creditSvc.grantReferralBonus({
            referrerId: referrer.id,
            refereeId: req.user.id,
        })
        if (!outcome.granted && outcome.reason === "already_granted") {
            throw new ApiError(409, "Referral bonus already claimed on this account")
        }
        if (!outcome.granted) {
            throw new ApiError(400, `Unable to claim referral (${outcome.reason})`)
        }

        return res
            .status(200)
            .json(new ApiResponse(200, outcome, "+5 bonus credits unlocked for both scholars"))
    })

    return {
        getPlans,
        previewCheckout,
        createOrder,
        verifyOrder,
        getCreditsStatus,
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
    claimReferral,
} = defaultBillingCtrl
