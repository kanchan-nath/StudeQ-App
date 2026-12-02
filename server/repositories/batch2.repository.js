import { RagDocument, DocumentChunk } from "../models/rag.model.js"
import { PodcastEpisode } from "../models/podcast.model.js"

export const createRagRepository = (DocModel = RagDocument, ChunkModel = DocumentChunk) => ({
    createDocument: (payload) => DocModel.create(payload),

    insertChunks: (chunks) => ChunkModel.insertMany(chunks),

    findDocsByUser: ({ userId, course = "All Courses" }) => {
        const filter = { userId: Number(userId) }
        if (course && course !== "All Courses") filter.course = course
        return DocModel.find(filter).sort({ createdAt: -1 }).lean()
    },

    findDocOwned: ({ docId, userId }) =>
        DocModel.findOne({ _id: docId, userId: Number(userId) }).lean(),

    findChunksByDoc: ({ docId, userId }) =>
        ChunkModel.find({ docId, userId: Number(userId) }).sort({ pageNumber: 1, chunkIndex: 1 }).lean(),

    appendMessages: ({ docId, userId, newMessages }) =>
        DocModel.findOneAndUpdate(
            { _id: docId, userId: Number(userId) },
            { $push: { messages: { $each: newMessages } } },
            { returnDocument: "after" }
        ).lean(),

    deleteDocOwned: async ({ docId, userId }) => {
        const deleted = await DocModel.findOneAndDelete({ _id: docId, userId: Number(userId) }).lean()
        if (deleted) {
            await ChunkModel.deleteMany({ docId, userId: Number(userId) })
        }
        return deleted
    },
})

export const createPodcastRepository = (PodcastModel = PodcastEpisode) => ({
    create: (payload) => PodcastModel.create(payload),

    findByUser: ({ userId, course = "All Courses" }) => {
        const filter = { userId: Number(userId) }
        if (course && course !== "All Courses") filter.course = course
        return PodcastModel.find(filter).sort({ createdAt: -1 }).lean()
    },

    findOneOwned: ({ id, userId }) =>
        PodcastModel.findOne({ _id: id, userId: Number(userId) }).lean(),
})

export const ragRepository = createRagRepository()
export const podcastRepository = createPodcastRepository()
