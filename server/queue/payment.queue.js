import { Queue } from "bullmq"
import redisClient from "../lib/redisClient.js"

let queueInstance = null

export const getPaymentQueue = () => {
    if (queueInstance) return queueInstance

    queueInstance = new Queue("payment-events", {
        connection: redisClient,
        defaultJobOptions: {
            attempts: 5,
            backoff: { type: "exponential", delay: 2000 },
            removeOnComplete: true,
            removeOnFail: false,
        },
    })

    return queueInstance
}

export const paymentQueue = {
    add: (...args) => getPaymentQueue().add(...args),
    close: () => queueInstance?.close(),
}
