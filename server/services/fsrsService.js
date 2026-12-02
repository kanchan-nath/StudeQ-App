import crypto from "crypto"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { flashcardRepository } from "../repositories/batch3.repository.js"
import { ApiError } from "../utils/Async.js"

/**
 * Parses [[cloze]] brackets server-side cleanly matching UI 4B builder.
 */
export const parseClozeBrackets = (template = "") => {
    const clozes = []
    const maskedText = String(template).replace(/\[\[(.*?)\]\]/g, (_, inner) => {
        const clean = inner.trim()
        if (clean) clozes.push(clean)
        return "[...]"
    })
    return { maskedText, clozes }
}

/**
 * Pure FSRS / SM-2 interval, easeFactor, stability, retrievability, and dueAt calculation.
 */
export const scheduleFsrsCard = (card, rating, now = new Date()) => {
    const base = now instanceof Date ? now : new Date(now)
    const interval = Number(card?.intervalDays || 0)
    const ease = Number(card?.easeFactor || 2.5)
    const reps = Number(card?.reps || 0)
    const lapses = Number(card?.lapses || 0)

    let nextIntervalDays
    let nextEase = ease
    let nextReps = reps
    let nextLapses = lapses

    switch (rating) {
        case "again":
            nextIntervalDays = 0
            nextEase = Math.max(1.3, Number((ease - 0.2).toFixed(2)))
            nextReps = 0
            nextLapses = lapses + 1
            break
        case "hard":
            nextIntervalDays = reps === 0 ? 1 : Math.max(1, Math.round(interval * 1.2))
            nextEase = Math.max(1.3, Number((ease - 0.15).toFixed(2)))
            nextReps = reps + 1
            break
        case "good":
            nextIntervalDays = reps === 0 ? 1 : reps === 1 ? 4 : Math.max(2, Math.round(interval * ease))
            nextReps = reps + 1
            break
        case "easy":
            nextIntervalDays = reps === 0 ? 4 : Math.max(5, Math.round(interval * ease * 1.3))
            nextEase = Math.min(3.5, Number((ease + 0.15).toFixed(2)))
            nextReps = reps + 1
            break
        default:
            throw new ApiError(400, `Unsupported FSRS rating: ${String(rating)}`)
    }

    const dueMs =
        nextIntervalDays === 0
            ? base.getTime() + 10 * 60 * 1000
            : base.getTime() + nextIntervalDays * 24 * 60 * 60 * 1000

    const retrievability =
        nextIntervalDays === 0
            ? 0.52
            : Number(Math.min(0.99, Math.max(0.7, 0.9 + (nextEase - 2.5) * 0.05)).toFixed(2))

    return {
        ...card,
        intervalDays: nextIntervalDays,
        easeFactor: nextEase,
        stability: Math.max(1, Number((nextIntervalDays || 0.5).toFixed(2))),
        reps: nextReps,
        lapses: nextLapses,
        retrievability,
        lastRating: rating,
        dueAt: new Date(dueMs),
        dueNow: rating === "again",
    }
}

export const formatDeckCsv = (deck) => {
    const escapeCsv = (val = "") => `"${String(val).replace(/"/g, "\"\"")}"`
    const rows = ["Front,Back,Topic,Type"]
    for (const c of deck.cards || []) {
        rows.push([escapeCsv(c.front), escapeCsv(c.back), escapeCsv(c.topic), escapeCsv(c.cardType)].join(","))
    }
    return rows.join("\n")
}

export const createFsrsService = ({
    repo = flashcardRepository,
    llm = defaultLlmRouter,
    cache = defaultRedisAdapter,
} = {}) => {
    const listDecks = async ({ userId, course = "All Courses" }) => {
        const decks = await repo.findDecksByUser({ userId, course })
        const totalDueCards = decks.reduce((s, d) => s + Number(d.dueCount || 0), 0)
        return { decks, totalDueCards }
    }

    const getDeck = async ({ id, userId }) => {
        const deck = await repo.findDeckOwned({ id, userId })
        if (!deck) throw new ApiError(404, "Flashcard deck not found")
        return deck
    }

    const createManualDeck = async ({ userId, title, course, cards }) => {
        const normalized = cards.map((c) => {
            if (c.clozeTemplate) {
                const { maskedText, clozes } = parseClozeBrackets(c.clozeTemplate)
                return {
                    id: `fc-${crypto.randomUUID().slice(0, 8)}`,
                    front: c.front || maskedText,
                    back: c.back || clozes.join(" · ") || "Complete cloze deletion",
                    clozeTemplate: c.clozeTemplate,
                    cardType: "cloze",
                    topic: c.topic || "Cloze Recall",
                    dueNow: true,
                }
            }
            return {
                id: `fc-${crypto.randomUUID().slice(0, 8)}`,
                front: c.front || "Untitled prompt",
                back: c.back || "Untitled answer",
                cardType: "standard",
                topic: c.topic || "General",
                dueNow: true,
            }
        })

        const created = await repo.createDeck({
            userId: Number(userId),
            title,
            course: course && course !== "All Courses" ? course : "Organic Chemistry II",
            dueCount: normalized.length,
            retention: 95,
            cards: normalized,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return created
    }

    const generateAiDeck = async ({ userId, title, topic, course, count = 5 }) => {
        const aiRes = await llm.complete({
            systemPrompt: `Generate ${count} high-yield FSRS flashcards. Return ONLY JSON: { "title": "Deck Title", "cards": [ { "front": "Question", "back": "Concise Answer", "topic": "Subtopic" } ] }`,
            untrustedContext: topic,
            userPrompt: `Create ${count} active recall cards for course "${course}".`,
            expectJson: true,
        })

        const payload = aiRes?.data || {}
        const cards = Array.isArray(payload.cards) && payload.cards.length
            ? payload.cards
            : [{ front: `Core mechanism of ${topic.slice(0, 50)}?`, back: "Review notes summary", topic: "Core" }]

        return createManualDeck({
            userId,
            title: title || payload.title || `${topic.slice(0, 40)} FSRS Deck`,
            course,
            cards,
        })
    }

    const reviewCard = async ({ deckId, cardId, userId, rating, now = new Date() }) => {
        const deck = await getDeck({ id: deckId, userId })
        let updatedCard = null
        const nextCards = (deck.cards || []).map((c) => {
            if (c.id !== cardId) return c
            updatedCard = scheduleFsrsCard(c, rating, now)
            return updatedCard
        })

        if (!updatedCard) {
            throw new ApiError(404, "Flashcard not found in deck")
        }

        const dueCount = nextCards.filter((c) => c.dueNow !== false).length
        const avgRet = Math.round(
            (nextCards.reduce((s, c) => s + Number(c.retrievability || 0.9), 0) / nextCards.length) * 100
        )

        const saved = await repo.saveDeckCards({
            id: deckId,
            userId,
            cards: nextCards,
            dueCount,
            retention: avgRet,
        })

        await cache.delByPrefix(`dash:${userId}:`)
        return { deck: saved, card: updatedCard }
    }

    const deleteDeck = async ({ id, userId }) => {
        const deleted = await repo.deleteDeckOwned({ id, userId })
        if (!deleted) throw new ApiError(404, "Flashcard deck not found")
        await cache.delByPrefix(`dash:${userId}:`)
        return deleted
    }

    const listOcclusion = ({ userId }) => repo.findOcclusionByUser({ userId })

    const addOcclusionMask = async ({ userId, occId = null, title, course, mask }) => {
        const cleanMask = {
            id: `m-${crypto.randomUUID().slice(0, 8)}`,
            ...mask,
        }
        const saved = await repo.createOrAppendOcclusionMask({
            userId,
            occId,
            title,
            course,
            mask: cleanMask,
        })
        if (!saved) throw new ApiError(404, "Occlusion diagram not found")
        return saved
    }

    return {
        listDecks,
        getDeck,
        createManualDeck,
        generateAiDeck,
        reviewCard,
        deleteDeck,
        listOcclusion,
        addOcclusionMask,
    }
}

const defaultFsrsService = createFsrsService()
export default defaultFsrsService
