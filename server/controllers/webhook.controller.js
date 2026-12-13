import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultPaymentGateway from "../adapters/billing/paymentGateway.js"
import defaultPayPalGateway from "../adapters/billing/paypalGateway.js"
import defaultPaymentService from "../services/paymentService.js"
import { paymentQueue as defaultPaymentQueue } from "../queue/payment.queue.js"
import logger from "../logger/index.js"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"

/**
 * Verifies Razorpay & PayPal raw-body signatures, deduplicates via Redis NX lock,
 * and enqueues verified events into BullMQ (with direct fallback if Redis queue is unavailable).
 */
export const createWebhookController = ({
    gateway = defaultPaymentGateway,
    paypal = defaultPayPalGateway,
    paymentSvc = defaultPaymentService,
    cache = defaultRedisAdapter,
    queue = defaultPaymentQueue,
} = {}) => {
    const dispatchEvent = async ({ provider, eventId, eventType, event }) => {
        try {
            await queue.add(`${provider}-webhook`, {
                provider,
                eventId,
                eventType,
                event,
            })
            return { status: "queued", eventId }
        } catch (err) {
            logger.warn("Payment queue unavailable — executing webhook synchronously", {
                provider,
                eventId,
                error: err?.message,
            })
            const res = await paymentSvc.processWebhookEvent({
                provider,
                eventId,
                eventType,
                payload: provider === "razorpay" ? event.payload : event,
            })
            return { status: res.status || "processed_sync", eventId }
        }
    }

    const razorpayWebhookHandler = asyncHandler(async (req, res) => {
        const signature = req.headers["x-razorpay-signature"]
        const rawBody = req.body

        if (!signature) {
            throw new ApiError(400, "Missing signature header")
        }
        if (!Buffer.isBuffer(rawBody) && typeof rawBody !== "string") {
            throw new ApiError(400, "Raw webhook payload required")
        }

        const isValid = gateway.verifyWebhookSignature({ rawBody, signature })
        if (!isValid) {
            logger.warn("Invalid razorpay webhook signature", { ip: req.ip })
            throw new ApiError(400, "Invalid webhook signature")
        }

        let event
        try {
            event = JSON.parse(rawBody.toString())
        } catch {
            throw new ApiError(400, "Malformed webhook JSON payload")
        }

        const paymentId =
            event.payload?.payment?.entity?.id ||
            event.payload?.refund?.entity?.id ||
            event.payload?.dispute?.entity?.id ||
            "na"
        const eventId =
            req.headers["x-razorpay-event-id"] ||
            `${event.event || "unknown"}:${paymentId}:${event.created_at || 0}`

        const dedupeKey = `webhook:razorpay:${eventId}`
        const acquired = await cache.acquireLockNX(dedupeKey, 86400)
        if (!acquired) {
            return res
                .status(200)
                .json(
                    new ApiResponse(
                        200,
                        { status: "duplicate_ignored", eventId },
                        "Duplicate webhook ignored"
                    )
                )
        }

        const result = await dispatchEvent({
            provider: "razorpay",
            eventId,
            eventType: event.event || "unknown",
            event,
        })

        return res.status(200).json(new ApiResponse(200, result, "Webhook accepted"))
    })

    const paypalWebhookHandler = asyncHandler(async (req, res) => {
        const rawBody = req.body
        if (!Buffer.isBuffer(rawBody) && typeof rawBody !== "string") {
            throw new ApiError(400, "Raw webhook payload required")
        }

        const isValid = await paypal.verifyWebhookSignature({
            headers: req.headers,
            rawBody,
        })
        if (!isValid) {
            logger.warn("Invalid PayPal webhook signature", { ip: req.ip })
            throw new ApiError(400, "Invalid PayPal webhook signature")
        }

        let event
        try {
            event = JSON.parse(rawBody.toString())
        } catch {
            throw new ApiError(400, "Malformed webhook JSON payload")
        }

        const eventId = event.id || req.headers["paypal-transmission-id"] || `pp_${Date.now()}`
        const dedupeKey = `webhook:paypal:${eventId}`
        const acquired = await cache.acquireLockNX(dedupeKey, 86400)
        if (!acquired) {
            return res
                .status(200)
                .json(
                    new ApiResponse(
                        200,
                        { status: "duplicate_ignored", eventId },
                        "Duplicate PayPal webhook ignored"
                    )
                )
        }

        const result = await dispatchEvent({
            provider: "paypal",
            eventId,
            eventType: event.event_type || "unknown",
            event,
        })

        return res.status(200).json(new ApiResponse(200, result, "PayPal webhook accepted"))
    })

    return { razorpayWebhookHandler, paypalWebhookHandler }
}

const defaultCtrl = createWebhookController()
export const { razorpayWebhookHandler, paypalWebhookHandler } = defaultCtrl
export default razorpayWebhookHandler
