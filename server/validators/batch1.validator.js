import { z } from "zod"

export const registerSchema = z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
    email: z.string().trim().email("Valid email is required").transform((v) => v.toLowerCase()),
    password: z.string().min(8, "Password must be at least 8 characters").max(128),
    grade: z.string().trim().min(1).max(32).optional(),
    country: z.string().trim().length(2).optional(),
    referralCode: z.string().trim().max(32).optional(),
})

export const loginSchema = z.object({
    email: z.string().trim().email("Valid email is required").transform((v) => v.toLowerCase()),
    password: z.string().min(1, "Password is required"),
})

export const onboardingSchema = z.object({
    goal: z.string().trim().min(2, "Study goal is required").max(120),
    courses: z.array(z.string().trim().min(1).max(80)).min(1, "Select at least one course").max(15),
    dailyMinutesGoal: z.coerce.number().int().min(10).max(480).default(45),
    preferredFormat: z.enum(["cornell", "outline", "bionic"]).default("cornell"),
})

export const courseCreateSchema = z.object({
    title: z.string().trim().min(2, "Course title required").max(80),
    code: z.string().trim().max(24).optional(),
    color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})

export const captureSynthesizeSchema = z.object({
    sourceType: z.enum(["PDF", "Photo OCR", "YouTube", "Audio Rec", "Paste", "Topic"]).default("Topic"),
    title: z.string().trim().max(140).optional(),
    rawText: z.string().trim().max(80000).optional(),
    sourceUrl: z.string().trim().url().optional(),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
})

export const searchQuerySchema = z.object({
    q: z.string().trim().max(200).optional().default(""),
    course: z.string().trim().max(80).optional().default("All Courses"),
})
