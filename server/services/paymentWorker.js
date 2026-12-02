import { Worker } from "bullmq"
import { Redis } from "ioredis"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { batch5Repository } from "../repositories/batch5.repository.js"
import logger from "../logger/index.js"

let workerConnection = null
let paymentWorker = null

export const processPaymentWebhookJob = async (
    job,
    { repo = batch5Repository, cache = defaultRedisAdapter } = {}
) => {
    const { event } = job.data || {}
    const type = event?.event || ""
    const entity = event?.payload?.payment?.entity || event?.payload?.subscription?.entity || {}
    const notes = entity?.notes || {}
    const orderId = entity?.order_id || null

    let userId = notes.userId ? Number(notes.userId) : null
    let planId = notes.planId || "pro"
    let billingCycle = notes.billingCycle || "monthly"

    if (!userId && orderId) {
        const sub = await repo.findSubscriptionByOrderId(orderId)
        if (sub) {
            userId = sub.userId
            planId = sub.planId
            billingCycle = sub.billingCycle
        }
    }

    if (!userId) {
        logger.warn(`Webhook event ${type} ignored — unable to resolve userId`)
        return { handled: false, reason: "unresolved_user" }
    }

    if (type === "payment.captured" || type === "subscription.charged" || type === "order.paid") {
        await repo.activateUserPlan({
            userId,
            planId,
            billingCycle,
            razorpayOrderId: orderId,
            razorpaySubscriptionId: entity?.subscription_id || null,
        })
        await Promise.all([
            cache.del(`user-cache:${userId}`),
            cache.delByPrefix(`dash:${userId}:`),
        ])
        return { handled: true, action: "activated", userId, planId }
    }

    if (type === "payment.failed" || type === "subscription.halted") {
        await repo.markSubscriptionPastDue(userId).catch(() => null)
        await cache.del(`user-cache:${userId}`)
        return { handled: true, action: "past_due", userId }
    }

    return { handled: false, reason: `unhandled_event:${type}` }
}

export const startPaymentWorker = ({ WorkerClass = Worker, RedisClass = Redis } = {}) => {
    if (paymentWorker) return paymentWorker
    const redisUrl = process.env.REDIS_URL
    if (!redisUrl) {
        logger.warn("REDIS_URL not set — payment webhook worker disabled")
        return null
    }

    workerConnection = new RedisClass(redisUrl, {
        maxRetriesPerRequest: null,
        tls: redisUrl.startsWith("rediss://") ? {} : undefined,
        retryStrategy: (times) => Math.min(times * 2000, 30000),
    })
    workerConnection?.on?.("error", (err) => {
        logger.error("Payment Worker Redis error:", err.message)
    })

    paymentWorker = new WorkerClass(
        "payment-events",
        (job) => processPaymentWebhookJob(job),
        { connection: workerConnection }
    )

    paymentWorker.on("completed", (job, result) => {
        logger.info(`>>> PAYMENT WORKER COMPLETED: ${job.id}`, result)
    })
    paymentWorker.on("failed", (job, err) => {
        logger.error(`>>> PAYMENT WORKER FAILED: ${job?.id} ${err.message}`)
    })
    paymentWorker.on("error", (err) => {
        logger.error("Payment Worker runtime error:", err.message)
    })

    return paymentWorker
}

export const stopPaymentWorker = async () => {
    if (paymentWorker) {
        await paymentWorker.close()
        paymentWorker = null
    }
    if (workerConnection) {
        workerConnection.disconnect()
        workerConnection = null
    }
}
