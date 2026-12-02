import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import defaultPaymentGateway from "../adapters/billing/paymentGateway.js"
import { paymentQueue as defaultPaymentQueue } from "../queue/payment.queue.js"
import logger from "../logger/index.js"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"

/**
 * Verifies Razorpay raw-body HMAC signature, deduplicates via Redis NX lock,
 * and enqueues verified events into BullMQ without blocking webhook delivery.
 */
export const createWebhookController = ({
    gateway = defaultPaymentGateway,
    cache = defaultRedisAdapter,
    queue = defaultPaymentQueue,
} = {}) => {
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

        const paymentId = event.payload?.payment?.entity?.id || "na"
        const eventId =
            req.headers["x-razorpay-event-id"] ||
            `${event.event || "unknown"}:${paymentId}:${event.created_at || 0}`

        const dedupeKey = `webhook:razorpay:${eventId}`
        const acquired = await cache.acquireLockNX(dedupeKey, 86400)
        if (!acquired) {
            return res
                .status(200)
                .json(new ApiResponse(200, { status: "duplicate_ignored", eventId }, "Duplicate webhook ignored"))
        }

        await queue.add("razorpay-webhook", { eventId, event })

        return res
            .status(200)
            .json(new ApiResponse(200, { status: "queued", eventId }, "Webhook queued"))
    })

    return { razorpayWebhookHandler }
}

const defaultCtrl = createWebhookController()
export const { razorpayWebhookHandler } = defaultCtrl
export default razorpayWebhookHandler
