import { jest } from "@jest/globals"
import express from "express"
import request from "supertest"
import mongoose from "mongoose"
import { MongoMemoryServer } from "mongodb-memory-server"

process.env.NODE_ENV = "test"
process.env.ACCESS_TOKEN_SECRET = "test-access-secret-123"
process.env.REFRESH_TOKEN_SECRET = "test-refresh-secret-456"
process.env.ACCESS_TOKEN_EXPIRY = "15m"
process.env.REFRESH_TOKEN_EXPIRY = "7d"

const { Note } = await import("../models/note.model.js")
const { createNoteRepository } = await import("../repositories/batch1.repository.js")
const { createCreditService } = await import("../services/creditService.js")
const { createSynthesisService } = await import("../services/synthesisService.js")
const { createDashboardService } = await import("../services/dashboardService.js")
const { createAuthController } = await import("../controllers/auth.controller.js")
const { createWorkspaceCoreController } = await import("../controllers/workspaceCore.controller.js")
const { requireCredits } = await import("../middlewares/requireCredits.middleware.js")
const { createApp } = await import("../app.js")

function makeMemoryCache() {
    const store = new Map()
    return {
        store,
        get: async (k) => (store.has(k) ? String(store.get(k)) : null),
        set: async (k, v) => {
            store.set(k, String(v))
            return true
        },
        getJson: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null),
        setJson: async (k, v) => {
            store.set(k, JSON.stringify(v))
            return true
        },
        del: async (...keys) => keys.filter((k) => store.delete(k)).length,
        delByPrefix: async (prefix) => {
            let deleted = 0
            for (const key of Array.from(store.keys())) {
                if (key.startsWith(prefix)) {
                    store.delete(key)
                    deleted += 1
                }
            }
            return deleted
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
            return {
                ok: true,
                remainingDaily: remDaily - spentDaily,
                remainingBonus: bonusAvail - spentBonus,
                spentDaily,
                spentBonus,
            }
        },
    }
}

function makeFakeUserRepo() {
    const users = new Map()
    const coursesByUser = new Map()
    let seq = 1

    return {
        users,
        findByEmail: async (email) =>
            Array.from(users.values()).find((u) => u.email === String(email).toLowerCase().trim()) || null,
        findSafeById: async (id) => {
            const u = users.get(Number(id))
            if (!u) return null
            const { password: _p, refreshToken: _r, ...safe } = u
            return safe
        },
        findByReferralCode: async (code) =>
            Array.from(users.values()).find((u) => u.referralCode === code) || null,
        createUser: async (data) => {
            const id = seq++
            const record = {
                id,
                totalXp: 0,
                streak: 1,
                planId: "free",
                bonusCredits: 0,
                ...data,
            }
            users.set(id, record)
            const { password: _p, refreshToken: _r, ...safe } = record
            return safe
        },
        updateRefreshToken: async (id, rt) => {
            const u = users.get(Number(id))
            if (u) u.refreshToken = rt
        },
        saveOnboarding: async ({ userId, goal, courses, dailyMinutesGoal, preferredFormat }) => {
            const u = users.get(Number(userId))
            u.onboardingGoal = goal
            u.dailyMinutes = dailyMinutesGoal
            u.preferredFormat = preferredFormat
            const saved = courses.map((title, idx) => ({ id: idx + 1, userId: Number(userId), title, color: "#7c3aed" }))
            coursesByUser.set(Number(userId), saved)
            return { user: u, courses: saved }
        },
        listCourses: async (userId) => coursesByUser.get(Number(userId)) || [],
        upsertCourse: async ({ userId, title, code = null, color = "#7c3aed" }) => {
            const list = coursesByUser.get(Number(userId)) || []
            const item = { id: list.length + 1, userId: Number(userId), title, code, color }
            list.push(item)
            coursesByUser.set(Number(userId), list)
            return item
        },
    }
}

describe("Batch 1: Onboarding, Dashboard Cache, Capture Synthesis & Auth Core Integration", () => {
    let mongoServer

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create()
        await mongoose.connect(mongoServer.getUri())
    })

    afterEach(async () => {
        await Note.deleteMany({})
    })

    afterAll(async () => {
        await mongoose.disconnect()
        if (mongoServer) await mongoServer.stop()
    })

    const setupStack = ({ llmBehavior = "success" } = {}) => {
        const cache = makeMemoryCache()
        const userRepo = makeFakeUserRepo()
        const noteRepo = createNoteRepository(Note)
        const creditSvc = createCreditService({ cache, db: null })
        const mockLlm = {
            complete: jest.fn(async () => {
                if (llmBehavior === "fail") {
                    const err = new Error("Upstream LLM timeout")
                    err.statusCode = 503
                    throw err
                }
                return {
                    model: "llama-3.3-70b-versatile",
                    keySlot: 0,
                    latencyMs: 120,
                    data: {
                        title: "SN2 Kinetics & Inversion",
                        summary: "Second-order concerted backside nucleophilic substitution.",
                        cues: ["Rate law?", "Stereochemistry?"],
                        sections: [
                            { heading: "Rate Law", body: "Rate = k[Sub][Nuc].", highlight: "Walden inversion" },
                        ],
                        keyTakeaway: "Favored by primary substrates and polar aprotic solvents.",
                        mindMap: {
                            center: "SN2 Kinetics",
                            nodes: [{ id: "n-1", label: "Walden Inversion", branch: "Stereo", detail: "Flips chiral center." }],
                        },
                    },
                }
            }),
        }

        const synthesisSvc = createSynthesisService({ llm: mockLlm, noteRepo, cache })
        const dashboardSvc = createDashboardService({ cache, userRepo, noteRepo, creditSvc })
        const authCtrl = createAuthController({ userRepo, creditSvc, cache })
        const coreCtrl = createWorkspaceCoreController({ userRepo, dashboardSvc, synthesisSvc, creditSvc, cache })

        let currentUserId = 1
        const fakeAuth = async (req, _res, next) => {
            req.user = (await userRepo.findSafeById(currentUserId)) || {
                id: 1,
                name: "Kanchan",
                email: "kanchan@studeq.app",
                planId: "free",
                bonusCredits: 0,
            }
            next()
        }

        const testApp = createApp({
            mountDefaults: false,
            mountFeatureRoutes: (app) => {
                const r = express.Router()
                r.post("/auth/register", authCtrl.register)
                r.post("/auth/login", authCtrl.login)
                r.post("/auth/refresh-token", authCtrl.refreshSession)
                r.post("/onboarding", fakeAuth, coreCtrl.saveOnboarding)
                r.get("/courses", fakeAuth, coreCtrl.listCourses)
                r.post("/courses", fakeAuth, coreCtrl.createCourse)
                r.get("/dashboard", fakeAuth, coreCtrl.getDashboard)
                r.get("/search", fakeAuth, coreCtrl.unifiedSearch)
                r.post(
                    "/capture/synthesize",
                    fakeAuth,
                    requireCredits(2, "capture_synthesis", creditSvc),
                    coreCtrl.synthesizeCapture
                )
                app.use("/api", r)
            },
        })

        return { testApp, cache, creditSvc, userRepo }
    }

    test("Auth Core registers normalized email, issues login cookies, and rejects duplicate/bad credentials", async () => {
        const { testApp } = setupStack()

        const reg = await request(testApp)
            .post("/api/auth/register")
            .send({ name: "Kanchan Nath", email: "  Kanchan@StudeQ.App ", password: "Password123!" })
        expect(reg.status).toBe(201)
        expect(reg.body.data.email).toBe("kanchan@studeq.app")
        expect(reg.body.data.referralCode).toMatch(/^STQ-/)

        const dup = await request(testApp)
            .post("/api/auth/register")
            .send({ name: "Kanchan", email: "kanchan@studeq.app", password: "Password123!" })
        expect(dup.status).toBe(409)

        const loginOk = await request(testApp)
            .post("/api/auth/login")
            .send({ email: "KANCHAN@studeq.app", password: "Password123!" })
        expect(loginOk.status).toBe(200)
        expect(loginOk.headers["set-cookie"]).toBeDefined()

        const loginBad = await request(testApp)
            .post("/api/auth/login")
            .send({ email: "kanchan@studeq.app", password: "WrongPassword" })
        expect(loginBad.status).toBe(401)
    })

    test("1A Onboarding -> 1B Dashboard cache hit -> 1C Synthesize Note in MongoDB -> cache invalidation & Search", async () => {
        const { testApp, cache } = setupStack()

        await request(testApp)
            .post("/api/auth/register")
            .send({ name: "Kanchan", email: "kanchan@studeq.app", password: "Password123!" })

        const onb = await request(testApp).post("/api/onboarding").send({
            goal: "Ace Midterms & Finals",
            courses: ["Organic Chemistry II", "Macroeconomics"],
            dailyMinutesGoal: 45,
            preferredFormat: "cornell",
        })
        expect(onb.status).toBe(200)
        expect(onb.body.data.courses).toHaveLength(2)

        const dash1 = await request(testApp).get("/api/dashboard?course=All+Courses")
        expect(dash1.status).toBe(200)
        expect(dash1.body.data.cached).toBe(false)
        expect(dash1.body.data.credits.dailyRemaining).toBe(15)

        const dash2 = await request(testApp).get("/api/dashboard?course=All+Courses")
        expect(dash2.body.data.cached).toBe(true)

        // Synthesize capture consumes 2 credits, saves Note to Mongo, and invalidates dash cache
        const synth = await request(testApp).post("/api/capture/synthesize").send({
            sourceType: "Topic",
            title: "SN2 Reactions",
            rawText: "Backside attack with Walden inversion",
            course: "Organic Chemistry II",
        })
        expect(synth.status).toBe(201)
        expect(synth.body.data.note.title).toBe("SN2 Kinetics & Inversion")
        expect(synth.body.data.credits.dailyRemaining).toBe(13)
        expect(cache.store.has("dash:1:All Courses")).toBe(false)

        // Search returns newly persisted Mongo Note
        const search = await request(testApp).get("/api/search?q=Inversion")
        expect(search.status).toBe(200)
        expect(search.body.data.total).toBe(1)
        expect(search.body.data.results[0].title).toBe("SN2 Kinetics & Inversion")
    })

    test("1C Synthesis automatically refunds deducted credits if downstream LLM fails", async () => {
        const { testApp } = setupStack({ llmBehavior: "fail" })
        await request(testApp)
            .post("/api/auth/register")
            .send({ name: "Kanchan", email: "kanchan@studeq.app", password: "Password123!" })

        const failRes = await request(testApp).post("/api/capture/synthesize").send({
            sourceType: "Paste",
            rawText: "Should trigger refund",
            course: "Organic Chemistry II",
        })
        expect(failRes.status).toBe(503)

        // Verify all 15 daily credits were refunded
        const dash = await request(testApp).get("/api/dashboard")
        expect(dash.body.data.credits.dailyRemaining).toBe(15)
    })
})
