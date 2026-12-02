import { z } from "zod"

export const createTimetableSchema = z.object({
    title: z.string().trim().min(1, "Block title is required").max(120),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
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
    course: z.string().trim().max(80).optional().default("Organic Chemistry II"),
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

export const createRoomSchema = z.object({
    name: z.string().trim().min(2, "Room name required").max(100),
    course: z.string().trim().max(80).optional().default("Organic Chemistry II"),
})

export const sendRoomMessageSchema = z.object({
    text: z.string().trim().min(1, "Message text required").max(1000),
})

export const battleAnswerSchema = z.object({
    questionId: z.string().trim().min(1),
    isCorrect: z.boolean(),
})
