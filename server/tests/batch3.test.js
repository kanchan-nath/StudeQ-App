import { jest } from "@jest/globals"
import express from "express"
import request from "supertest"
import mongoose from "mongoose"
import { MongoMemoryServer } from "mongodb-memory-server"

process.env.NODE_ENV = "test"

const { FlashcardDeck, OcclusionDeck } = await import("../models/flashcard.model.js")
const { Quiz } = await import("../models/quiz.model.js")
const { createFlashcardRepository, createQuizRepository } = await import("../repositories/batch3.repository.js")
const { createCreditService } = await import("../services/creditService.js")
const {
    createFsrsService,
    parseClozeBrackets,
    scheduleFsrsCard,
    formatDeckCsv,
} = await import("../services/fsrsService.js")
const { createQuizService, gradeQuizSubmission } = await import("../services/quizService.js")
const { createFlashcardsController } = await import("../controllers/flashcards.controller.js")
const { createQuizzesController } = await import("../controllers/quizzes.controller.js")
const { requireCredits } = await import("../middlewares/requireCredits.middleware.js")
const { createApp } = await import("../app.js")

function makeMemoryCache() {
    const store = new Map()
    return {
        store,
        get: async (k) => (store.has(k) ? String(store.get(k)) : null),
        set: async (k, v) => { store.set(k, String(v)); return true },
        del: async (...keys) => keys.filter((k) => store.delete(k)).length,
        delByPrefix: async () => 0,
        consumeCreditsAtomic: async ({ dailyKey, dailyLimit, cost, bonusAvail }) => {
            const used = Number(store.get(dailyKey) || 0)
            const remDaily = Math.max(0, dailyLimit - used)
            if (remDaily + bonusAvail < cost) {
                return { ok: false, remainingDaily: remDaily, remainingBonus: bonusAvail, spentDaily: 0, spentBonus: 0 }
            }
            const spentDaily = Math.min(remDaily, cost)
            const spentBonus = cost - spentDaily
            if (spentDaily > 0) store.set(dailyKey, String(used + spentDaily))
            return { ok: true, remainingDaily: remDaily - spentDaily, remainingBonus: bonusAvail - spentBonus, spentDaily, spentBonus }
        },
    }
}

describe("Batch 3: FSRS Flashcards, Cloze, Image Occlusion & Adaptive Quiz Remediation", () => {
    let mongoServer

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create()
        await mongoose.connect(mongoServer.getUri())
    })

    afterEach(async () => {
        await Promise.all([FlashcardDeck.deleteMany({}), OcclusionDeck.deleteMany({}), Quiz.deleteMany({})])
    })

    afterAll(async () => {
        await mongoose.disconnect()
        if (mongoServer) await mongoServer.stop()
    })

    const buildApp = () => {
        const cache = makeMemoryCache()
        const creditSvc = createCreditService({ cache, db: null })
        const fcRepo = createFlashcardRepository(FlashcardDeck, OcclusionDeck)
        const quizRepo = createQuizRepository(Quiz)
        const llm = {
            complete: jest.fn(async () => ({
                data: {
                    title: "SN1/SN2 Bloom Quiz",
                    questions: [
                        {
                            topic: "SN2 Kinetics",
                            bloomLevel: "Apply",
                            prompt: "Doubling [NaCN] doubles SN2 rate?",
                            options: ["Yes", "No"],
                            correctOption: 0,
                            explanation: "First-order in nucleophile.",
                            citation: "Ch7 [p. 14]",
                        },
                        {
                            topic: "Solvent Effects",
                            bloomLevel: "Analyze",
                            prompt: "Fastest SN2 solvent?",
                            options: ["Water", "DMSO"],
                            correctOption: 1,
                            explanation: "Polar aprotic leaves nucleophile unsolvated.",
                            citation: "Ch7 [p. 19]",
                        },
                    ],
                },
            })),
        }

        const fsrsSvc = createFsrsService({ repo: fcRepo, llm, cache })
        const quizSvc = createQuizService({ repo: quizRepo, llm, fsrsSvc, cache })
        const fcCtrl = createFlashcardsController({ fsrsSvc, creditSvc })
        const qCtrl = createQuizzesController({ quizSvc, creditSvc })

        const fakeAuth = (req, _res, next) => {
            req.user = { id: Number(req.header("x-test-user-id") || 1), planId: "free", bonusCredits: 5 }
            next()
        }

        return createApp({
            mountDefaults: false,
            mountFeatureRoutes: (ex) => {
                const r = express.Router()
                r.use(fakeAuth)
                r.get("/flashcards", fcCtrl.listDecks)
                r.post("/flashcards", fcCtrl.createManualDeck)
                r.post("/flashcards/occlusion", fcCtrl.addOcclusionMask)
                r.post("/flashcards/occlusion/:occId/masks", fcCtrl.addOcclusionMask)
                r.get("/flashcards/occlusion", fcCtrl.listOcclusion)
                r.get("/flashcards/:id", fcCtrl.getDeck)
                r.post("/flashcards/:id/cards/:cardId/review", fcCtrl.reviewCard)
                r.get("/flashcards/:id/export.csv", fcCtrl.exportCsv)

                r.get("/quizzes", qCtrl.listQuizzes)
                r.post("/quizzes/generate", requireCredits(2, "quiz", creditSvc), qCtrl.generateQuiz)
                r.get("/quizzes/:id", qCtrl.getQuiz)
                r.post("/quizzes/:id/submit", qCtrl.submitQuiz)
                r.post("/quizzes/:id/remediate", qCtrl.remediateMissed)
                ex.use("/api", r)
            },
        })
    }

    test("Pure unit checks: Cloze parser, FSRS Good vs Again progression, CSV exporter & Quiz grader", () => {
        const cloze = parseClozeBrackets("SN2 uses [[backside]] attack in [[DMSO]].")
        expect(cloze).toEqual({ maskedText: "SN2 uses [...] attack in [...].", clozes: ["backside", "DMSO"] })

        const card0 = { id: "c1", intervalDays: 0, easeFactor: 2.5, reps: 0, lapses: 0 }
        const g1 = scheduleFsrsCard(card0, "good")
        expect(g1.intervalDays).toBe(1)
        const g2 = scheduleFsrsCard(g1, "good")
        expect(g2.intervalDays).toBe(4)
        const ag = scheduleFsrsCard(g2, "again")
        expect(ag.intervalDays).toBe(0)
        expect(ag.lapses).toBe(1)
        expect(ag.dueNow).toBe(true)

        const csv = formatDeckCsv({ cards: [{ front: "A, \"B\"", back: "C", topic: "T", cardType: "standard" }] })
        expect(csv).toContain("\"A, \"\"B\"\"\",\"C\",\"T\",\"standard\"")

        const graded = gradeQuizSubmission(
            [{ id: "q1", topic: "A", correctOption: 0 }, { id: "q2", topic: "B", correctOption: 1 }],
            { q1: 0, q2: 0 }
        )
        expect(graded.percentage).toBe(50)
        expect(graded.weakTopics[0].topic).toBe("B")
    })

    test("4A/4B/4C/4D Cloze Deck -> FSRS Card Grading -> CSV Export -> Image Occlusion Masks", async () => {
        const app = buildApp()

        const deckRes = await request(app).post("/api/flashcards").send({
            title: "SN2 Mechanisms",
            course: "Organic Chemistry II",
            cards: [{ clozeTemplate: "SN2 gives [[100% Walden inversion]]" }],
        })
        expect(deckRes.status).toBe(201)
        const deck = deckRes.body.data
        expect(deck.dueCount).toBe(1)
        expect(deck.cards[0].front).toBe("SN2 gives [...]")

        const review = await request(app)
            .post(`/api/flashcards/${deck._id}/cards/${deck.cards[0].id}/review`)
            .send({ rating: "good" })
        expect(review.status).toBe(200)
        expect(review.body.data.deck.dueCount).toBe(0)
        expect(review.body.data.card.intervalDays).toBe(1)

        const csvRes = await request(app).get(`/api/flashcards/${deck._id}/export.csv`)
        expect(csvRes.status).toBe(200)
        expect(csvRes.text).toContain("SN2 gives [...]")

        // Image Occlusion 4D
        const occ1 = await request(app).post("/api/flashcards/occlusion").send({
            title: "Orbital Diagram",
            label: "Nucleophile (HOMO)",
            x: 12,
            y: 38,
            w: 22,
            h: 18,
        })
        expect(occ1.status).toBe(201)
        const occ2 = await request(app)
            .post(`/api/flashcards/occlusion/${occ1.body.data._id}/masks`)
            .send({ label: "Leaving Group", x: 70, y: 40, w: 20, h: 18 })
        expect(occ2.status).toBe(201)
        expect(occ2.body.data.masks).toHaveLength(2)
    })

    test("5A/5B/5C Adaptive Quiz -> Submit Diagnostics -> Create Weak-Topic Remediation Deck", async () => {
        const app = buildApp()

        const gen = await request(app).post("/api/quizzes/generate").send({
            topic: "SN1 and SN2 Reactivity",
            course: "Organic Chemistry II",
            bloomLevel: "Apply",
            questionCount: 2,
        })
        expect(gen.status).toBe(201)
        const quiz = gen.body.data
        expect(quiz.questions).toHaveLength(2)

        // IDOR check: user 2 cannot view user 1's quiz
        const idor = await request(app).get(`/api/quizzes/${quiz._id}`).set("x-test-user-id", "2")
        expect(idor.status).toBe(404)

        // Answer Q1 right, Q2 wrong -> 50%, Solvent Effects flagged weak
        const submit = await request(app).post(`/api/quizzes/${quiz._id}/submit`).send({
            answers: {
                [quiz.questions[0].id]: 0,
                [quiz.questions[1].id]: 0,
            },
        })
        expect(submit.status).toBe(200)
        expect(submit.body.data.diagnostics.percentage).toBe(50)
        expect(submit.body.data.diagnostics.weakTopics.map((w) => w.topic)).toContain("Solvent Effects")

        // One-click "Drill Weak Topics in FSRS" creates deck from missed questions only!
        const rem = await request(app).post(`/api/quizzes/${quiz._id}/remediate`)
        expect(rem.status).toBe(201)
        expect(rem.body.data.title).toContain("Remediation:")
        expect(rem.body.data.cards).toHaveLength(1)
        expect(rem.body.data.cards[0].topic).toBe("Solvent Effects")
    })
})
