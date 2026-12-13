import { z } from "zod"

const coerceBoolean = z.preprocess((val) => {
    if (typeof val === "boolean") return val
    if (typeof val === "string") {
        const lower = val.trim().toLowerCase()
        if (lower === "true" || lower === "1") return true
        if (lower === "false" || lower === "0" || lower === "") return false
    }
    return Boolean(val)
}, z.boolean())

export const cardPayloadSchema = z.object({
    front: z.string().trim().min(1).max(2000).optional(),
    back: z.string().trim().min(1).max(3000).optional(),
    hint: z.string().trim().max(500).optional().default(""),
    clozeTemplate: z.string().trim().max(2000).optional().default(""),
    cardType: z.enum(["standard", "cloze", "typed"]).optional().default("standard"),
    topic: z.string().trim().max(100).optional().default("General"),
    citation: z.string().trim().max(160).optional().default(""),
    starred: coerceBoolean.optional().default(false),
})

export const updateCardSchema = z.object({
    front: z.string().trim().min(1).max(2000).optional(),
    back: z.string().trim().min(1).max(3000).optional(),
    hint: z.string().trim().max(500).optional(),
    clozeTemplate: z.string().trim().max(2000).optional(),
    cardType: z.enum(["standard", "cloze", "typed"]).optional(),
    topic: z.string().trim().max(100).optional(),
    citation: z.string().trim().max(160).optional(),
    starred: coerceBoolean.optional(),
})

export const createDeckSchema = z.object({
    title: z.string().trim().min(1, "Deck title is required").max(160),
    course: z.string().trim().max(80).default("General"),
    sourceType: z
        .enum([
            "Manual",
            "Topic",
            "PDF",
            "Photo OCR",
            "YouTube",
            "Audio Rec",
            "Paste",
            "Note",
            "CSV",
            "Quiz Remediation",
        ])
        .optional()
        .default("Manual"),
    cards: z.array(cardPayloadSchema).min(1, "At least one card required"),
})

export const aiGenerateDeckSchema = z.object({
    title: z.string().trim().max(160).optional().default(""),
    sourceType: z
        .enum(["Topic", "PDF", "Photo OCR", "YouTube", "Audio Rec", "Paste", "Note"])
        .optional()
        .default("Topic"),
    topic: z.string().trim().max(20000).optional().default(""),
    rawText: z.string().trim().max(40000).optional().default(""),
    sourceUrl: z.string().trim().max(500).optional().default(""),
    noteId: z.string().trim().max(80).optional().default(""),
    course: z.string().trim().max(80).optional().default("General"),
    cardStyle: z.enum(["basic", "cloze", "mixed"]).optional().default("mixed"),
    count: z.coerce.number().int().min(3).max(40).optional().default(10),
    asyncMode: coerceBoolean.optional().default(true),
})

export const importCsvDeckSchema = z.object({
    title: z.string().trim().min(1, "Deck title is required").max(160),
    course: z.string().trim().max(80).optional().default("General"),
    csvText: z.string().trim().min(3, "CSV content is required").max(200_000),
})

export const reviewCardSchema = z.object({
    rating: z.enum(["again", "hard", "good", "easy"]),
})

export const addOcclusionMaskSchema = z.object({
    title: z.string().trim().min(1).max(160).optional(),
    course: z.string().trim().max(80).optional().default("General"),
    imageUrl: z.string().max(8_000_000).optional(),
    label: z.string().trim().min(1, "Mask label required").max(120),
    x: z.coerce.number().min(0).max(98),
    y: z.coerce.number().min(0).max(98),
    w: z.coerce.number().min(2).max(98).default(22),
    h: z.coerce.number().min(2).max(98).default(16),
})

export const saveOcclusionDiagramSchema = z.object({
    occId: z.string().trim().max(80).optional().nullable(),
    title: z.string().trim().min(1, "Diagram title is required").max(160),
    course: z.string().trim().max(80).optional().default("General"),
    imageUrl: z
        .string()
        .max(8_000_000, "Diagram image is too large (max ~5 MB).")
        .refine(
            (val) =>
                val === "" ||
                /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val) ||
                /^https?:\/\//i.test(val),
            "Image must be a valid PNG, JPEG, WebP, or GIF image."
        ),
})

export const generateQuizSchema = z.object({
    title: z.string().trim().max(160).optional().default(""),
    sourceType: z
        .enum(["Topic", "PDF", "YouTube", "Audio Rec", "Paste", "Note"])
        .optional()
        .default("Topic"),
    topic: z.string().trim().max(20000).optional().default(""),
    rawText: z.string().trim().max(40000).optional().default(""),
    sourceUrl: z.string().trim().max(500).optional().default(""),
    noteId: z.string().trim().max(80).optional().default(""),
    course: z.string().trim().max(80).optional().default("General"),
    bloomLevel: z.enum(["Remember", "Understand", "Apply", "Analyze"]).optional().default("Apply"),
    questionCount: z.coerce.number().int().min(1).max(30).optional().default(5),
    timerMode: z.enum(["total", "per_question", "untimed"]).optional().default("total"),
    durationMinutes: z.coerce.number().int().min(0).max(180).optional(),
    secondsPerQuestion: z.coerce.number().int().min(15).max(300).optional().default(60),
    positiveMarks: z.coerce.number().min(0.5).max(10).optional().default(1),
    negativeMarkingEnabled: coerceBoolean.optional().default(false),
    negativeMarks: z.coerce.number().min(0).max(5).optional().default(0),
})

export const submitQuizSchema = z.object({
    answers: z.record(z.string(), z.union([z.number(), z.string(), z.null()])).default({}),
    timeSpentSec: z.coerce.number().min(0).max(86400).optional().default(0),
    timedOut: coerceBoolean.optional().default(false),
    mode: z.enum(["full", "missed_only"]).optional().default("full"),
})
