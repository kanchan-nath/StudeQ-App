import { FlashcardDeck, OcclusionDeck, FlashcardJob } from "../models/flashcard.model.js"
import { Quiz } from "../models/quiz.model.js"

export const createFlashcardRepository = (
    DeckModel = FlashcardDeck,
    OccModel = OcclusionDeck
) => ({
    createDeck: (payload) => DeckModel.create(payload),

    findDecksByUser: ({ userId, course = "All Courses" }) => {
        const filter = { userId: Number(userId) }
        if (course && course !== "All Courses") filter.course = course
        return DeckModel.find(filter).sort({ createdAt: -1 }).lean()
    },

    findDeckOwned: ({ id, userId }) =>
        DeckModel.findOne({ _id: id, userId: Number(userId) }).lean(),

    saveDeckCards: ({ id, userId, cards, dueCount, retention }) =>
        DeckModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            { cards, dueCount, retention },
            { returnDocument: "after" }
        ).lean(),

    updateDeckMeta: ({ id, userId, title, course }) => {
        const patch = {}
        if (title !== undefined) patch.title = title
        if (course !== undefined) patch.course = course
        return DeckModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            { $set: patch },
            { returnDocument: "after" }
        ).lean()
    },

    deleteDeckOwned: ({ id, userId }) =>
        DeckModel.findOneAndDelete({ _id: id, userId: Number(userId) }).lean(),

    findOcclusionByUser: ({ userId }) =>
        OccModel.find({ userId: Number(userId) }).sort({ createdAt: -1 }).lean(),

    createOrAppendOcclusionMask: async ({ userId, occId = null, title, course, mask, imageUrl }) => {
        if (occId) {
            const update = { $push: { masks: mask } }
            if (typeof imageUrl === "string" && imageUrl.length > 0) {
                update.$set = { imageUrl }
            }
            return OccModel.findOneAndUpdate(
                { _id: occId, userId: Number(userId) },
                update,
                { returnDocument: "after" }
            ).lean()
        }
        return OccModel.create({
            userId: Number(userId),
            title: title || "Diagram Occlusion Study",
            course: course || "General",
            imageUrl: imageUrl || "",
            masks: [mask],
        })
    },

    saveOcclusionDiagram: async ({ userId, occId = null, title, course, imageUrl = "", masks = [] }) => {
        if (occId) {
            const patch = {}
            if (title !== undefined) patch.title = title
            if (course !== undefined) patch.course = course
            if (imageUrl !== undefined) patch.imageUrl = imageUrl
            if (Array.isArray(masks) && masks.length > 0) patch.masks = masks
            return OccModel.findOneAndUpdate(
                { _id: occId, userId: Number(userId) },
                { $set: patch },
                { returnDocument: "after" }
            ).lean()
        }
        return OccModel.create({
            userId: Number(userId),
            title: title || "Uploaded Study Diagram",
            course: course || "General",
            imageUrl,
            masks: Array.isArray(masks) ? masks : [],
        })
    },

    removeOcclusionMask: ({ occId, maskId, userId }) =>
        OccModel.findOneAndUpdate(
            { _id: occId, userId: Number(userId) },
            { $pull: { masks: { id: maskId } } },
            { returnDocument: "after" }
        ).lean(),
})

export const createFlashcardJobRepository = (JobModel = FlashcardJob) => ({
    create: async (payload) => {
        const doc = await JobModel.create(payload)
        return doc.toObject()
    },

    findByJobIdForUser: (jobId, userId) =>
        JobModel.findOne({ jobId, userId: Number(userId) }).lean(),

    updateByJobId: (jobId, patch) =>
        JobModel.findOneAndUpdate(
            { jobId },
            { $set: patch },
            { returnDocument: "after" }
        ).lean(),

    markCreditRefunded: (jobId) =>
        JobModel.findOneAndUpdate(
            { jobId, creditRefunded: false },
            { $set: { creditRefunded: true } },
            { returnDocument: "after" }
        ).lean(),
})

export const createQuizRepository = (QuizModel = Quiz) => ({
    create: (payload) => QuizModel.create(payload),

    findByUser: ({ userId, course = "All Courses" }) => {
        const filter = { userId: Number(userId) }
        if (course && course !== "All Courses") filter.course = course
        return QuizModel.find(filter).sort({ createdAt: -1 }).lean()
    },

    findOneOwned: ({ id, userId }) =>
        QuizModel.findOne({ _id: id, userId: Number(userId) }).lean(),

    saveAttempt: ({
        id,
        userId,
        lastScore,
        bestScore,
        attemptCount,
        attemptStatus = "attempted",
        lastAttempt,
    }) =>
        QuizModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            {
                $set: {
                    lastScore,
                    bestScore,
                    attemptCount,
                    attemptStatus,
                    lastAttempt,
                },
                $push: {
                    attempts: {
                        $each: [lastAttempt],
                        $position: 0,
                        $slice: 20,
                    },
                },
            },
            { returnDocument: "after" }
        ).lean(),

    resetAttempts: ({ id, userId }) =>
        QuizModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            {
                $set: {
                    attemptStatus: "unattempted",
                    attemptCount: 0,
                    lastScore: null,
                    bestScore: null,
                    lastAttempt: null,
                    attempts: [],
                },
            },
            { returnDocument: "after" }
        ).lean(),

    deleteOneOwned: ({ id, userId }) =>
        QuizModel.findOneAndDelete({ _id: id, userId: Number(userId) }).lean(),
})

export const flashcardRepository = createFlashcardRepository()
export const flashcardJobRepository = createFlashcardJobRepository()
export const quizRepository = createQuizRepository()
