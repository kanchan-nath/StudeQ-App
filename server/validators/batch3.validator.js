import { z } from "zod"

export const createDeckSchema = z.object({
    title: z.string().trim().min(1, "Deck title is required").max(160),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
    cards: z
        .array(
            z.object({
                front: z.string().trim().min(1).optional(),
                back: z.string().trim().min(1).optional(),
                clozeTemplate: z.string().trim().optional(),
                topic: z.string().trim().optional().default("General"),
            })
        )
        .min(1, "At least one card required"),
})

export const aiGenerateDeckSchema = z.object({
    title: z.string().trim().max(160).optional(),
    topic: z.string().trim().min(2, "Topic or source text required").max(20000),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
    count: z.coerce.number().int().min(1).max(20).default(5),
})

export const reviewCardSchema = z.object({
    rating: z.enum(["again", "hard", "good", "easy"]),
})

export const addOcclusionMaskSchema = z.object({
    title: z.string().trim().min(1).max(160).optional(),
    course: z.string().trim().max(80).optional().default("Organic Chemistry II"),
    label: z.string().trim().min(1, "Mask label required").max(120),
    x: z.coerce.number().min(0).max(95),
    y: z.coerce.number().min(0).max(95),
    w: z.coerce.number().min(4).max(95).default(22),
    h: z.coerce.number().min(4).max(95).default(16),
})

export const generateQuizSchema = z.object({
    title: z.string().trim().max(160).optional(),
    topic: z.string().trim().min(2, "Topic is required").max(20000),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
    bloomLevel: z.enum(["Remember", "Understand", "Apply", "Analyze"]).default("Apply"),
    questionCount: z.coerce.number().int().min(1).max(20).default(5),
})

export const submitQuizSchema = z.object({
    answers: z.record(z.string(), z.union([z.number(), z.string()])),
})
