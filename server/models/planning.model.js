import mongoose from "mongoose"

const recurrenceSchema = new mongoose.Schema(
    {
        freq: {
            type: String,
            enum: ["none", "daily", "weekly", "biweekly", "monthly"],
            default: "none",
        },
        interval: { type: Number, default: 1, min: 1, max: 12 },
        daysOfWeek: {
            type: [String],
            enum: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
            default: [],
        },
        anchorDay: { type: Number, min: 1, max: 31, default: null },
        endDate: { type: String, default: "" },
        count: { type: Number, min: 1, max: 200, default: null },
    },
    { _id: false }
)

const linkedResourceSchema = new mongoose.Schema(
    {
        kind: {
            type: String,
            enum: ["note", "flashcard_deck", "quiz", "notebook", "study_room", "focus_timer", ""],
            default: "",
        },
        resourceId: { type: String, default: "" },
        label: { type: String, default: "" },
        deepLinkPath: { type: String, default: "" },
    },
    { _id: false }
)

const reminderOffsetSchema = new mongoose.Schema(
    {
        offsetMin: { type: Number, default: 15, min: 0, max: 10080 },
        channel: { type: String, enum: ["in_app", "socket"], default: "in_app" },
    },
    { _id: false }
)

const timetableEventSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        title: { type: String, required: true, trim: true },
        course: { type: String, default: "General" },
        type: {
            type: String,
            enum: [
                "lecture",
                "lab",
                "study_block",
                "exam",
                "assignment_deadline",
                "fsrs_review",
                "study_room",
            ],
            default: "study_block",
        },
        status: {
            type: String,
            enum: ["scheduled", "in_progress", "completed", "skipped", "missed"],
            default: "scheduled",
        },
        day: { type: String, enum: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], default: "Mon" },
        startDate: { type: String, default: "" },
        time: { type: String, default: "09:00" },
        durationMin: { type: Number, default: 50 },
        timezone: { type: String, default: "Asia/Kolkata" },
        allDay: { type: Boolean, default: false },
        startIso: { type: String, required: true },
        endIso: { type: String, required: true },
        location: { type: String, default: "StudeQ Focus Studio" },
        notes: { type: String, default: "", trim: true },
        recurrence: { type: recurrenceSchema, default: () => ({ freq: "none" }) },
        excludedDates: { type: [String], default: [] },
        seriesId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
        originalDate: { type: String, default: "" },
        linkedResource: { type: linkedResourceSchema, default: () => ({ kind: "" }) },
        reminders: {
            type: [reminderOffsetSchema],
            default: () => [{ offsetMin: 15, channel: "in_app" }],
        },
        completedAt: { type: Date, default: null },
        actualDurationMin: { type: Number, default: null },
        source: {
            type: String,
            enum: ["manual", "auto_scheduler", "ics_import"],
            default: "manual",
        },
    },
    { timestamps: true }
)

timetableEventSchema.index({ userId: 1, startDate: 1, "recurrence.freq": 1 })
timetableEventSchema.index({ userId: 1, seriesId: 1 })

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
        course: { type: String, default: "General" },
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

const roomReactionSchema = new mongoose.Schema(
    {
        emoji: { type: String, required: true },
        userIds: { type: [Number], default: [] },
    },
    { _id: false }
)

const roomMessageSchema = new mongoose.Schema(
    {
        id: { type: String, default: () => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
        clientMessageId: { type: String, default: "" },
        sender: { type: String, required: true },
        senderId: { type: Number, required: true },
        type: { type: String, enum: ["chat", "system", "asset"], default: "chat" },
        text: { type: String, required: true },
        replyTo: {
            id: { type: String, default: "" },
            sender: { type: String, default: "" },
            text: { type: String, default: "" },
        },
        mentions: { type: [String], default: [] },
        reactions: { type: [roomReactionSchema], default: [] },
        pinned: { type: Boolean, default: false },
        editedAt: { type: Date, default: null },
        deleted: { type: Boolean, default: false },
        assetRef: {
            assetType: { type: String, default: "" },
            assetId: { type: String, default: "" },
            title: { type: String, default: "" },
            course: { type: String, default: "" },
        },
        timeLabel: { type: String, default: "Just now" },
    },
    { timestamps: true }
)

const roomMemberSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true },
        name: { type: String, required: true, trim: true },
        initials: { type: String, default: "ST" },
        role: { type: String, enum: ["host", "moderator", "member"], default: "member" },
        streak: { type: Number, default: 0 },
        status: { type: String, default: "Focused" },
        muted: { type: Boolean, default: false },
        joinedAt: { type: Date, default: Date.now },
    },
    { _id: false }
)

const roomGoalSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        done: { type: Boolean, default: false },
        createdById: { type: Number, required: true },
        createdByName: { type: String, default: "Member" },
        completedByName: { type: String, default: "" },
        updatedAt: { type: Date, default: Date.now },
    },
    { _id: false }
)

const roomSharedAssetSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        assetType: { type: String, enum: ["note", "deck", "quiz", "rag"], required: true },
        assetId: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        course: { type: String, default: "General" },
        sharedById: { type: Number, required: true },
        sharedByName: { type: String, default: "Member" },
        sharedAt: { type: Date, default: Date.now },
    },
    { _id: false }
)

const roomTranscriptSchema = new mongoose.Schema(
    {
        roomKey: { type: String, required: true, unique: true, index: true },
        name: { type: String, required: true, trim: true },
        course: { type: String, default: "General", trim: true },
        description: { type: String, default: "", trim: true },
        inviteCode: { type: String, required: true, unique: true, index: true },
        visibility: { type: String, enum: ["public", "private"], default: "private", index: true },
        isLocked: { type: Boolean, default: false },
        maxCapacity: { type: Number, default: 25, min: 2, max: 100 },
        hostId: { type: Number, required: true },
        createdById: { type: Number, required: true },
        memberIds: { type: [Number], default: [] },
        members: { type: [roomMemberSchema], default: [] },
        bannedUserIds: { type: [Number], default: [] },
        goals: { type: [roomGoalSchema], default: [] },
        sharedAssets: { type: [roomSharedAssetSchema], default: [] },
        messages: { type: [roomMessageSchema], default: [] },
        timerState: {
            running: { type: Boolean, default: false },
            durationSec: { type: Number, default: 1500 },
            remainingSec: { type: Number, default: 1500 },
            mode: { type: String, enum: ["focus", "short_break", "long_break"], default: "focus" },
            presetLabel: { type: String, default: "25/5 Pomodoro" },
            endsAt: { type: Number, default: null },
            updatedByName: { type: String, default: "" },
            updatedAt: { type: Number, default: null },
        },
        activeBattle: {
            battleId: { type: String, default: "" },
            quizId: { type: String, default: "" },
            quizTitle: { type: String, default: "" },
            status: { type: String, enum: ["idle", "lobby", "active", "finished"], default: "idle" },
            startedById: { type: Number, default: null },
            startedByName: { type: String, default: "" },
            currentRound: { type: Number, default: 0 },
            totalRounds: { type: Number, default: 0 },
            startedAt: { type: Number, default: null },
        },
    },
    { timestamps: true }
)

roomTranscriptSchema.index({ visibility: 1, isLocked: 1, updatedAt: -1 })

export const TimetableEvent =
    mongoose.models.TimetableEvent || mongoose.model("TimetableEvent", timetableEventSchema)
export const ExamPlan =
    mongoose.models.ExamPlan || mongoose.model("ExamPlan", examPlanSchema)
export const DoiRecord =
    mongoose.models.DoiRecord || mongoose.model("DoiRecord", doiRecordSchema)
export const RoomTranscript =
    mongoose.models.RoomTranscript || mongoose.model("RoomTranscript", roomTranscriptSchema)
