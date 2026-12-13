import mongoose from "mongoose"
import { SynthesisJob } from "../models/synthesisJob.model.js"
import { Notification } from "../models/notification.model.js"
import { PushSubscription } from "../models/pushSubscription.model.js"

export const synthesisJobRepository = {
    create: async (payload) => {
        const doc = await SynthesisJob.create(payload)
        return doc.toObject()
    },

    findByJobIdForUser: async (jobId, userId) => {
        return SynthesisJob.findOne({ jobId, userId: Number(userId) }).lean()
    },

    findByJobId: async (jobId) => {
        return SynthesisJob.findOne({ jobId }).lean()
    },

    listRecentForUser: async (userId, { limit = 15 } = {}) => {
        return SynthesisJob.find({ userId: Number(userId) })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean()
    },

    updateByJobId: async (jobId, patch) => {
        return SynthesisJob.findOneAndUpdate(
            { jobId },
            { $set: patch },
            { returnDocument: "after" }
        ).lean()
    },

    markCreditRefunded: async (jobId) => {
        return SynthesisJob.findOneAndUpdate(
            { jobId, creditRefunded: false },
            { $set: { creditRefunded: true } },
            { returnDocument: "after" }
        ).lean()
    },
}

export const notificationRepository = {
    create: async (payload) => {
        const doc = await Notification.create(payload)
        return doc.toObject()
    },

    listForUser: async (userId, { limit = 30 } = {}) => {
        return Notification.find({ userId: Number(userId) })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean()
    },

    markRead: async (notificationId, userId) => {
        if (!mongoose.Types.ObjectId.isValid(notificationId)) return null
        return Notification.findOneAndUpdate(
            { _id: notificationId, userId: Number(userId) },
            { $set: { read: true } },
            { returnDocument: "after" }
        ).lean()
    },

    markAllRead: async (userId) => {
        const res = await Notification.updateMany(
            { userId: Number(userId), read: false },
            { $set: { read: true } }
        )
        return res.modifiedCount || 0
    },

    deleteOne: async (notificationId, userId) => {
        if (!mongoose.Types.ObjectId.isValid(notificationId)) return null
        return Notification.findOneAndDelete({
            _id: notificationId,
            userId: Number(userId),
        }).lean()
    },

    clearAll: async (userId) => {
        const res = await Notification.deleteMany({ userId: Number(userId) })
        return res.deletedCount || 0
    },
}

export const pushSubscriptionRepository = {
    upsertForUser: async ({ userId, endpoint, keys, userAgent = "" }) => {
        return PushSubscription.findOneAndUpdate(
            { endpoint: String(endpoint).trim() },
            {
                $set: {
                    userId: Number(userId),
                    endpoint: String(endpoint).trim(),
                    keys: {
                        p256dh: String(keys.p256dh).trim(),
                        auth: String(keys.auth).trim(),
                    },
                    userAgent: String(userAgent || "").slice(0, 300),
                    lastUsedAt: new Date(),
                },
            },
            { upsert: true, returnDocument: "after" }
        ).lean()
    },

    listForUser: async (userId) => {
        return PushSubscription.find({ userId: Number(userId) }).lean()
    },

    deleteByEndpoint: async (endpoint, userId) => {
        const res = await PushSubscription.deleteOne({
            endpoint: String(endpoint).trim(),
            userId: Number(userId),
        })
        return res.deletedCount || 0
    },

    deleteStaleEndpoint: async (endpoint) => {
        const res = await PushSubscription.deleteOne({ endpoint: String(endpoint).trim() })
        return res.deletedCount || 0
    },
}
