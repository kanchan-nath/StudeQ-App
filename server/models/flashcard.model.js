import mongoose from "mongoose"

const fsrsCardSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        front: { type: String, required: true },
        back: { type: String, required: true },
        hint: { type: String, default: "" },
        clozeTemplate: { type: String, default: "" },
        cardType: { type: String, enum: ["standard", "cloze", "typed"], default: "standard" },
        topic: { type: String, default: "General" },
        citation: { type: String, default: "" },
        starred: { type: Boolean, default: false },
        disabled: { type: Boolean, default: false },
        editLater: { type: Boolean, default: false },
        tags: { type: [String], default: [] },
        lastReviewedAt: { type: Date, default: null },
        createdAt: { type: Date, default: () => new Date() },
        intervalDays: { type: Number, default: 0 },
        easeFactor: { type: Number, default: 2.5 },
        stability: { type: Number, default: 1.0 },
        reps: { type: Number, default: 0 },
        lapses: { type: Number, default: 0 },
        retrievability: { type: Number, default: 0.9 },
        lastRating: { type: String, enum: ["again", "hard", "good", "easy", null], default: null },
        dueAt: { type: Date, default: () => new Date() },
        dueNow: { type: Boolean, default: true },
    },
    { _id: false }
)

const flashcardDeckSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "General", index: true },
        title: { type: String, required: true, trim: true },
        sourceType: {
            type: String,
            enum: [
                "Manual",
                "Topic",
                "PDF",
                "Photo OCR",
                "YouTube",
                "Audio Rec",
                "Paste",
                "Note",
                "CSV",
                "Anki",
                "Quizlet",
                "Quiz Remediation",
            ],
            default: "Manual",
        },
        sourceLabel: { type: String, default: "" },
        cardStyle: { type: String, enum: ["basic", "cloze", "mixed"], default: "mixed" },
        targetRetention: { type: Number, default: 90 },
        retention: { type: Number, default: 92 },
        dueCount: { type: Number, default: 0 },
        cards: { type: [fsrsCardSchema], default: [] },
    },
    { timestamps: true }
)

const occlusionMaskSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        label: { type: String, required: true },
        x: { type: Number, required: true },
        y: { type: Number, required: true },
        w: { type: Number, required: true },
        h: { type: Number, required: true },
    },
    { _id: false }
)

const occlusionDeckSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "General" },
        title: { type: String, required: true, trim: true },
        imageUrl: { type: String, default: "" },
        masks: { type: [occlusionMaskSchema], default: [] },
    },
    { timestamps: true }
)

const flashcardJobSchema = new mongoose.Schema(
    {
        jobId: { type: String, required: true, unique: true, index: true },
        userId: { type: Number, required: true, index: true },
        title: { type: String, default: "Flashcard Deck" },
        course: { type: String, default: "General" },
        sourceType: { type: String, default: "Topic" },
        cardStyle: { type: String, default: "mixed" },
        cardCount: { type: Number, default: 10 },
        status: {
            type: String,
            enum: ["queued", "processing", "completed", "failed"],
            default: "queued",
            index: true,
        },
        stage: { type: String, default: "queued" },
        progress: { type: Number, default: 5 },
        stageMeta: { type: String, default: "Queued for flashcard generation" },
        deckId: { type: String, default: null },
        cardsGenerated: { type: Number, default: 0 },
        errorCode: { type: String, default: null },
        errorMessage: { type: String, default: null },
        creditRefunded: { type: Boolean, default: false },
    },
    { timestamps: true }
)

flashcardDeckSchema.index({ userId: 1, course: 1, createdAt: -1 })
flashcardJobSchema.index({ userId: 1, createdAt: -1 })

export const FlashcardDeck =
    mongoose.models.FlashcardDeck || mongoose.model("FlashcardDeck", flashcardDeckSchema)

export const OcclusionDeck =
    mongoose.models.OcclusionDeck || mongoose.model("OcclusionDeck", occlusionDeckSchema)

export const FlashcardJob =
    mongoose.models.FlashcardJob || mongoose.model("FlashcardJob", flashcardJobSchema)
