import mongoose from "mongoose"
import { SynthesisJob } from "../models/synthesisJob.model.js"
import { Notification } from "../models/notification.model.js"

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
}
