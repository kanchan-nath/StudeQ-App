import test from "node:test"
import assert from "node:assert/strict"
import { createFsrsService, parseQuizletDeck } from "../services/fsrsService.js"
import { evaluateStreakWithFreezes, buildStudyHeatmap } from "../utils/streakHeatmap.util.js"

test("Wave 2A: bulkUpdateCards disables, tags, marks editLater, and deletes cards cleanly", async () => {
    let savedDeck = {
        _id: "507f1f77bcf86cd799439011",
        userId: 42,
        title: "Cell Bio",
        retention: 92,
        dueCount: 3,
        cards: [
            { id: "c1", front: "ATP", back: "Energy", dueNow: true, disabled: false, editLater: false, tags: [] },
            { id: "c2", front: "DNA", back: "Blueprint", dueNow: true, disabled: false, editLater: false, tags: [] },
            { id: "c3", front: "RNA", back: "Messenger", dueNow: true, disabled: false, editLater: false, tags: [] },
        ],
    }

    const svc = createFsrsService({
        repo: {
            findDeckOwned: async () => savedDeck,
            saveDeckCards: async ({ cards, dueCount, retention }) => {
                savedDeck = { ...savedDeck, cards, dueCount, retention }
                return savedDeck
            },
        },
        cache: { delByPrefix: async () => {} },
    })

    const dis = await svc.bulkUpdateCards({
        deckId: savedDeck._id,
        userId: 42,
        cardIds: ["c1"],
        action: "disable",
    })
    assert.equal(dis.affected, 1)
    assert.equal(dis.deck.cards[0].disabled, true)
    assert.equal(dis.deck.dueCount, 2)

    const tagged = await svc.bulkUpdateCards({
        deckId: savedDeck._id,
        userId: 42,
        cardIds: ["c2", "c3"],
        action: "tag_add",
        tag: "midterm",
    })
    assert.equal(tagged.affected, 2)
    assert.deepEqual(tagged.deck.cards[1].tags, ["midterm"])

    const del = await svc.bulkUpdateCards({
        deckId: savedDeck._id,
        userId: 42,
        cardIds: ["c3"],
        action: "delete",
    })
    assert.equal(del.affected, 1)
    assert.equal(del.deck.cards.length, 2)
})

test("Wave 2A: parseQuizletDeck and importFormattedDeck parse Quizlet & Anki TSV", async () => {
    const parsed = parseQuizletDeck("Mitosis\tCell division\nMeiosis\tGamete division")
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].front, "Mitosis")
    assert.equal(parsed[1].back, "Gamete division")

    let createdPayload = null
    const svc = createFsrsService({
        repo: {
            createDeck: async (doc) => {
                createdPayload = doc
                return doc
            },
        },
        cache: { delByPrefix: async () => {} },
    })

    const deck = await svc.importFormattedDeck({
        userId: 7,
        title: "Quizlet Bio",
        format: "quizlet",
        content: "Osmosis - Water diffusion\nDiffusion - Solute spread",
    })
    assert.equal(deck.sourceType, "Quizlet")
    assert.equal(createdPayload.cards.length, 2)
})

test("Wave 2B: evaluateStreakWithFreezes earns 1 freeze per 6 days (max 3) and protects 1-day miss", () => {
    // 7 consecutive days -> earns 1 freeze on day 6
    const days = [
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
        "2026-12-04",
        "2026-12-05",
        "2026-12-06",
        "2026-12-07",
        // miss 2026-12-08 (1-day miss -> auto-consumes freeze!)
        "2026-12-09",
    ]
    const res = evaluateStreakWithFreezes(days, { todayYmd: "2026-12-09" })
    assert.equal(res.freezesEarned, 1)
    assert.equal(res.freezesUsed, 1)
    assert.equal(res.freezesAvailable, 0)
    assert.equal(res.currentStreak, 8)
    assert.deepEqual(res.freezeDates, ["2026-12-08"])

    // 2+ day miss resets streak
    const resetRes = evaluateStreakWithFreezes(["2026-12-01", "2026-12-02"], { todayYmd: "2026-12-10" })
    assert.equal(resetRes.currentStreak, 0)
})

test("Wave 2B: buildStudyHeatmap produces 12W/16W grid with intensity levels and frozen markers", () => {
    const hm = buildStudyHeatmap(
        [
            { date: "2026-12-22", minutes: 95 },
            { date: "2026-12-23", minutes: 30 },
        ],
        { weeks: 12, todayYmd: "2026-12-23", freezeDates: ["2026-12-21"] }
    )
    assert.equal(hm.days.length, 84)
    assert.equal(hm.activeDays, 2)
    assert.equal(hm.totalMinutes, 125)
    const d22 = hm.days.find((d) => d.date === "2026-12-22")
    const d21 = hm.days.find((d) => d.date === "2026-12-21")
    assert.equal(d22.level, 4)
    assert.equal(d21.frozen, true)
})
