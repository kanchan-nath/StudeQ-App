import mongoose from "mongoose"

const transcriptLineSchema = new mongoose.Schema(
    {
        timeSec: { type: Number, required: true },
        speaker: { type: String, required: true },
        line: { type: String, required: true },
        citationPage: { type: Number, default: 1 },
    },
    { _id: false }
)

const podcastEpisodeSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "Organic Chemistry II" },
        docId: { type: mongoose.Schema.Types.ObjectId, ref: "RagDocument", default: null },
        noteId: { type: mongoose.Schema.Types.ObjectId, ref: "Note", default: null },
        title: { type: String, required: true, trim: true },
        hosts: { type: [String], default: ["Dr. Maya (Synthesis)", "Leo (Exam Strategist)"] },
        durationSec: { type: Number, default: 180 },
        audioMode: { type: String, enum: ["mp3-base64", "transcript-only"], default: "transcript-only" },
        audioBase64: { type: String, default: null },
        transcript: { type: [transcriptLineSchema], default: [] },
    },
    { timestamps: true }
)

podcastEpisodeSchema.index({ userId: 1, createdAt: -1 })

export const PodcastEpisode =
    mongoose.models.PodcastEpisode || mongoose.model("PodcastEpisode", podcastEpisodeSchema)
