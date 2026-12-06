import { describe, it, expect, jest } from "@jest/globals"
import { seedTrialUser, TRIAL_USER_EMAIL, TRIAL_USER_NAME } from "../prisma/seedTrialUser.js"
import { createDashboardService } from "../services/dashboardService.js"
import { createPlanningService } from "../services/planningService.js"

describe("Trial User Isolation & Zero-Hardcoding Backend Contract", () => {
    it("seedTrialUser upserts trialtask@studeq.app with isTrial=true and hashed password", async () => {
        const upsert = jest.fn(async ({ create }) => ({
            id: 999,
            name: create.name,
            email: create.email,
            isTrial: create.isTrial,
            emailVerified: create.emailVerified,
        }))

        const user = await seedTrialUser({ user: { upsert } })

        expect(upsert).toHaveBeenCalledTimes(1)
        const args = upsert.mock.calls[0][0]
        expect(args.where).toEqual({ email: TRIAL_USER_EMAIL })
        expect(args.create.name).toBe(TRIAL_USER_NAME)
        expect(args.create.isTrial).toBe(true)
        expect(args.create.password).toBeTruthy()
        expect(args.create.password).not.toBe("TrialTask@123")
        expect(user.isTrial).toBe(true)
    })

    it("dashboardService exposes isTrial=false and empty courses/notes for a brand-new real user", async () => {
        const cache = { getJson: jest.fn(async () => null), setJson: jest.fn(async () => {}) }
        const userRepo = { listCourses: jest.fn(async () => []) }
        const noteRepo = { findByUser: jest.fn(async () => []) }
        const creditSvc = { getCreditBalance: jest.fn(async () => ({ planId: "free", dailyUsed: 0, dailyLimit: 5, dailyRemaining: 5, bonusCredits: 0 })) }

        const svc = createDashboardService({ cache, userRepo, noteRepo, creditSvc })
        const snap = await svc.getDashboardSnapshot({
            user: { id: 101, name: "Real Student", email: "qa.realuser@studeq.app", isTrial: false, totalXp: 0, streak: 0, planId: "free" },
        })

        expect(snap.profile.isTrial).toBe(false)
        expect(snap.profile.xp).toBe(0)
        expect(snap.profile.streakDays).toBe(0)
        expect(snap.profile.onboardingGoal).toBe("")
        expect(snap.courses).toEqual([])
        expect(snap.recentNotes).toEqual([])
    })

    it("planningService returns 0% retention & 0 quiz score for real users with no data, while preserving trial metrics only for isTrial", async () => {
        const cache = { getJson: jest.fn(async () => null), setJson: jest.fn(async () => {}) }
        const fcRepo = { findDecksByUser: jest.fn(async () => []) }
        const quizRepo = { findByUser: jest.fn(async () => []) }
        const planRepo = { listDois: jest.fn(async () => []) }

        const svc = createPlanningService({ planRepo, fcRepo, quizRepo, cache })

        const realStats = await svc.getAnalytics({
            user: { id: 101, isTrial: false, totalXp: 0, streak: 0 },
        })
        expect(realStats.meanRetention).toBe(0)
        expect(realStats.meanQuizScore).toBe(0)
        expect(realStats.cardsStabilized).toBe(0)

        const trialStats = await svc.getAnalytics({
            user: { id: 999, isTrial: true, totalXp: 1420, streak: 7 },
        })
        expect(trialStats.meanRetention).toBe(92)
        expect(trialStats.meanQuizScore).toBe(90)
    })
})
