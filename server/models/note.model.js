import mongoose from "mongoose"

export const MAX_NOTE_VERSIONS = 20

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

const noteVersionSchema = new mongoose.Schema(
    {
        versionId: { type: String, required: true },
        title: { type: String, default: "" },
        summary: { type: String, default: "" },
        content: { type: String, default: "" },
        cues: { type: [String], default: undefined },
        sections: { type: [sectionSchema], default: [] },
        keyTakeaway: { type: String, default: "" },
        savedAt: { type: Date, default: Date.now, required: true },
        reason: {
            type: String,
            enum: ["manual_edit", "ai_update", "restore_backup"],
            default: "manual_edit",
        },
    },
    { _id: false }
)

const noteSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "Organic Chemistry II", index: true },
        folderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Folder",
            default: null,
            index: true,
        },
        sourceType: {
            type: String,
            enum: ["PDF", "Photo OCR", "YouTube", "Audio Rec", "Paste", "Topic", "Manual", "Daily", "MCP"],
            default: "Topic",
        },
        mcpMeta: {
            clientName: { type: String, default: "" },
            sourceUrl: { type: String, default: "" },
            savedAt: { type: Date, default: null },
        },
        title: { type: String, required: true, trim: true },
        summary: { type: String, default: "" },
        content: { type: String, default: "" },
        cues: { type: [String], default: [] },
        sections: { type: [sectionSchema], default: [] },
        keyTakeaway: { type: String, default: "" },
        retentionScore: { type: Number, default: 92, min: 0, max: 100 },
        isPinned: { type: Boolean, default: false },
        shareToken: { type: String, default: null, index: true },
        lastAccessedAt: { type: Date, default: Date.now },
        isDailyNote: { type: Boolean, default: false, index: true },
        dailyDate: { type: String, default: null, index: true },
        versions: { type: [noteVersionSchema], default: [] },
        mindMap: {
            center: { type: String, default: "" },
            nodes: { type: [mindMapNodeSchema], default: [] },
        },
    },
    { timestamps: true }
)

noteSchema.index({ userId: 1, course: 1, createdAt: -1 })
noteSchema.index(
    { userId: 1, dailyDate: 1 },
    {
        unique: true,
        partialFilterExpression: {
            isDailyNote: true,
            dailyDate: { $type: "string" },
        },
    }
)

export const Note = mongoose.models.Note || mongoose.model("Note", noteSchema)
