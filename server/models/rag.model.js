import mongoose from "mongoose"

const ragCitationDetailSchema = new mongoose.Schema(
    {
        index: { type: Number, required: true },
        sourceId: { type: String, default: "" },
        sourceTitle: { type: String, default: "Source" },
        pageNumber: { type: Number, default: 1 },
        snippet: { type: String, default: "" },
    },
    { _id: false }
)

const ragMessageSchema = new mongoose.Schema(
    {
        role: { type: String, enum: ["user", "assistant"], required: true },
        text: { type: String, required: true },
        citations: { type: [Number], default: [] },
        citationDetails: { type: [ragCitationDetailSchema], default: [] },
        suggestedQuestions: { type: [String], default: [] },
        grounded: { type: Boolean, default: true },
        extractiveFallback: { type: Boolean, default: false },
        pinnedNoteId: { type: String, default: null },
    },
    { timestamps: true }
)

const ragSourceSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        sourceType: {
            type: String,
            enum: ["PDF", "YouTube", "Audio Rec", "Photo OCR", "Paste", "Note"],
            default: "PDF",
        },
        selected: { type: Boolean, default: true },
        contentHash: { type: String, default: "" },
        pages: { type: Number, default: 1 },
        chunksCount: { type: Number, default: 0 },
        excerpt: { type: String, default: "" },
        addedAt: { type: Date, default: Date.now },
    },
    { _id: false }
)

const ragStudioArtifactSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        type: {
            type: String,
            enum: ["study_guide", "briefing", "faq", "timeline", "flashcards", "quiz"],
            required: true,
        },
        title: { type: String, required: true, trim: true },
        content: { type: String, default: "" },
        structuredData: { type: mongoose.Schema.Types.Mixed, default: null },
        sourceIds: { type: [String], default: [] },
        savedEntityId: { type: String, default: null },
        savedEntityType: { type: String, default: null },
        createdAt: { type: Date, default: Date.now },
    },
    { _id: false }
)

const ragDocumentSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "General", index: true },
        title: { type: String, required: true, trim: true },
        mimeType: { type: String, default: "application/pdf" },
        summary: { type: String, default: "" },
        starterQuestions: { type: [String], default: [] },
        pages: { type: Number, default: 1 },
        vectors: { type: Number, default: 0 },
        pageExcerpts: { type: Map, of: String, default: {} },
        sources: { type: [ragSourceSchema], default: [] },
        studioArtifacts: { type: [ragStudioArtifactSchema], default: [] },
        messages: { type: [ragMessageSchema], default: [] },
    },
    { timestamps: true }
)

ragDocumentSchema.index({ userId: 1, course: 1, createdAt: -1 })

const documentChunkSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        docId: { type: mongoose.Schema.Types.ObjectId, ref: "RagDocument", required: true, index: true },
        sourceId: { type: String, default: "src-primary", index: true },
        sourceTitle: { type: String, default: "Primary Source" },
        sourceType: { type: String, default: "PDF" },
        pageNumber: { type: Number, required: true },
        chunkIndex: { type: Number, required: true },
        text: { type: String, required: true },
    },
    { timestamps: true }
)

documentChunkSchema.index({ docId: 1, sourceId: 1, pageNumber: 1, chunkIndex: 1 })

const ragIndexJobSchema = new mongoose.Schema(
    {
        jobId: { type: String, required: true, unique: true, index: true },
        userId: { type: Number, required: true, index: true },
        docId: { type: String, default: null },
        title: { type: String, required: true, trim: true },
        course: { type: String, default: "General", trim: true },
        sourceType: {
            type: String,
            enum: ["PDF", "YouTube", "Audio Rec", "Photo OCR", "Paste", "Note"],
            default: "PDF",
        },
        status: {
            type: String,
            enum: ["queued", "processing", "completed", "failed"],
            default: "queued",
            index: true,
        },
        stage: { type: String, default: "queued" },
        progress: { type: Number, default: 0, min: 0, max: 100 },
        stageMeta: { type: String, default: "Queued for RAG indexing..." },
        chunksIndexed: { type: Number, default: 0 },
        errorCode: { type: String, default: null },
        errorMessage: { type: String, default: null },
        creditRefunded: { type: Boolean, default: false },
    },
    { timestamps: true }
)

ragIndexJobSchema.index({ userId: 1, createdAt: -1 })

export const RagDocument =
    mongoose.models.RagDocument || mongoose.model("RagDocument", ragDocumentSchema)

export const DocumentChunk =
    mongoose.models.DocumentChunk || mongoose.model("DocumentChunk", documentChunkSchema)

export const RagIndexJob =
    mongoose.models.RagIndexJob || mongoose.model("RagIndexJob", ragIndexJobSchema)
