import { z } from "zod"

export const createManualNoteSchema = z.object({
    title: z.string().trim().min(1, "Title is required").max(160),
    course: z.string().trim().max(80).default("General"),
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

const objectIdOrNull = z
    .string()
    .refine((val) => /^[a-fA-F0-9]{24}$/.test(val), "Invalid folder ID format")
    .nullable()

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/
const isValidCalendarDate = (value) => {
    if (!isoDateRegex.test(value)) return false
    const [y, m, d] = value.split("-").map(Number)
    const dt = new Date(Date.UTC(y, m - 1, d))
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export const listNotesQuerySchema = z.object({
    course: z.string().trim().max(120).optional().default("All Courses"),
    q: z.string().trim().max(200).optional().default(""),
    folderId: z
        .string()
        .trim()
        .optional()
        .default("all")
        .refine(
            (val) => val === "all" || val === "unfiled" || /^[a-fA-F0-9]{24}$/.test(val),
            "folderId must be 'all', 'unfiled', or a valid ObjectId"
        ),
    sortBy: z
        .enum(["title", "sourceType", "lastAccessedAt", "createdAt"])
        .optional()
        .default("createdAt"),
    sortDir: z.enum(["asc", "desc"]).optional().default("desc"),
})

export const moveNoteSchema = z.object({
    folderId: objectIdOrNull,
})

export const renameNoteSchema = z.object({
    title: z.string().trim().min(1, "Title is required").max(160),
})

export const dailyNoteBodySchema = z.object({
    date: z
        .string()
        .trim()
        .refine(isValidCalendarDate, "date must be a valid YYYY-MM-DD calendar date")
        .optional(),
    course: z.string().trim().min(1).max(120).optional(),
})

export const restoreVersionParamSchema = z.object({
    id: z.string().trim().min(1, "Note id is required"),
    versionId: z.string().trim().min(4, "Invalid versionId format"),
})

const boolCoerce = z.preprocess((v) => {
    if (v === true || v === "true" || v === "1") return true
    if (v === false || v === "false" || v === "0") return false
    return undefined
}, z.boolean().optional())

export const ragUploadBodySchema = z.object({
    title: z.string().trim().max(160).optional().default(""),
    course: z.string().trim().max(80).optional().default("General"),
    sourceType: z
        .enum(["PDF", "YouTube", "Audio Rec", "Photo OCR", "Paste", "Note"])
        .optional()
        .default("PDF"),
    rawText: z.string().trim().max(120000).optional().default(""),
    sourceUrl: z.string().trim().max(500).optional().default(""),
    noteId: z.string().trim().max(80).optional().default(""),
    asyncMode: boolCoerce,
})

export const ragUpdateSchema = z.object({
    title: z.string().trim().min(1, "Title is required").max(160).optional(),
    course: z.string().trim().min(1).max(80).optional(),
})

export const ragToggleSourceSchema = z.object({
    selected: z.boolean(),
})

export const ragAskSchema = z.object({
    query: z.string().trim().min(2, "Question is required").max(2000),
    mode: z.enum(["strict", "socratic", "intuitive"]).optional().default("strict"),
    selectedSourceIds: z.array(z.string().trim().min(1)).optional(),
})

export const ragStudioGenerateSchema = z.object({
    type: z.enum(["study_guide", "briefing", "faq", "timeline", "flashcards", "quiz"]),
    selectedSourceIds: z.array(z.string().trim().min(1)).optional(),
})

export const generatePodcastSchema = z.object({
    docId: z.string().trim().optional(),
    noteId: z.string().trim().optional(),
    topic: z.string().trim().max(200).optional(),
    course: z.string().trim().max(80).default("General"),
})

export const interruptPodcastSchema = z.object({
    question: z.string().trim().min(2, "Interrupt question required").max(1000),
})
