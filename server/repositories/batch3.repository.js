import { FlashcardDeck, OcclusionDeck } from "../models/flashcard.model.js"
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

    deleteDeckOwned: ({ id, userId }) =>
        DeckModel.findOneAndDelete({ _id: id, userId: Number(userId) }).lean(),

    findOcclusionByUser: ({ userId }) =>
        OccModel.find({ userId: Number(userId) }).sort({ createdAt: -1 }).lean(),

    createOrAppendOcclusionMask: async ({ userId, occId = null, title, course, mask }) => {
        if (occId) {
            return OccModel.findOneAndUpdate(
                { _id: occId, userId: Number(userId) },
                { $push: { masks: mask } },
                { returnDocument: "after" }
            ).lean()
        }
        return OccModel.create({
            userId: Number(userId),
            title: title || "Diagram Occlusion Study",
            course: course || "Organic Chemistry II",
            masks: [mask],
        })
    },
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

    saveAttempt: ({ id, userId, lastScore, lastAttempt }) =>
        QuizModel.findOneAndUpdate(
            { _id: id, userId: Number(userId) },
            { lastScore, lastAttempt },
            { returnDocument: "after" }
        ).lean(),

    deleteOneOwned: ({ id, userId }) =>
        QuizModel.findOneAndDelete({ _id: id, userId: Number(userId) }).lean(),
})

export const flashcardRepository = createFlashcardRepository()
export const quizRepository = createQuizRepository()
