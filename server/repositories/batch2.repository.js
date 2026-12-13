import { RagDocument, DocumentChunk, RagIndexJob } from "../models/rag.model.js"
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

    findChunksByDoc: ({ docId, userId, sourceIds = null }) => {
        const filter = { docId, userId: Number(userId) }
        if (Array.isArray(sourceIds) && sourceIds.length > 0) {
            filter.sourceId = { $in: sourceIds }
        }
        return ChunkModel.find(filter).sort({ pageNumber: 1, chunkIndex: 1 }).lean()
    },

    deleteChunksBySource: ({ docId, sourceId, userId }) =>
        ChunkModel.deleteMany({ docId, sourceId, userId: Number(userId) }),

    updateDocumentOwned: ({ docId, userId, patch }) =>
        DocModel.findOneAndUpdate(
            { _id: docId, userId: Number(userId) },
            { $set: patch },
            { returnDocument: "after" }
        ).lean(),

    appendMessages: ({ docId, userId, newMessages }) =>
        DocModel.findOneAndUpdate(
            { _id: docId, userId: Number(userId) },
            { $push: { messages: { $each: newMessages } } },
            { returnDocument: "after" }
        ).lean(),

    clearMessages: ({ docId, userId, welcomeMessage = null }) =>
        DocModel.findOneAndUpdate(
            { _id: docId, userId: Number(userId) },
            { $set: { messages: welcomeMessage ? [welcomeMessage] : [] } },
            { returnDocument: "after" }
        ).lean(),

    appendStudioArtifact: ({ docId, userId, artifact }) =>
        DocModel.findOneAndUpdate(
            { _id: docId, userId: Number(userId) },
            { $push: { studioArtifacts: { $each: [artifact], $position: 0 } } },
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

export const createRagJobRepository = (JobModel = RagIndexJob) => ({
    create: (payload) => JobModel.create(payload),

    findByJobIdForUser: (jobId, userId) =>
        JobModel.findOne({ jobId, userId: Number(userId) }).lean(),

    updateByJobId: (jobId, patch) =>
        JobModel.findOneAndUpdate({ jobId }, { $set: patch }, { returnDocument: "after" }).lean(),

    markCreditRefunded: (jobId) =>
        JobModel.findOneAndUpdate(
            { jobId, creditRefunded: { $ne: true } },
            { $set: { creditRefunded: true } },
            { returnDocument: "after" }
        ).lean(),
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
export const ragJobRepository = createRagJobRepository()
export const podcastRepository = createPodcastRepository()
