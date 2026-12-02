import mongoose from "mongoose"

const fsrsCardSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        front: { type: String, required: true },
        back: { type: String, required: true },
        clozeTemplate: { type: String, default: "" },
        cardType: { type: String, enum: ["standard", "cloze", "typed"], default: "standard" },
        topic: { type: String, default: "General" },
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
        course: { type: String, default: "Organic Chemistry II", index: true },
        title: { type: String, required: true, trim: true },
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
        course: { type: String, default: "Organic Chemistry II" },
        title: { type: String, required: true, trim: true },
        imageUrl: { type: String, default: "" },
        masks: { type: [occlusionMaskSchema], default: [] },
    },
    { timestamps: true }
)

flashcardDeckSchema.index({ userId: 1, course: 1, createdAt: -1 })

export const FlashcardDeck =
    mongoose.models.FlashcardDeck || mongoose.model("FlashcardDeck", flashcardDeckSchema)

export const OcclusionDeck =
    mongoose.models.OcclusionDeck || mongoose.model("OcclusionDeck", occlusionDeckSchema)
