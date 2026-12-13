import { z } from "zod"

export const TIMETABLE_EVENT_TYPES = [
    "lecture",
    "lab",
    "study_block",
    "exam",
    "assignment_deadline",
    "fsrs_review",
    "study_room",
]

export const TIMETABLE_STATUSES = [
    "scheduled",
    "in_progress",
    "completed",
    "skipped",
    "missed",
]

const recurrenceInputSchema = z
    .object({
        freq: z.enum(["none", "daily", "weekly", "biweekly", "monthly"]).default("none"),
        interval: z.coerce.number().int().min(1).max(12).default(1),
        daysOfWeek: z.array(z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])).max(7).default([]),
        anchorDay: z.coerce.number().int().min(1).max(31).nullable().optional(),
        endDate: z.string().trim().max(20).optional().default(""),
        count: z.coerce.number().int().min(1).max(200).nullable().optional(),
    })
    .optional()

const linkedResourceInputSchema = z
    .object({
        kind: z
            .enum(["note", "flashcard_deck", "quiz", "notebook", "study_room", "focus_timer", ""])
            .default(""),
        resourceId: z.string().trim().max(120).optional().default(""),
        label: z.string().trim().max(140).optional().default(""),
        deepLinkPath: z.string().trim().max(240).optional().default(""),
    })
    .optional()

const reminderInputSchema = z.object({
    offsetMin: z.coerce.number().int().min(0).max(10080).default(15),
    channel: z.enum(["in_app", "socket"]).default("in_app"),
})

export const createTimetableSchema = z.object({
    title: z.string().trim().min(1, "Block title is required").max(120),
    course: z.string().trim().max(80).default("General"),
    type: z.enum(TIMETABLE_EVENT_TYPES).default("study_block"),
    status: z.enum(TIMETABLE_STATUSES).default("scheduled"),
    day: z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]).default("Mon"),
    startDate: z.string().trim().max(20).optional().default(""),
    time: z
        .string()
        .trim()
        .regex(/^\d{1,2}:\d{2}$/, "Time must be HH:mm")
        .default("09:00"),
    durationMin: z.coerce.number().int().min(5).max(720).default(50),
    timezone: z.string().trim().max(64).default("Asia/Kolkata"),
    allDay: z.boolean().optional().default(false),
    startIso: z.string().trim().optional(),
    endIso: z.string().trim().optional(),
    location: z.string().trim().max(80).optional().default("StudeQ Focus Studio"),
    notes: z.string().trim().max(500).optional().default(""),
    recurrence: recurrenceInputSchema,
    linkedResource: linkedResourceInputSchema,
    reminders: z.array(reminderInputSchema).max(5).optional(),
    force: z.boolean().optional().default(false),
})

export const updateTimetableSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    course: z.string().trim().max(80).optional(),
    type: z.enum(TIMETABLE_EVENT_TYPES).optional(),
    status: z.enum(TIMETABLE_STATUSES).optional(),
    day: z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]).optional(),
    startDate: z.string().trim().max(20).optional(),
    time: z
        .string()
        .trim()
        .regex(/^\d{1,2}:\d{2}$/)
        .optional(),
    durationMin: z.coerce.number().int().min(5).max(720).optional(),
    timezone: z.string().trim().max(64).optional(),
    allDay: z.boolean().optional(),
    startIso: z.string().trim().optional(),
    endIso: z.string().trim().optional(),
    location: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(500).optional(),
    recurrence: recurrenceInputSchema,
    linkedResource: linkedResourceInputSchema,
    reminders: z.array(reminderInputSchema).max(5).optional(),
    actualDurationMin: z.coerce.number().int().min(1).max(720).optional(),
    scope: z.enum(["this", "following", "all"]).optional().default("all"),
    instanceDate: z.string().trim().max(20).optional().default(""),
    force: z.boolean().optional().default(false),
})

export const freeSlotsQuerySchema = z.object({
    from: z.string().trim().max(20).optional().default(""),
    to: z.string().trim().max(20).optional().default(""),
    durationMin: z.coerce.number().int().min(5).max(720).default(45),
    wakeStartMin: z.coerce.number().int().min(0).max(1380).default(420),
    wakeEndMin: z.coerce.number().int().min(60).max(1440).default(1380),
})

export const autoScheduleSchema = z.object({
    from: z.string().trim().max(20).optional().default(""),
    to: z.string().trim().max(20).optional().default(""),
    dailyCapMin: z.coerce.number().int().min(30).max(720).default(240),
    preferredWindow: z.enum(["morning", "afternoon", "evening", "any"]).default("any"),
    useAi: z.boolean().optional().default(false),
    blockDurationMin: z.coerce.number().int().min(15).max(180).default(45),
})

export const autoScheduleCommitSchema = z.object({
    blocks: z.array(createTimetableSchema).min(1).max(60),
    autoShift: z.boolean().optional().default(true),
})

export const importIcsSchema = z.object({
    icsText: z.string().min(10, "ICS file content is required").max(1_048_576),
    skipConflicts: z.boolean().optional().default(true),
    defaultCourse: z.string().trim().max(80).optional().default("Imported"),
})

export const createExamTaskSchema = z.object({
    title: z.string().trim().min(1, "Task title is required").max(160),
    due: z.string().trim().max(40).optional().default("Dec 14"),
    weight: z.coerce.number().min(1).max(10).optional().default(2),
})

export const generateExamPlanSchema = z.object({
    examName: z.string().trim().max(120).optional(),
    course: z.string().trim().max(80).optional().default("General"),
    daysRemaining: z.coerce.number().int().min(1).max(60).default(7),
    hoursPerDay: z.coerce.number().min(0.5).max(12).default(2),
    topics: z.array(z.string().trim().min(1)).min(1).max(30),
})

export const pinDoiSchema = z.object({
    doi: z.string().trim().min(3),
    title: z.string().trim().min(2),
    journal: z.string().trim().optional().default("Academic Journal"),
    year: z.coerce.number().int().optional().default(2025),
    citationsCount: z.coerce.number().int().optional().default(0),
})

/**
 * Strips script blocks and HTML tags from user-entered Study Room text while
 * preserving normal punctuation, math symbols, and formatting.
 */
export const sanitizeRoomText = (input = "") =>
    String(input || "")
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
        .replace(/<\/?[a-z][^>]*>/gi, "")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim()

export const createRoomSchema = z.object({
    name: z.string().trim().min(2, "Room name must be at least 2 characters").max(100),
    course: z.string().trim().max(80).optional().default("General"),
    description: z.string().trim().max(300).optional().default(""),
    visibility: z.enum(["public", "private"]).optional().default("private"),
    maxCapacity: z.coerce.number().int().min(2).max(100).optional().default(25),
    isLocked: z.boolean().optional().default(false),
})

export const updateRoomSchema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    course: z.string().trim().max(80).optional(),
    description: z.string().trim().max(300).optional(),
    visibility: z.enum(["public", "private"]).optional(),
    isLocked: z.boolean().optional(),
    maxCapacity: z.coerce.number().int().min(2).max(100).optional(),
})

export const joinRoomSchema = z.object({
    inviteCode: z.string().trim().min(3, "Invite code is required").max(32),
})

export const sendRoomMessageSchema = z.object({
    text: z.string().trim().min(1, "Message text required").max(1500),
    clientMessageId: z.string().trim().max(80).optional().default(""),
    replyTo: z
        .object({
            id: z.string().trim().max(80).default(""),
            sender: z.string().trim().max(80).default(""),
            text: z.string().trim().max(240).default(""),
        })
        .optional()
        .nullable(),
    mentions: z.array(z.string().trim().max(60)).max(10).optional().default([]),
})

export const editMessageSchema = z.object({
    text: z.string().trim().min(1, "Updated text required").max(1500),
})

export const reactMessageSchema = z.object({
    emoji: z.string().trim().min(1, "Emoji is required").max(16),
})

export const memberUpdateSchema = z.object({
    role: z.enum(["moderator", "member"]).optional(),
    muted: z.boolean().optional(),
    status: z.string().trim().max(40).optional(),
})

export const kickMemberSchema = z.object({
    ban: z.boolean().optional().default(false),
})

export const goalCreateSchema = z.object({
    title: z.string().trim().min(2, "Goal title required").max(160),
})

export const goalUpdateSchema = z.object({
    title: z.string().trim().min(2).max(160).optional(),
    done: z.boolean().optional(),
})

export const shareAssetSchema = z.object({
    assetType: z.enum(["note", "deck", "quiz", "rag"]),
    assetId: z.string().trim().min(1, "Asset ID is required").max(120),
    title: z.string().trim().max(160).optional(),
    course: z.string().trim().max(80).optional(),
})

export const syncTimerSchema = z.object({
    running: z.boolean(),
    durationSec: z.coerce.number().int().min(60).max(7200).optional().default(1500),
    remainingSec: z.coerce.number().int().min(0).max(7200).optional(),
    mode: z.enum(["focus", "short_break", "long_break"]).optional().default("focus"),
    presetLabel: z.string().trim().max(40).optional().default("25/5 Pomodoro"),
    reset: z.boolean().optional().default(false),
})

export const battleStartSchema = z.object({
    quizId: z.string().trim().max(120).optional().default(""),
    quizTitle: z.string().trim().max(140).optional().default("Live Speed Battle"),
    totalRounds: z.coerce.number().int().min(1).max(30).optional().default(5),
})

export const battleAnswerSchema = z.object({
    questionId: z.string().trim().min(1),
    isCorrect: z.boolean(),
    battleId: z.string().trim().max(80).optional().default(""),
    roundIndex: z.coerce.number().int().min(0).max(100).optional(),
})
