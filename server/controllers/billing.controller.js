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
import defaultPaymentGateway, {
    computeIndiaCheckout,
    GST_RATE_PERCENT,
} from "../adapters/billing/paymentGateway.js"
import defaultPayPalGateway from "../adapters/billing/paypalGateway.js"
import defaultPaymentService, { createPaymentService } from "../services/paymentService.js"
import defaultCreditService from "../services/creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultPostHogAdapter from "../adapters/analytics/posthogAdapter.js"
import { batch5Repository } from "../repositories/batch5.repository.js"
import { userRepository } from "../repositories/batch1.repository.js"
import {
    checkoutPreviewSchema,
    verifyBillingSchema,
    capturePayPalSchema,
    claimReferralSchema,
} from "../validators/batch5.validator.js"

export const createBillingController = ({
    gateway = defaultPaymentGateway,
    paypal = defaultPayPalGateway,
    b5Repo = batch5Repository,
    userRepo = userRepository,
    creditSvc = defaultCreditService,
    cache = defaultRedisAdapter,
    paymentSvc = null,
    analytics = defaultPostHogAdapter,
} = {}) => {
    const resolvedPaymentSvc =
        paymentSvc ||
        (gateway === defaultPaymentGateway &&
        paypal === defaultPayPalGateway &&
        b5Repo === batch5Repository &&
        creditSvc === defaultCreditService &&
        cache === defaultRedisAdapter
            ? defaultPaymentService
            : createPaymentService({
                  razorpay: gateway,
                  paypal,
                  creditSvc,
                  b5Repo,
                  cache,
              }))

    const getPlans = asyncHandler(async (_req, res) => {
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    supportedCountry: SUPPORTED_COUNTRY,
                    currency: "INR",
                    currencies: ["INR", "USD"],
                    gstRatePercent: Number(process.env.GST_RATE_PERCENT || GST_RATE_PERCENT),
                    taxMode: "exclusive",
                    razorpayMode: gateway.getKeyMode ? gateway.getKeyMode() : "test",
                    paypalEnabled: paypal.isEnabled ? paypal.isEnabled() : false,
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
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    ...summary,
                    paypalEnabled: paypal.isEnabled ? paypal.isEnabled() : false,
                },
                "Checkout summary computed"
            )
        )
    })

    const createOrder = asyncHandler(async (req, res) => {
        const { data, error } = checkoutPreviewSchema.safeParse({
            ...req.body,
            country: req.body?.country || req.user?.country || SUPPORTED_COUNTRY,
        })
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const headerIdemKey = req.headers["idempotency-key"] || req.headers["x-idempotency-key"]
        const idempotencyKey = String(headerIdemKey || data.idempotencyKey || "").trim()

        const orderPayload = await resolvedPaymentSvc.createCheckoutOrder({
            user: req.user,
            input: data,
            idempotencyKey,
        })

        analytics.captureEvent({
            distinctId: req.user.id,
            event: "checkout_order_created",
            properties: {
                provider: orderPayload.provider || "razorpay",
                item_type: data.itemType || "plan",
                plan_id: data.planId || data.packId || null,
                currency: orderPayload.currency || "INR",
            },
        })

        return res.status(201).json(
            new ApiResponse(
                201,
                orderPayload,
                orderPayload.provider === "paypal"
                    ? "PayPal USD order created"
                    : "Razorpay INR order created"
            )
        )
    })

    const verifyOrder = asyncHandler(async (req, res) => {
        const { data, error } = verifyBillingSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const result = await resolvedPaymentSvc.verifyRazorpayPayment({
            user: req.user,
            ...data,
        })

        if (!result.alreadyFulfilled) {
            analytics.captureEvent({
                distinctId: req.user.id,
                event: "payment_succeeded",
                properties: {
                    provider: "razorpay",
                    item_type: result.order?.itemType || "plan",
                    currency: result.order?.currency || "INR",
                },
            })
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                result,
                result.alreadyFulfilled
                    ? "Payment already verified and fulfilled"
                    : result.order?.itemType === "topup"
                    ? "Credit top-up pack activated"
                    : "Subscription activated"
            )
        )
    })

    const capturePayPalOrder = asyncHandler(async (req, res) => {
        const { data, error } = capturePayPalSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const result = await resolvedPaymentSvc.capturePayPalPayment({
            user: req.user,
            paypalOrderId: data.paypalOrderId,
        })

        if (!result.alreadyFulfilled) {
            analytics.captureEvent({
                distinctId: req.user.id,
                event: "payment_succeeded",
                properties: {
                    provider: "paypal",
                    item_type: result.order?.itemType || "plan",
                    currency: "USD",
                },
            })
        }

        return res.status(200).json(new ApiResponse(200, result, "PayPal payment captured"))
    })

    const getOrderStatus = asyncHandler(async (req, res) => {
        const providerOrderId = String(req.params.orderId || "").trim()
        if (!providerOrderId) {
            throw new ApiError(400, "orderId is required")
        }
        const result = await resolvedPaymentSvc.reconcileOrderStatus({
            user: req.user,
            providerOrderId,
        })
        return res.status(200).json(new ApiResponse(200, result, "Order status checked"))
    })

    const getPaymentHistory = asyncHandler(async (req, res) => {
        const limit = Number(req.query.limit || 25)
        const payments = await resolvedPaymentSvc.listUserPayments({
            userId: req.user.id,
            limit,
        })
        return res.status(200).json(new ApiResponse(200, { payments }, "Payment history fetched"))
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
        capturePayPalOrder,
        getOrderStatus,
        getPaymentHistory,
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
    capturePayPalOrder,
    getOrderStatus,
    getPaymentHistory,
    getCreditsStatus,
    getCreditLedger,
    validateReferralCode,
    getReferralDashboard,
    claimReferral,
} = defaultBillingCtrl
