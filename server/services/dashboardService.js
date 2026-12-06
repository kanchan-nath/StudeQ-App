import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { noteRepository, userRepository } from "../repositories/batch1.repository.js"
import defaultCreditService from "./creditService.js"

export const computeLevelFromXp = (xp = 0) => Math.floor(Math.sqrt(Math.max(0, Number(xp)) / 100)) + 1

export const createDashboardService = ({
    cache = defaultRedisAdapter,
    userRepo = userRepository,
    noteRepo = noteRepository,
    creditSvc = defaultCreditService,
} = {}) => {
    const getDashboardSnapshot = async ({ user, course = "All Courses" }) => {
        const courseKey = course || "All Courses"
        const cacheKey = `dash:${user.id}:${courseKey}`
        const cached = await cache.getJson(cacheKey)
        if (cached) {
            return { ...cached, cached: true }
        }

        const [courses, recentNotes, credits] = await Promise.all([
            userRepo.listCourses ? userRepo.listCourses(user.id) : [],
            noteRepo.findByUser({ userId: user.id, course: courseKey, limit: 12 }),
            creditSvc.getCreditBalance(user),
        ])

        const payload = {
            profile: {
                id: user.id,
                name: user.name,
                email: user.email,
                isTrial: Boolean(user.isTrial),
                planId: user.planId || "free",
                xp: Number(user.totalXp || 0),
                level: computeLevelFromXp(user.totalXp || 0),
                streakDays: Number(user.streak || 0),
                onboardingGoal: user.onboardingGoal || "",
                dailyMinutesGoal: Number(user.dailyMinutes || 45),
                preferredFormat: user.preferredFormat || "cornell",
            },
            courses: courses.map((c) => c.title),
            credits,
            recentNotes,
            activitySummary: {
                notesCount: recentNotes.length,
            },
        }

        await cache.setJson(cacheKey, payload, 60)
        return { ...payload, cached: false }
    }

    const searchWorkspace = async ({ userId, q = "", course = "All Courses" }) => {
        const notes = await noteRepo.findByUser({ userId, course, limit: 50 })
        const needle = String(q).trim().toLowerCase()
        const matchingNotes = notes
            .filter((n) => !needle || `${n.title} ${n.summary} ${n.course}`.toLowerCase().includes(needle))
            .map((n) => ({
                id: String(n._id),
                type: "Notes",
                title: n.title,
                course: n.course,
                summary: n.summary,
                to: `/notes/${n._id}`,
            }))

        return matchingNotes
    }

    return { getDashboardSnapshot, searchWorkspace }
}

const defaultDashboardService = createDashboardService()
export default defaultDashboardService
