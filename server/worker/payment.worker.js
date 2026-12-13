import { Worker } from "bullmq"
import redisClient from "../lib/redisClient.js"
import defaultPaymentService from "../services/paymentService.js"
import logger from "../logger/index.js"

/**
 * BullMQ worker for Razorpay and PayPal payment webhooks.
 * Delegates all fulfillment, failure, refund, and dispute transitions to PaymentService
 * so idempotency, amount checks, and auto-revocation stay in one authoritative engine.
 */
export const createPaymentWorker = ({
    WorkerClass = Worker,
    connection = redisClient,
    paymentSvc = defaultPaymentService,
} = {}) => {
    const worker = new WorkerClass(
        "payment-events",
        async (job) => {
            const { provider = "razorpay", eventId, eventType, event } = job.data || {}
            const resolvedType = eventType || event?.event || event?.event_type || "unknown"
            const payload = provider === "razorpay" ? event?.payload || event : event

            const result = await paymentSvc.processWebhookEvent({
                provider,
                eventId: eventId || job.id,
                eventType: resolvedType,
                payload,
            })

            logger.info("Payment webhook processed", {
                provider,
                eventId,
                eventType: resolvedType,
                status: result?.status,
            })

            return result
        },
        {
            connection,
            concurrency: 5,
        }
    )

    worker.on("failed", (job, err) => {
        logger.error("Payment webhook job failed all retries", {
            jobId: job?.id,
            error: err?.message,
        })
    })

    return worker
}

export const paymentWorker =
    process.env.NODE_ENV === "test" ? null : createPaymentWorker()
