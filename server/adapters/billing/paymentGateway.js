import crypto from "crypto"
import Razorpay from "razorpay"
import { PLAN_CATALOG, COUPONS, SUPPORTED_COUNTRY } from "../../constants/plans.constant.js"
import { ApiError } from "../../utils/Async.js"

/**
 * Computes server-authoritative INR checkout totals & rejects unsupported countries
 * cleanly so international payment providers (e.g. Stripe) can plug into the same adapter later.
 */
export const computeIndiaCheckout = ({
    planId,
    billingCycle = "monthly",
    couponCode = "",
    country = SUPPORTED_COUNTRY,
}) => {
    const normalizedCountry = String(country || SUPPORTED_COUNTRY).trim().toUpperCase()
    if (normalizedCountry !== SUPPORTED_COUNTRY) {
        throw new ApiError(
            422,
            "International payments are launching soon in your country — India (INR via Razorpay) is currently active."
        )
    }

    const plan = PLAN_CATALOG[planId]
    if (!plan || plan.id === "free") {
        throw new ApiError(400, "Select a paid plan (pro or premium) to checkout")
    }

    const subtotalInr = billingCycle === "yearly" ? plan.yearlyInr : plan.monthlyInr
    const couponKey = String(couponCode || "").trim().toUpperCase()
    const matchedCoupon = couponKey && COUPONS[couponKey]?.active ? COUPONS[couponKey] : null
    const discountInr = matchedCoupon
        ? Math.round((subtotalInr * matchedCoupon.discountPercent) / 100)
        : 0
    const totalInr = Math.max(1, subtotalInr - discountInr)

    return {
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        currency: "INR",
        subtotalInr,
        discountInr,
        totalInr,
        amountPaise: Math.round(totalInr * 100),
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

    const createOrder = async ({ amountPaise, receipt, notes = {} }) => {
        const client = getClient()
        return client.orders.create({
            amount: amountPaise,
            currency: "INR",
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
