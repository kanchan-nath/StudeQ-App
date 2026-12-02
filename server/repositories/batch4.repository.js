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
        TimetableModel.find({ userId: Number(userId) }).sort({ createdAt: 1 }).lean(),

    createEvent: (payload) => TimetableModel.create(payload),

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
            $or: [{ createdById: Number(userId) }, { memberIds: Number(userId) }],
        })
            .sort({ updatedAt: -1 })
            .lean(),

    findByRoomKey: (roomKey) => RoomModel.findOne({ roomKey }).lean(),

    findByInviteCode: (inviteCode) => RoomModel.findOne({ inviteCode }).lean(),

    createRoom: (payload) => RoomModel.create(payload),

    joinMember: ({ roomKey, userId }) =>
        RoomModel.findOneAndUpdate(
            { roomKey },
            { $addToSet: { memberIds: Number(userId) } },
            { returnDocument: "after" }
        ).lean(),

    appendMessage: ({ roomKey, message }) =>
        RoomModel.findOneAndUpdate(
            { roomKey },
            { $push: { messages: message } },
            { returnDocument: "after" }
        ).lean(),
})

export const planningRepository = createPlanningRepository()
export const roomRepository = createRoomRepository()
