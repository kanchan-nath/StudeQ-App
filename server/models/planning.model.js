import mongoose from "mongoose"

const timetableEventSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        title: { type: String, required: true, trim: true },
        course: { type: String, default: "Organic Chemistry II" },
        day: { type: String, enum: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], default: "Mon" },
        time: { type: String, default: "09:00" },
        durationMin: { type: Number, default: 50 },
        startIso: { type: String, required: true },
        endIso: { type: String, required: true },
        location: { type: String, default: "StudeQ Focus Studio" },
    },
    { timestamps: true }
)

const examTaskSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        title: { type: String, required: true },
        due: { type: String, default: "Dec 14" },
        weight: { type: Number, default: 2 },
        done: { type: Boolean, default: false },
    },
    { _id: false }
)

const examPlanSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, unique: true, index: true },
        examName: { type: String, default: "Midterm & Final Prep" },
        course: { type: String, default: "Organic Chemistry II" },
        daysRemaining: { type: Number, default: 14 },
        targetScore: { type: Number, default: 90 },
        tasks: { type: [examTaskSchema], default: [] },
        generatedDays: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    { timestamps: true }
)

const doiRecordSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        doi: { type: String, required: true, trim: true },
        title: { type: String, required: true },
        journal: { type: String, default: "Academic Journal" },
        year: { type: Number, default: 2025 },
        citationsCount: { type: Number, default: 0 },
        pinned: { type: Boolean, default: true },
    },
    { timestamps: true }
)

doiRecordSchema.index({ userId: 1, doi: 1 }, { unique: true })

const roomMessageSchema = new mongoose.Schema(
    {
        sender: { type: String, required: true },
        senderId: { type: Number, required: true },
        text: { type: String, required: true },
        timeLabel: { type: String, default: "Just now" },
    },
    { timestamps: true }
)

const roomTranscriptSchema = new mongoose.Schema(
    {
        roomKey: { type: String, required: true, unique: true, index: true },
        name: { type: String, required: true },
        course: { type: String, default: "Organic Chemistry II" },
        inviteCode: { type: String, required: true, unique: true },
        createdById: { type: Number, required: true },
        memberIds: { type: [Number], default: [] },
        messages: { type: [roomMessageSchema], default: [] },
    },
    { timestamps: true }
)

export const TimetableEvent =
    mongoose.models.TimetableEvent || mongoose.model("TimetableEvent", timetableEventSchema)
export const ExamPlan =
    mongoose.models.ExamPlan || mongoose.model("ExamPlan", examPlanSchema)
export const DoiRecord =
    mongoose.models.DoiRecord || mongoose.model("DoiRecord", doiRecordSchema)
export const RoomTranscript =
    mongoose.models.RoomTranscript || mongoose.model("RoomTranscript", roomTranscriptSchema)
