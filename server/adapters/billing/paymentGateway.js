import crypto from "crypto"
import Razorpay from "razorpay"
import { PLAN_CATALOG, TOPUP_PACKS, COUPONS, SUPPORTED_COUNTRY } from "../../constants/plans.constant.js"
import { ApiError } from "../../utils/Async.js"

export const GST_RATE_PERCENT = Number(process.env.GST_RATE_PERCENT || 18)

const timingSafeHexEqual = (expectedHex, actualHex) => {
    if (!expectedHex || !actualHex) return false
    const a = Buffer.from(String(expectedHex), "utf8")
    const b = Buffer.from(String(actualHex), "utf8")
    return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/**
 * Computes server-authoritative checkout totals for subscriptions and one-time credit top-up packs.
 * INR prices are tax-exclusive (+18% GST added on top after coupon discount).
 * USD prices carry 0% Indian GST and route to PayPal when enabled.
 */
export const computeIndiaCheckout = ({
    planId,
    packId = null,
    billingCycle = "monthly",
    couponCode = "",
    country = SUPPORTED_COUNTRY,
    currency = "INR",
}) => {
    const normalizedCurrency = String(currency || "INR").trim().toUpperCase() === "USD" ? "USD" : "INR"
    const normalizedCountry = String(country || SUPPORTED_COUNTRY).trim().toUpperCase()
    const provider = normalizedCurrency === "USD" ? "paypal" : "razorpay"
    const activeGstRate = normalizedCurrency === "INR" ? Number(process.env.GST_RATE_PERCENT || GST_RATE_PERCENT) : 0

    const couponKey = String(couponCode || "").trim().toUpperCase()
    const matchedCoupon = couponKey && COUPONS[couponKey]?.active ? COUPONS[couponKey] : null

    const finalizeTotals = ({ subtotalInr, subtotalUsd, meta }) => {
        const discountInr = matchedCoupon
            ? Number(((subtotalInr * matchedCoupon.discountPercent) / 100).toFixed(2))
            : 0
        const taxableInr = Math.max(1, Number((subtotalInr - discountInr).toFixed(2)))
        const gstInr =
            normalizedCurrency === "INR"
                ? Number(((taxableInr * activeGstRate) / 100).toFixed(2))
                : 0
        const totalInr = Number((taxableInr + gstInr).toFixed(2))

        const discountUsd = matchedCoupon
            ? Number(((subtotalUsd * matchedCoupon.discountPercent) / 100).toFixed(2))
            : 0
        const totalUsd = Math.max(0.5, Number((subtotalUsd - discountUsd).toFixed(2)))

        const subtotalPaise = Math.round(subtotalInr * 100)
        const discountPaise = Math.round(discountInr * 100)
        const gstPaise = Math.round(gstInr * 100)
        const amountPaise = Math.round(totalInr * 100)

        const subtotalCents = Math.round(subtotalUsd * 100)
        const discountCents = Math.round(discountUsd * 100)
        const amountCents = Math.round(totalUsd * 100)

        return {
            ...meta,
            country: normalizedCountry,
            currency: normalizedCurrency,
            provider,
            gstRatePercent: activeGstRate,
            subtotalInr,
            discountInr,
            taxableInr,
            gstInr,
            totalInr,
            subtotalUsd,
            discountUsd,
            gstUsd: 0,
            totalUsd,
            subtotalPaise,
            discountPaise,
            gstPaise,
            amountPaise,
            subtotalCents,
            discountCents,
            amountCents,
            subtotalMinor: normalizedCurrency === "USD" ? subtotalCents : subtotalPaise,
            discountMinor: normalizedCurrency === "USD" ? discountCents : discountPaise,
            taxRatePercent: activeGstRate,
            taxMinor: normalizedCurrency === "USD" ? 0 : gstPaise,
            totalMinor: normalizedCurrency === "USD" ? amountCents : amountPaise,
            couponApplied: matchedCoupon ? matchedCoupon.code : null,
        }
    }

    if (packId) {
        const pack = TOPUP_PACKS[packId]
        if (!pack) {
            throw new ApiError(400, "Select a valid credit top-up pack (cram_300 or booster_1000)")
        }
        return finalizeTotals({
            subtotalInr: pack.priceInr,
            subtotalUsd: pack.priceUsd,
            meta: {
                itemType: "topup",
                packId: pack.id,
                planId: null,
                planName: pack.name,
                creditsGranted: pack.credits,
                expiryMonths: pack.expiryMonths,
                billingCycle: "one_time",
            },
        })
    }

    const plan = PLAN_CATALOG[planId]
    if (!plan || plan.id === "free") {
        throw new ApiError(400, "Select a paid plan (pro or premium) to checkout")
    }

    const subtotalInr = billingCycle === "yearly" ? plan.yearlyInr : plan.monthlyInr
    const subtotalUsd = billingCycle === "yearly" ? plan.yearlyUsd : plan.monthlyUsd

    return finalizeTotals({
        subtotalInr,
        subtotalUsd,
        meta: {
            itemType: "subscription",
            planId: plan.id,
            packId: null,
            planName: plan.name,
            creditsGranted: plan.monthlyCredits,
            billingCycle,
        },
    })
}

export const computeCheckoutTotals = computeIndiaCheckout

export const createPaymentGatewayAdapter = ({ RazorpayClass = Razorpay } = {}) => {
    let instance = null

    const getKeyMode = () => {
        const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim()
        if (keyId.startsWith("rzp_test_")) return "test"
        if (keyId.startsWith("rzp_live_")) return "live"
        return "unconfigured"
    }

    const getClient = () => {
        const keyId = process.env.RAZORPAY_KEY_ID
        const keySecret = process.env.RAZORPAY_KEY_SECRET
        if (!keyId || !keySecret || keyId.includes("replace_with")) {
            throw new ApiError(
                503,
                "Razorpay credentials are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env."
            )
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

    const fetchOrder = async (orderId) => {
        if (!orderId) throw new ApiError(400, "Razorpay orderId is required")
        const client = getClient()
        return client.orders.fetch(orderId)
    }

    const fetchPayment = async (paymentId) => {
        if (!paymentId) throw new ApiError(400, "Razorpay paymentId is required")
        const client = getClient()
        return client.payments.fetch(paymentId)
    }

    const fetchOrderPayments = async (orderId) => {
        if (!orderId) throw new ApiError(400, "Razorpay orderId is required")
        const client = getClient()
        return client.orders.fetchPayments(orderId)
    }

    const verifyCheckoutSignature = ({
        orderId,
        paymentId,
        signature,
        secret = process.env.RAZORPAY_KEY_SECRET,
    }) => {
        if (!secret || !orderId || !paymentId || !signature) return false
        const expected = crypto
            .createHmac("sha256", secret)
            .update(`${orderId}|${paymentId}`)
            .digest("hex")
        return timingSafeHexEqual(expected, signature)
    }

    const verifyWebhookSignature = ({
        rawBody,
        signature,
        secret = process.env.RAZORPAY_WEBHOOK_SECRET,
    }) => {
        if (!secret || !rawBody || !signature) return false
        const expected = crypto
            .createHmac("sha256", secret)
            .update(rawBody)
            .digest("hex")
        return timingSafeHexEqual(expected, signature)
    }

    return {
        getKeyMode,
        getClient,
        createOrder,
        fetchOrder,
        fetchPayment,
        fetchOrderPayments,
        verifyCheckoutSignature,
        verifyWebhookSignature,
    }
}

const defaultPaymentGateway = createPaymentGatewayAdapter()
export default defaultPaymentGateway
