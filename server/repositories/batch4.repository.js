import {
    TimetableEvent,
    ExamPlan,
    DoiRecord,
    RoomTranscript,
} from "../models/planning.model.js"

export const createPlanningRepository = (
    TimetableModel = TimetableEvent,
    ExamModel = ExamPlan,
    DoiModel = DoiRecord
) => ({
    listEvents: (userId) =>
        TimetableModel.find({ userId: Number(userId) }).sort({ startDate: 1, time: 1, createdAt: 1 }).lean(),

    findEventOwned: ({ id, userId }) =>
        TimetableModel.findOne({ _id: id, userId: Number(userId) }).lean(),

    createEvent: (payload) => TimetableModel.create(payload),

    createManyEvents: (items) => TimetableModel.insertMany(items),

    updateEventOwned: ({ id, userId, updates }) =>
        TimetableModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            updates,
            { returnDocument: "after" }
        ).lean(),

    addExcludedDate: ({ id, userId, dateStr }) =>
        TimetableModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            { $addToSet: { excludedDates: dateStr } },
            { returnDocument: "after" }
        ).lean(),

    deleteSeriesOverrides: ({ seriesId, userId }) =>
        TimetableModel.deleteMany({ seriesId, userId: Number(userId) }),

    deleteEventOwned: ({ id, userId }) =>
        TimetableModel.findOneAndDelete({ _id: id, userId: Number(userId) }).lean(),

    getOrCreateExamPlan: async (userId) => {
        let plan = await ExamModel.findOne({ userId: Number(userId) }).lean()
        if (!plan) {
            plan = await ExamModel.create({
                userId: Number(userId),
                tasks: [],
                generatedDays: [],
            })
            return plan.toObject()
        }
        return plan
    },

    updateExamPlan: ({ userId, updates }) =>
        ExamModel.findOneAndUpdate(
            { userId: Number(userId) },
            updates,
            { returnDocument: "after", upsert: true }
        ).lean(),

    listDois: (userId) => DoiModel.find({ userId: Number(userId) }).sort({ updatedAt: -1 }).lean(),

    togglePinDoi: async ({ userId, item }) => {
        const existing = await DoiModel.findOne({ userId: Number(userId), doi: item.doi }).lean()
        if (existing) {
            return DoiModel.findOneAndUpdate(
                { _id: existing._id },
                { pinned: !existing.pinned },
                { returnDocument: "after" }
            ).lean()
        }
        return DoiModel.create({
            userId: Number(userId),
            ...item,
            pinned: true,
        })
    },
})

export const createRoomRepository = (RoomModel = RoomTranscript) => ({
    listForUser: (userId) =>
        RoomModel.find({
            $or: [{ createdById: Number(userId) }, { hostId: Number(userId) }, { memberIds: Number(userId) }],
        })
            .sort({ updatedAt: -1 })
            .lean(),

    listPublicRooms: ({ search = "", course = "", limit = 30 } = {}) => {
        const filter = { visibility: "public" }
        if (course && course !== "All Courses") {
            filter.course = course
        }
        if (search && search.trim()) {
            const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
            filter.$or = [
                { name: { $regex: safe, $options: "i" } },
                { course: { $regex: safe, $options: "i" } },
                { description: { $regex: safe, $options: "i" } },
            ]
        }
        return RoomModel.find(filter).sort({ updatedAt: -1 }).limit(limit).lean()
    },

    findByRoomKey: (roomKey) => RoomModel.findOne({ roomKey }).lean(),

    findByInviteCode: (inviteCode) =>
        RoomModel.findOne({ inviteCode: String(inviteCode || "").trim().toUpperCase() }).lean(),

    createRoom: (payload) => RoomModel.create(payload),

    joinMember: ({ roomKey, userId, memberDoc = null }) => {
        const uid = Number(userId)
        const update = { $addToSet: { memberIds: uid } }
        if (memberDoc) {
            update.$push = { members: memberDoc }
        }
        return RoomModel.findOneAndUpdate(
            {
                roomKey,
                isLocked: { $ne: true },
                bannedUserIds: { $ne: uid },
                memberIds: { $ne: uid },
                $expr: { $lt: [{ $size: { $ifNull: ["$memberIds", []] } }, { $ifNull: ["$maxCapacity", 25] }] },
            },
            update,
            { returnDocument: "after" }
        ).lean()
    },

    updateRoom: ({ roomKey, updates }) =>
        RoomModel.findOneAndUpdate({ roomKey }, updates, { returnDocument: "after" }).lean(),

    deleteRoom: (roomKey) => RoomModel.findOneAndDelete({ roomKey }).lean(),

    appendMessage: ({ roomKey, message }) =>
        RoomModel.findOneAndUpdate(
            { roomKey },
            {
                $push: {
                    messages: {
                        $each: [message],
                        $slice: -300,
                    },
                },
            },
            { returnDocument: "after" }
        ).lean(),
})

export const planningRepository = createPlanningRepository()
export const roomRepository = createRoomRepository()
