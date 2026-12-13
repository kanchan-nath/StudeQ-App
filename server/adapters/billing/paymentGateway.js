import crypto from "crypto"
import Razorpay from "razorpay"
import { PLAN_CATALOG, TOPUP_PACKS, COUPONS, SUPPORTED_COUNTRY } from "../../constants/plans.constant.js"
import { ApiError } from "../../utils/Async.js"

/**
 * Computes server-authoritative checkout totals for subscriptions and one-time credit top-up packs.
 * Supports INR (Razorpay live) and USD preview display.
 */
export const computeIndiaCheckout = ({
    planId,
    packId = null,
    billingCycle = "monthly",
    couponCode = "",
    country = SUPPORTED_COUNTRY,
    currency = "INR",
}) => {
    const normalizedCountry = String(country || SUPPORTED_COUNTRY).trim().toUpperCase()
    const normalizedCurrency = String(currency || "INR").trim().toUpperCase()

    if (normalizedCountry !== SUPPORTED_COUNTRY && normalizedCurrency === "INR") {
        throw new ApiError(
            422,
            "International payments are launching soon in your country — India (INR via Razorpay) is currently active."
        )
    }

    // One-time credit top-up pack checkout
    if (packId) {
        const pack = TOPUP_PACKS[packId]
        if (!pack) {
            throw new ApiError(400, "Select a valid credit top-up pack (cram_300 or booster_1000)")
        }
        const subtotalInr = pack.priceInr
        const subtotalUsd = pack.priceUsd
        const couponKey = String(couponCode || "").trim().toUpperCase()
        const matchedCoupon = couponKey && COUPONS[couponKey]?.active ? COUPONS[couponKey] : null
        const discountInr = matchedCoupon ? Math.round((subtotalInr * matchedCoupon.discountPercent) / 100) : 0
        const discountUsd = matchedCoupon ? Number(((subtotalUsd * matchedCoupon.discountPercent) / 100).toFixed(2)) : 0
        const totalInr = Math.max(1, subtotalInr - discountInr)
        const totalUsd = Math.max(0.5, Number((subtotalUsd - discountUsd).toFixed(2)))

        return {
            itemType: "topup",
            packId: pack.id,
            planId: null,
            planName: pack.name,
            creditsGranted: pack.credits,
            expiryMonths: pack.expiryMonths,
            billingCycle: "one_time",
            currency: normalizedCurrency === "USD" ? "USD" : "INR",
            subtotalInr,
            discountInr,
            totalInr,
            subtotalUsd,
            discountUsd,
            totalUsd,
            amountPaise: Math.round(totalInr * 100),
            amountCents: Math.round(totalUsd * 100),
            couponApplied: matchedCoupon ? matchedCoupon.code : null,
        }
    }

    const plan = PLAN_CATALOG[planId]
    if (!plan || plan.id === "free") {
        throw new ApiError(400, "Select a paid plan (pro or premium) to checkout")
    }

    const subtotalInr = billingCycle === "yearly" ? plan.yearlyInr : plan.monthlyInr
    const subtotalUsd = billingCycle === "yearly" ? plan.yearlyUsd : plan.monthlyUsd
    const couponKey = String(couponCode || "").trim().toUpperCase()
    const matchedCoupon = couponKey && COUPONS[couponKey]?.active ? COUPONS[couponKey] : null
    const discountInr = matchedCoupon
        ? Math.round((subtotalInr * matchedCoupon.discountPercent) / 100)
        : 0
    const discountUsd = matchedCoupon
        ? Number(((subtotalUsd * matchedCoupon.discountPercent) / 100).toFixed(2))
        : 0
    const totalInr = Math.max(1, subtotalInr - discountInr)
    const totalUsd = Math.max(1, Number((subtotalUsd - discountUsd).toFixed(2)))

    return {
        itemType: "subscription",
        planId: plan.id,
        packId: null,
        planName: plan.name,
        creditsGranted: plan.monthlyCredits,
        billingCycle,
        currency: normalizedCurrency === "USD" ? "USD" : "INR",
        subtotalInr,
        discountInr,
        totalInr,
        subtotalUsd,
        discountUsd,
        totalUsd,
        amountPaise: Math.round(totalInr * 100),
        amountCents: Math.round(totalUsd * 100),
        couponApplied: matchedCoupon ? matchedCoupon.code : null,
    }
}

export const createPaymentGatewayAdapter = ({ RazorpayClass = Razorpay } = {}) => {
    let instance = null

    const getClient = () => {
        const keyId = process.env.RAZORPAY_KEY_ID
        const keySecret = process.env.RAZORPAY_KEY_SECRET
        if (!keyId || !keySecret) {
            throw new Error("RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing from env")
        }
        if (!instance) {
            instance = new RazorpayClass({ key_id: keyId, key_secret: keySecret })
        }
        return instance
    }

    const createOrder = async ({ amountPaise, currency = "INR", receipt, notes = {} }) => {
        const client = getClient()
        return client.orders.create({
            amount: amountPaise,
            currency,
            receipt,
            notes,
        })
    }

    const verifyCheckoutSignature = ({ orderId, paymentId, signature, secret = process.env.RAZORPAY_KEY_SECRET }) => {
        if (!secret || !orderId || !paymentId || !signature) return false
        const expected = crypto
            .createHmac("sha256", secret)
            .update(`${orderId}|${paymentId}`)
            .digest("hex")
        const a = Buffer.from(expected, "utf8")
        const b = Buffer.from(String(signature), "utf8")
        return a.length === b.length && crypto.timingSafeEqual(a, b)
    }

    const verifyWebhookSignature = ({ rawBody, signature, secret = process.env.RAZORPAY_WEBHOOK_SECRET }) => {
        if (!secret || !rawBody || !signature) return false
        const expected = crypto
            .createHmac("sha256", secret)
            .update(rawBody)
            .digest("hex")
        const a = Buffer.from(expected, "utf8")
        const b = Buffer.from(String(signature), "utf8")
        return a.length === b.length && crypto.timingSafeEqual(a, b)
    }

    return {
        getClient,
        createOrder,
        verifyCheckoutSignature,
        verifyWebhookSignature,
    }
}

const defaultPaymentGateway = createPaymentGatewayAdapter()
export default defaultPaymentGateway
