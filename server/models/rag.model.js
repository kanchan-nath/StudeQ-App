import mongoose from "mongoose"

const ragMessageSchema = new mongoose.Schema(
    {
        role: { type: String, enum: ["user", "assistant"], required: true },
        text: { type: String, required: true },
        citations: { type: [Number], default: [] },
    },
    { timestamps: true }
)

const ragDocumentSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "Organic Chemistry II", index: true },
        title: { type: String, required: true, trim: true },
        mimeType: { type: String, default: "application/pdf" },
        pages: { type: Number, default: 1 },
        vectors: { type: Number, default: 0 },
        pageExcerpts: { type: Map, of: String, default: {} },
        messages: { type: [ragMessageSchema], default: [] },
    },
    { timestamps: true }
)

ragDocumentSchema.index({ userId: 1, course: 1, createdAt: -1 })

const documentChunkSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        docId: { type: mongoose.Schema.Types.ObjectId, ref: "RagDocument", required: true, index: true },
        pageNumber: { type: Number, required: true },
        chunkIndex: { type: Number, required: true },
        text: { type: String, required: true },
    },
    { timestamps: true }
)

documentChunkSchema.index({ docId: 1, pageNumber: 1, chunkIndex: 1 })

export const RagDocument =
    mongoose.models.RagDocument || mongoose.model("RagDocument", ragDocumentSchema)

export const DocumentChunk =
    mongoose.models.DocumentChunk || mongoose.model("DocumentChunk", documentChunkSchema)
