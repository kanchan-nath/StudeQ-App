import test from "node:test"
import assert from "node:assert/strict"
import {
    parseClozeBrackets,
    scheduleFsrsCard,
    formatDeckCsv,
    parseDeckCsv,
    createFsrsService,
} from "../services/fsrsService.js"
import { createFlashcardsController } from "../controllers/flashcards.controller.js"

const createInMemoryRepo = () => {
    const decks = new Map()
    const occlusions = new Map()
    let seq = 1

    return {
        decks,
        occlusions,
        async findDecksByUser({ userId, course }) {
            return [...decks.values()].filter(
                (d) =>
                    Number(d.userId) === Number(userId) &&
                    (!course || course === "All Courses" || d.course === course)
            )
        },
        async findDeckOwned({ id, userId }) {
            const found = decks.get(String(id))
            if (!found || Number(found.userId) !== Number(userId)) return null
            return found
        },
        async createDeck(payload) {
            const id = `507f1f77bcf86cd7994390${String(seq++).padStart(2, "0")}`
            const doc = { _id: id, id, ...payload }
            decks.set(id, doc)
            return doc
        },
        async saveDeckCards({ id, userId, cards, dueCount, retention }) {
            const found = decks.get(String(id))
            if (!found || Number(found.userId) !== Number(userId)) return null
            const updated = { ...found, cards, dueCount, retention }
            decks.set(String(id), updated)
            return updated
        },
        async deleteDeckOwned({ id, userId }) {
            const found = decks.get(String(id))
            if (!found || Number(found.userId) !== Number(userId)) return null
            decks.delete(String(id))
            return found
        },
        async findOcclusionByUser({ userId }) {
            return [...occlusions.values()].filter((o) => Number(o.userId) === Number(userId))
        },
        async saveOcclusionDiagram({ userId, occId, title, course, imageUrl }) {
            const id = occId ? String(occId) : `507f1f77bcf86cd7994399${String(seq++).padStart(2, "0")}`
            const existing = occlusions.get(id)
            const doc = {
                _id: id,
                id,
                userId: Number(userId),
                title: title || existing?.title || "Study Diagram",
                course: course || existing?.course || "General",
                imageUrl,
                masks: existing?.masks || [],
            }
            occlusions.set(id, doc)
            return doc
        },
        async createOrAppendOcclusionMask({ userId, occId, title, course, imageUrl, mask }) {
            const id = occId ? String(occId) : `507f1f77bcf86cd7994399${String(seq++).padStart(2, "0")}`
            const existing = occlusions.get(id)
            const doc = {
                _id: id,
                id,
                userId: Number(userId),
                title: existing?.title || title || "Study Diagram",
                course: existing?.course || course || "General",
                imageUrl: imageUrl || existing?.imageUrl || "",
                masks: [...(existing?.masks || []), mask],
            }
            occlusions.set(id, doc)
            return doc
        },
        async removeOcclusionMask({ occId, maskId, userId }) {
            const existing = occlusions.get(String(occId))
            if (!existing || Number(existing.userId) !== Number(userId)) return null
            const updated = {
                ...existing,
                masks: existing.masks.filter((m) => m.id !== maskId),
            }
            occlusions.set(String(occId), updated)
            return updated
        },
    }
}

const noopCache = { delByPrefix: async () => {} }

test("parseClozeBrackets extracts hidden targets and masks text", () => {
    const out = parseClozeBrackets("SN2 uses [[backside attack]] causing [[Walden inversion]].")
    assert.equal(out.maskedText, "SN2 uses [...] causing [...].")
    assert.deepEqual(out.clozes, ["backside attack", "Walden inversion"])
})

test("scheduleFsrsCard progresses intervals for good/easy and resets lapses on again", () => {
    const now = new Date("2026-12-13T10:00:00Z")
    const baseCard = { intervalDays: 0, easeFactor: 2.5, reps: 0, lapses: 0 }

    const good1 = scheduleFsrsCard(baseCard, "good", now)
    assert.equal(good1.intervalDays, 1)
    assert.equal(good1.reps, 1)
    assert.equal(good1.dueNow, false)

    const good2 = scheduleFsrsCard(good1, "good", now)
    assert.equal(good2.intervalDays, 4)
    assert.equal(good2.reps, 2)

    const again = scheduleFsrsCard(good2, "again", now)
    assert.equal(again.intervalDays, 0)
    assert.equal(again.lapses, 1)
    assert.equal(again.dueNow, true)
    assert.ok(again.easeFactor < good2.easeFactor)
})

test("formatDeckCsv and parseDeckCsv round-trip quoted commas and hints", () => {
    const csv = formatDeckCsv({
        cards: [
            {
                front: 'What does "SN2" require?',
                back: "Primary substrate, strong nucleophile",
                topic: "Orgo",
                cardType: "standard",
                hint: "Think backside attack",
            },
            {
                front: "ATP stands for [[Adenosine Triphosphate]]",
                back: "Adenosine Triphosphate",
                topic: "Bio",
                cardType: "cloze",
                hint: "Cellular energy",
            },
        ],
    })
    const parsed = parseDeckCsv(csv)
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].front, 'What does "SN2" require?')
    assert.equal(parsed[0].back, "Primary substrate, strong nucleophile")
    assert.equal(parsed[0].hint, "Think backside attack")
    assert.equal(parsed[1].cardType, "cloze")
})

test("generateAiDeck caps large context to <= 12,000 chars and generates cloze + hints", async () => {
    const repo = createInMemoryRepo()
    let capturedPrompt = null
    const mockLlm = {
        async complete(args) {
            capturedPrompt = args
            return {
                data: {
                    title: "Photosynthesis Core",
                    cards: [
                        {
                            cardType: "cloze",
                            clozeTemplate: "Light reactions occur in the [[thylakoid membrane]].",
                            front: "Light reactions occur in the [...].",
                            back: "thylakoid membrane",
                            hint: "Stacked into grana",
                            topic: "Light Reactions",
                            citation: "[p. 1]",
                        },
                        {
                            cardType: "standard",
                            front: "What enzyme fixes CO2 in the Calvin cycle?",
                            back: "RuBisCO",
                            hint: "Most abundant enzyme on Earth",
                            topic: "Calvin Cycle",
                        },
                    ],
                },
            }
        },
    }

    const svc = createFsrsService({ repo, llm: mockLlm, cache: noopCache })
    const hugePaste = "Chloroplast electron transport chain details. ".repeat(600)
    const progressStages = []

    const deck = await svc.generateAiDeck({
        userId: 7,
        sourceType: "Paste",
        rawText: hugePaste,
        course: "Biology",
        cardStyle: "mixed",
        count: 10,
        onProgress: async (p) => progressStages.push(p.stage),
    })

    assert.ok(capturedPrompt.untrustedContext.length <= 12100)
    assert.equal(deck.sourceType, "Paste")
    assert.equal(deck.cards.length, 2)
    assert.equal(deck.cards[0].hint, "Stacked into grana")
    assert.equal(deck.cards[0].cardType, "cloze")
    assert.deepEqual(progressStages, ["generating", "saving"])
})

test("Card CRUD (addCard, updateCard, deleteCard) and Occlusion diagram/mask CRUD work cleanly", async () => {
    const repo = createInMemoryRepo()
    const svc = createFsrsService({ repo, cache: noopCache })

    const deck = await svc.createManualDeck({
        userId: 9,
        title: "JS Essentials",
        course: "CS",
        cards: [{ front: "What is a closure?", back: "Function + lexical scope", topic: "JS" }],
    })

    const added = await svc.addCard({
        deckId: deck.id,
        userId: 9,
        card: { front: "What does `Array.map` return?", back: "A new array", hint: "Immutable" },
    })
    assert.equal(added.deck.cards.length, 2)

    const updated = await svc.updateCard({
        deckId: deck.id,
        cardId: added.card.id,
        userId: 9,
        patch: { starred: true, hint: "Never mutates original" },
    })
    assert.equal(updated.card.starred, true)
    assert.equal(updated.card.hint, "Never mutates original")

    const afterDelete = await svc.deleteCard({
        deckId: deck.id,
        cardId: added.card.id,
        userId: 9,
    })
    assert.equal(afterDelete.cards.length, 1)

    const diag = await svc.saveOcclusionDiagram({
        userId: 9,
        title: "Heart Anatomy",
        course: "Anatomy",
        imageUrl: "data:image/png;base64,iVBORw0KGgo=",
    })
    assert.equal(diag.imageUrl, "data:image/png;base64,iVBORw0KGgo=")

    const withMask = await svc.addOcclusionMask({
        userId: 9,
        occId: diag.id,
        title: "Heart Anatomy",
        course: "Anatomy",
        mask: { label: "Left Ventricle", x: 30, y: 40, w: 20, h: 15 },
    })
    assert.equal(withMask.masks.length, 1)

    const afterRemove = await svc.removeOcclusionMask({
        userId: 9,
        occId: diag.id,
        maskId: withMask.masks[0].id,
    })
    assert.equal(afterRemove.masks.length, 0)
})

test("createFlashcardsController async 202 job persists Notification, emits Socket.IO, and fires Web Push", async () => {
    const jobs = new Map()
    const createdNotifs = []
    const emittedSockets = []
    const webPushes = []

    const mockFsrsSvc = {
        async generateAiDeck({ onProgress }) {
            if (onProgress) await onProgress({ stage: "generating", progress: 60, stageMeta: "Generating..." })
            return {
                _id: "507f1f77bcf86cd799439011",
                title: "Quantum Mechanics Deck",
                cards: [{ id: "c1", front: "Q1", back: "A1" }],
            }
        },
    }
    const mockJobRepo = {
        async create(doc) {
            jobs.set(doc.jobId, doc)
            return doc
        },
        async updateByJobId(jobId, patch) {
            const next = { ...(jobs.get(jobId) || {}), ...patch }
            jobs.set(jobId, next)
            return next
        },
        async markCreditRefunded() {
            return true
        },
    }
    const mockNotifRepo = {
        async create(doc) {
            const saved = { _id: "notif-1", ...doc }
            createdNotifs.push(saved)
            return saved
        },
    }

    const ctrl = createFlashcardsController({
        fsrsSvc: mockFsrsSvc,
        creditSvc: { refund: async () => {} },
        jobRepo: mockJobRepo,
        notifRepo: mockNotifRepo,
        webPush: async (payload) => webPushes.push(payload),
        socketEmitter: (_map, _io, userId, event, data) => emittedSockets.push({ userId, event, data }),
    })

    let statusCode = null
    let jsonBody = null
    let resolveRes
    const resSent = new Promise((r) => {
        resolveRes = r
    })
    const req = {
        user: { id: 42 },
        body: { sourceType: "Topic", topic: "Quantum Mechanics", count: 5, cardStyle: "mixed" },
        app: {
            get: (k) => (k === "io" ? { to: () => {} } : k === "userSocketMap" ? new Map() : null),
        },
    }
    const res = {
        status(code) {
            statusCode = code
            return this
        },
        json(body) {
            jsonBody = body
            resolveRes()
            return this
        },
    }

    ctrl.generateAiDeck(req, res, (err) => {
        if (err) throw err
    })
    await resSent

    assert.equal(statusCode, 202)
    assert.equal(jsonBody.data.status, "queued")
    assert.ok(jsonBody.data.jobId.startsWith("fcjob-"))

    // Wait for setImmediate background job to finish
    await new Promise((r) => setTimeout(r, 40))

    assert.equal(createdNotifs.length, 1)
    assert.equal(createdNotifs[0].type, "flashcard_completed")
    assert.equal(createdNotifs[0].link, "/flashcards/507f1f77bcf86cd799439011/study")
    assert.ok(emittedSockets.some((e) => e.event === "flashcard:completed"))
    assert.ok(emittedSockets.some((e) => e.event === "notification:new"))
    assert.equal(webPushes.length, 1)
})

test("createFlashcardsController refunds credit and emits failure notification when background job fails", async () => {
    const refunded = []
    const createdNotifs = []
    const emittedSockets = []

    const ctrl = createFlashcardsController({
        fsrsSvc: {
            async generateAiDeck() {
                throw new Error("Simulated LLM timeout")
            },
        },
        creditSvc: {
            async refund(args) {
                refunded.push(args)
            },
        },
        jobRepo: {
            async create(doc) {
                return doc
            },
            async updateByJobId() {
                return {}
            },
            async markCreditRefunded() {
                return { creditRefunded: true }
            },
        },
        notifRepo: {
            async create(doc) {
                createdNotifs.push(doc)
                return { _id: "notif-fail", ...doc }
            },
        },
        webPush: async () => {},
        socketEmitter: (_m, _io, userId, event, data) => emittedSockets.push({ userId, event, data }),
    })

    let statusCode = null
    let resolveRes
    const resSent = new Promise((r) => {
        resolveRes = r
    })
    const req = {
        user: { id: 99 },
        creditReceipt: { source: "daily", amount: 1 },
        body: { sourceType: "Topic", topic: "Thermodynamics", count: 5 },
        app: {
            get: (k) => (k === "io" ? {} : k === "userSocketMap" ? new Map() : null),
        },
    }
    const res = {
        status(code) {
            statusCode = code
            return this
        },
        json() {
            resolveRes()
            return this
        },
    }

    ctrl.generateAiDeck(req, res, (err) => {
        if (err) throw err
    })
    await resSent
    assert.equal(statusCode, 202)

    await new Promise((r) => setTimeout(r, 40))

    assert.equal(refunded.length, 1)
    assert.equal(refunded[0].userId, 99)
    assert.equal(createdNotifs.length, 1)
    assert.equal(createdNotifs[0].type, "flashcard_failed")
    assert.ok(emittedSockets.some((e) => e.event === "flashcard:failed"))
})
