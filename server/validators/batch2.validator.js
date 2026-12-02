import { z } from "zod"

export const createManualNoteSchema = z.object({
    title: z.string().trim().min(1, "Title is required").max(160),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
    summary: z.string().trim().max(1000).optional().default(""),
    content: z.string().trim().max(80000).optional().default(""),
    cues: z.array(z.string().trim()).optional().default([]),
    sections: z
        .array(
            z.object({
                heading: z.string().trim().min(1),
                body: z.string().trim().min(1),
                highlight: z.string().trim().optional().default(""),
            })
        )
        .optional()
        .default([]),
    keyTakeaway: z.string().trim().optional().default(""),
})

export const updateNoteSchema = createManualNoteSchema.partial()

export const togglePinSchema = z.object({
    isPinned: z.boolean(),
})

export const ragUploadBodySchema = z.object({
    title: z.string().trim().max(160).optional(),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
    rawText: z.string().trim().max(120000).optional(),
})

export const ragAskSchema = z.object({
    query: z.string().trim().min(2, "Question is required").max(2000),
    mode: z.enum(["strict", "socratic", "intuitive"]).default("strict"),
})

export const generatePodcastSchema = z.object({
    docId: z.string().trim().optional(),
    noteId: z.string().trim().optional(),
    topic: z.string().trim().max(200).optional(),
    course: z.string().trim().max(80).default("Organic Chemistry II"),
})

export const interruptPodcastSchema = z.object({
    question: z.string().trim().min(2, "Interrupt question required").max(1000),
})
