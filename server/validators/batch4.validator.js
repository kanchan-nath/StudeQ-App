import { z } from "zod"

export const createTimetableSchema = z.object({
    title: z.string().trim().min(1, "Block title is required").max(120),
    course: z.string().trim().max(80).default("General"),
    day: z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]).default("Mon"),
    time: z.string().trim().max(16).default("09:00"),
    durationMin: z.coerce.number().int().min(10).max(360).default(50),
    startIso: z.string().trim().optional(),
    endIso: z.string().trim().optional(),
    location: z.string().trim().max(80).optional().default("StudeQ Focus Studio"),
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
