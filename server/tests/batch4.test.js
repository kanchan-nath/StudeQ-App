import { jest } from "@jest/globals"
import express from "express"
import request from "supertest"
import mongoose from "mongoose"
import { MongoMemoryServer } from "mongodb-memory-server"

process.env.NODE_ENV = "test"

const { TimetableEvent, ExamPlan, DoiRecord, RoomTranscript } = await import("../models/planning.model.js")
const { FlashcardDeck } = await import("../models/flashcard.model.js")
const { Quiz } = await import("../models/quiz.model.js")
const { createPlanningRepository, createRoomRepository } = await import("../repositories/batch4.repository.js")
const { createFlashcardRepository, createQuizRepository } = await import("../repositories/batch3.repository.js")
const { createCreditService } = await import("../services/creditService.js")
const {
    createPlanningService,
    buildIcsContent,
    computeExamReadiness,
    buildExamDaySchedule,
} = await import("../services/planningService.js")
const { createRealtimeRoomService } = await import("../services/realtimeRoomService.js")
const { createPlanningController } = await import("../controllers/planning.controller.js")
const { createRoomsController } = await import("../controllers/rooms.controller.js")
const { requireCredits } = await import("../middlewares/requireCredits.middleware.js")
const { createApp } = await import("../app.js")

function makeMemoryCache() {
    const store = new Map()
    return {
        store,
        get: async (k) => (store.has(k) ? String(store.get(k)) : null),
        set: async (k, v) => { store.set(k, String(v)); return true },
        getJson: async (k) => {
            if (!store.has(k)) return null
            try { return JSON.parse(store.get(k)) } catch { return null }
        },
        setJson: async (k, v) => { store.set(k, JSON.stringify(v)); return true },
        del: async (...keys) => keys.filter((k) => store.delete(k)).length,
        delByPrefix: async (prefix) => {
            let count = 0
            for (const key of store.keys()) {
                if (key.startsWith(prefix)) { store.delete(key); count += 1 }
            }
            return count
        },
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

describe("Batch 4: Study Timetable, Exam Planner, Crossref DOI & Collaborative Rooms", () => {
    let mongoServer

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create()
        await mongoose.connect(mongoServer.getUri())
    })

    afterEach(async () => {
        await Promise.all([
            TimetableEvent.deleteMany({}),
            ExamPlan.deleteMany({}),
            DoiRecord.deleteMany({}),
            RoomTranscript.deleteMany({}),
            FlashcardDeck.deleteMany({}),
            Quiz.deleteMany({}),
        ])
    })

    afterAll(async () => {
        await mongoose.disconnect()
        await mongoServer.stop()
    })

    function buildTestEnv({ userBonus = 0, doiResults = null } = {}) {
        const cache = makeMemoryCache()
        const prismaUsers = new Map([
            [1, { id: 1, name: "Kanchan", email: "k@studeq.in", bonusCredits: userBonus, planTier: "FREE", totalXp: 850, streak: 7 }],
            [2, { id: 2, name: "Aarav", email: "a@studeq.in", bonusCredits: 5, planTier: "PRO", totalXp: 400, streak: 3 }],
            [3, { id: 3, name: "Outsider", email: "o@studeq.in", bonusCredits: 0, planTier: "FREE", totalXp: 100, streak: 1 }],
        ])

        const mockPrisma = {
            user: {
                findUnique: async ({ where }) => prismaUsers.get(where.id) || null,
                update: async ({ where, data }) => {
                    const u = prismaUsers.get(where.id)
                    if (!u) return null
                    if (typeof data.bonusCredits?.decrement === "number") u.bonusCredits -= data.bonusCredits.decrement
                    if (typeof data.bonusCredits?.increment === "number") u.bonusCredits += data.bonusCredits.increment
                    return u
                },
            },
            creditTransaction: { create: async () => ({ id: 1 }) },
        }

        const doiLookup = jest.fn(async (q) =>
            doiResults || [
                {
                    doi: "10.1021/jacs.4c01234",
                    title: `Stereoselective Catalysis Study (${q})`,
                    journal: "J. Am. Chem. Soc.",
                    year: 2025,
                    citationsCount: 42,
                },
            ]
        )

        const creditSvc = createCreditService({ db: mockPrisma, cache })
        const planRepo = createPlanningRepository()
        const roomRepo = createRoomRepository()
        const fcRepo = createFlashcardRepository()
        const quizRepo = createQuizRepository()

        const planSvc = createPlanningService({ planRepo, fcRepo, quizRepo, doiLookup, cache })
        const roomSvc = createRealtimeRoomService({ repo: roomRepo, cache })

        const planCtrl = createPlanningController({ planSvc, creditSvc })
        const roomCtrl = createRoomsController({ roomSvc })
        const creditGate = requireCredits(3, "exam_plan", creditSvc)

        const app = createApp({
            mountDefaults: false,
            rawWebhookRouter: null,
            mountFeatureRoutes: (instance) => {
                const asUser = (req, _res, next) => {
                    const uid = Number(req.headers["x-user-id"] || 1)
                    req.user = prismaUsers.get(uid) || prismaUsers.get(1)
                    next()
                }

                const pr = express.Router()
                pr.get("/timetable", asUser, planCtrl.listTimetable)
                pr.post("/timetable", asUser, planCtrl.addTimetableBlock)
                pr.get("/timetable/export.ics", asUser, planCtrl.exportIcs)
                pr.delete("/timetable/:id", asUser, planCtrl.deleteTimetableBlock)
                pr.get("/exam-plan", asUser, planCtrl.getExamPlan)
                pr.post("/exam-plan/tasks", asUser, planCtrl.addExamTask)
                pr.patch("/exam-plan/tasks/:taskId", asUser, planCtrl.toggleExamTask)
                pr.post("/exam-plan/generate", asUser, creditGate, planCtrl.generateExamPlan)
                pr.get("/analytics", asUser, planCtrl.getAnalytics)
                pr.get("/analytics/doi", asUser, planCtrl.searchDois)
                pr.post("/analytics/doi/pin", asUser, planCtrl.togglePinDoi)
                instance.use("/api", pr)

                const rr = express.Router()
                rr.get("/", asUser, roomCtrl.listRooms)
                rr.post("/", asUser, roomCtrl.createRoom)
                rr.post("/join", asUser, roomCtrl.joinRoom)
                rr.get("/:roomId", asUser, roomCtrl.getRoomDetail)
                rr.post("/:roomId/messages", asUser, roomCtrl.postMessage)
                rr.post("/:roomId/timer", asUser, roomCtrl.syncTimer)
                rr.post("/:roomId/battle/answer", asUser, roomCtrl.submitBattleAnswer)
                rr.get("/:roomId/battle/leaderboard", asUser, roomCtrl.getLeaderboard)
                instance.use("/api/rooms", rr)
                instance.use("/api/study-room", rr)
            },
        })

        return { app, cache, doiLookup, fcRepo, quizRepo }
    }

    test("Unit: buildIcsContent, computeExamReadiness & buildExamDaySchedule deterministic formatting", () => {
        const ics = buildIcsContent([
            {
                _id: "ev1",
                title: "SN1, SN2 Review; Ch 4",
                course: "Organic Chem",
                startIso: "2026-12-10T09:00:00Z",
                endIso: "2026-12-10T09:50:00Z",
                location: "Studio A",
            },
        ])
        expect(ics).toContain("BEGIN:VCALENDAR")
        expect(ics).toContain("SUMMARY:SN1\\, SN2 Review\\; Ch 4 (Organic Chem)")
        expect(ics).toContain("LOCATION:Studio A")
        expect(ics).toContain("END:VCALENDAR")

        expect(computeExamReadiness([], 2)).toBe(45)
        expect(computeExamReadiness([{ done: true, weight: 3 }, { done: false, weight: 1 }], 5)).toBe(75)
        expect(computeExamReadiness([{ done: false, weight: 1 }], 1)).toBe(12)

        const days = buildExamDaySchedule(["SN1", "E2", "Stereochemistry"], 3, 2.5)
        expect(days).toHaveLength(3)
        expect(days[2].focusMode).toBe("Timed Mock & Weak Topics")
        expect(days[0].allocatedHours).toBe(2.5)
    })

    test("Timetable: creates, lists, exports cached RFC 5545 .ics, invalidates cache on delete & validates ObjectId", async () => {
        const { app, cache } = buildTestEnv()

        const created = await request(app)
            .post("/api/timetable")
            .send({
                title: "E2 Elimination Practice",
                course: "Organic Chemistry II",
                day: "Tue",
                time: "14:00",
                durationMin: 60,
                startIso: "2026-12-15T14:00:00Z",
            })
            .expect(201)

        const eventId = created.body.data._id
        expect(created.body.data.title).toBe("E2 Elimination Practice")

        const list = await request(app).get("/api/timetable").expect(200)
        expect(list.body.data).toHaveLength(1)

        const ics1 = await request(app).get("/api/timetable/export.ics").expect(200)
        expect(ics1.headers["content-type"]).toContain("text/calendar")
        expect(ics1.text).toContain("E2 Elimination Practice")
        expect(cache.store.has("timetable:1:ics")).toBe(true)

        await request(app).delete("/api/timetable/not-an-id").expect(400)
        await request(app).delete(`/api/timetable/${eventId}`).set("x-user-id", "2").expect(404)
        await request(app).delete(`/api/timetable/${eventId}`).expect(200)

        expect(cache.store.has("timetable:1:ics")).toBe(false)
    })

    test("Exam Plan: task CRUD, toggle readiness recalculation & AI day schedule generation with credit gate", async () => {
        const { app } = buildTestEnv()

        const initial = await request(app).get("/api/exam-plan").expect(200)
        expect(initial.body.data.readiness).toBe(68)

        const added = await request(app)
            .post("/api/exam-plan/tasks")
            .send({ title: "Complete Chirality Drill", due: "Dec 14", weight: 4 })
            .expect(201)

        const taskId = added.body.data.tasks[0].id
        expect(added.body.data.readiness).toBe(12)

        const toggled = await request(app).patch(`/api/exam-plan/tasks/${taskId}`).expect(200)
        expect(toggled.body.data.tasks[0].done).toBe(true)
        expect(toggled.body.data.readiness).toBe(99)

        const gen = await request(app)
            .post("/api/exam-plan/generate")
            .send({
                examName: "Organic Chem Final",
                course: "Organic Chemistry II",
                daysRemaining: 4,
                hoursPerDay: 3,
                topics: ["SN1 vs SN2", "Alkene Addition", "Aromaticity"],
            })
            .expect(200)

        expect(gen.body.data.generatedDays).toHaveLength(4)
        expect(gen.body.data.examName).toBe("Organic Chem Final")

        // Exhaust remaining 12 daily credits (4 more calls of cost 3 -> 5th returns 402)
        for (let i = 0; i < 4; i++) {
            await request(app)
                .post("/api/exam-plan/generate")
                .send({ daysRemaining: 2, hoursPerDay: 2, topics: ["SN1"] })
                .expect(200)
        }
        const blocked = await request(app)
            .post("/api/exam-plan/generate")
            .send({ daysRemaining: 2, hoursPerDay: 2, topics: ["SN1"] })
            .expect(402)
        expect(blocked.body.code).toBe("QUOTA_EXCEEDED")
    })

    test("Analytics & Crossref DOI: aggregates deck retention + quiz avg, caches DOI searches & invalidates on pin", async () => {
        const { app, doiLookup, fcRepo, quizRepo } = buildTestEnv()

        await fcRepo.createDeck({
            userId: 1,
            title: "Hydrocarbons",
            course: "Organic Chemistry II",
            retention: 88,
            dueCount: 2,
            cards: [
                { id: "c1", front: "Alkane", back: "CnH2n+2" },
                { id: "c2", front: "Alkene", back: "CnH2n" },
            ],
        })
        await quizRepo.create({
            userId: 1,
            title: "Quiz 1",
            course: "Organic Chemistry II",
            lastScore: 84,
            questions: [{ id: "q1", prompt: "Q1", options: ["A", "B"], correctOption: 0 }],
        })

        const d1 = await request(app).get("/api/analytics/doi?q=epoxidation").expect(200)
        expect(d1.body.data[0].doi).toBe("10.1021/jacs.4c01234")
        expect(d1.body.data[0].pinned).toBe(false)

        const d2 = await request(app).get("/api/analytics/doi?q=epoxidation").expect(200)
        expect(d2.body.data).toHaveLength(1)
        expect(doiLookup).toHaveBeenCalledTimes(1)

        const pinRes = await request(app)
            .post("/api/analytics/doi/pin")
            .send(d1.body.data[0])
            .expect(200)
        expect(pinRes.body.data.pinned).toBe(true)

        const a1 = await request(app).get("/api/analytics").expect(200)
        expect(a1.body.data).toMatchObject({
            meanRetention: 88,
            meanQuizScore: 84,
            cardsStabilized: 2,
            xp: 850,
            streakDays: 7,
            cached: false,
        })
        expect(a1.body.data.pinnedDois).toHaveLength(1)

        const a2 = await request(app).get("/api/analytics").expect(200)
        expect(a2.body.data.cached).toBe(true)

        // Unpinning invalidates analytics cache
        await request(app).post("/api/analytics/doi/pin").send(d1.body.data[0]).expect(200)
        const a3 = await request(app).get("/api/analytics").expect(200)
        expect(a3.body.data.cached).toBe(false)
    })

    test("Study Rooms & Quiz Battle: invite join, strict 403 IDOR guard, Redis timer sync & streak leaderboard", async () => {
        const { app } = buildTestEnv()

        const created = await request(app)
            .post("/api/rooms")
            .send({ name: "Orgo Marathon", course: "Organic Chemistry II" })
            .expect(201)

        const { roomKey, inviteCode } = created.body.data
        expect(inviteCode).toMatch(/^STQ-/)

        // Non-member blocked by IDOR check before joining
        await request(app).get(`/api/rooms/${roomKey}`).set("x-user-id", "3").expect(403)

        // User 2 joins via invite code
        await request(app)
            .post("/api/study-room/join")
            .set("x-user-id", "2")
            .send({ inviteCode })
            .expect(200)

        const msgRes = await request(app)
            .post(`/api/rooms/${roomKey}/messages`)
            .set("x-user-id", "2")
            .send({ text: "Starting 25m SN2 drill" })
            .expect(201)
        expect(msgRes.body.data.messages).toHaveLength(2)

        const timerRes = await request(app)
            .post(`/api/rooms/${roomKey}/timer`)
            .send({ running: true, durationSec: 1500 })
            .expect(200)
        expect(timerRes.body.data.running).toBe(true)

        const detail = await request(app).get(`/api/rooms/${roomKey}`).set("x-user-id", "2").expect(200)
        expect(detail.body.data.timerState.running).toBe(true)

        // User 1 scores 2 consecutive correct answers -> 120 + 140 = 260 (streak 2)
        await request(app)
            .post(`/api/rooms/${roomKey}/battle/answer`)
            .send({ questionId: "q1", isCorrect: true })
            .expect(200)
        const u1Second = await request(app)
            .post(`/api/rooms/${roomKey}/battle/answer`)
            .send({ questionId: "q2", isCorrect: true })
            .expect(200)
        expect(u1Second.body.data.entry.score).toBe(260)
        expect(u1Second.body.data.entry.streak).toBe(2)

        // User 2 answers wrong -> +20 participation, streak 0
        await request(app)
            .post(`/api/rooms/${roomKey}/battle/answer`)
            .set("x-user-id", "2")
            .send({ questionId: "q1", isCorrect: false })
            .expect(200)

        const board = await request(app)
            .get(`/api/rooms/${roomKey}/battle/leaderboard`)
            .set("x-user-id", "2")
            .expect(200)
        expect(board.body.data[0].userId).toBe(1)
        expect(board.body.data[0].score).toBe(260)
        expect(board.body.data[1].userId).toBe(2)
        expect(board.body.data[1].score).toBe(20)
    })
})
