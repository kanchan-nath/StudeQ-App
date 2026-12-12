import mongoose from "mongoose"

const synthesisJobSchema = new mongoose.Schema(
    {
        jobId: { type: String, required: true, unique: true, index: true },
        userId: { type: Number, required: true, index: true },
        sourceType: {
            type: String,
            enum: ["PDF", "Photo OCR", "YouTube", "Audio Rec", "Paste", "Topic"],
            required: true,
        },
        title: { type: String, required: true, trim: true },
        course: { type: String, default: "General", trim: true },
        originalFilename: { type: String, default: "" },
        status: {
            type: String,
            enum: ["queued", "processing", "completed", "failed"],
            default: "queued",
            index: true,
        },
        stage: { type: String, default: "queued" },
        progress: { type: Number, default: 0, min: 0, max: 100 },
        stageMeta: { type: String, default: "Queued for PDF pipeline" },
        noteId: { type: String, default: null },
        numPages: { type: Number, default: 0 },
        ocrApplied: { type: Boolean, default: false },
        ocrPagesProcessed: { type: Number, default: 0 },
        ocrTruncated: { type: Boolean, default: false },
        errorCode: { type: String, default: null },
        errorMessage: { type: String, default: null },
        creditRefunded: { type: Boolean, default: false },
    },
    { timestamps: true }
)

synthesisJobSchema.index({ userId: 1, createdAt: -1 })

export const SynthesisJob =
    mongoose.models.SynthesisJob || mongoose.model("SynthesisJob", synthesisJobSchema)
