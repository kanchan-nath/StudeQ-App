import mongoose from "mongoose"

const sectionSchema = new mongoose.Schema(
    {
        heading: { type: String, required: true, trim: true },
        body: { type: String, required: true },
        highlight: { type: String, default: "" },
    },
    { _id: false }
)

const mindMapNodeSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        label: { type: String, required: true },
        branch: { type: String, default: "Concept" },
        detail: { type: String, default: "" },
    },
    { _id: false }
)

const noteSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "Organic Chemistry II", index: true },
        sourceType: {
            type: String,
            enum: ["PDF", "Photo OCR", "YouTube", "Audio Rec", "Paste", "Topic", "Manual"],
            default: "Topic",
        },
        title: { type: String, required: true, trim: true },
        summary: { type: String, default: "" },
        content: { type: String, default: "" },
        cues: { type: [String], default: [] },
        sections: { type: [sectionSchema], default: [] },
        keyTakeaway: { type: String, default: "" },
        retentionScore: { type: Number, default: 92, min: 0, max: 100 },
        isPinned: { type: Boolean, default: false },
        mindMap: {
            center: { type: String, default: "" },
            nodes: { type: [mindMapNodeSchema], default: [] },
        },
    },
    { timestamps: true }
)

noteSchema.index({ userId: 1, course: 1, createdAt: -1 })

export const Note = mongoose.models.Note || mongoose.model("Note", noteSchema)
