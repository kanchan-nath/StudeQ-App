import crypto from "crypto"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { searchAcademicDois } from "../adapters/research/doiSearch.js"
import { planningRepository } from "../repositories/batch4.repository.js"
import { flashcardRepository, quizRepository } from "../repositories/batch3.repository.js"
import { ApiError } from "../utils/Async.js"

const escapeIcs = (value = "") =>
    String(value)
        .replace(/\\/g, "\\\\")
        .replace(/\n/g, "\\n")
        .replace(/,/g, "\\,")
        .replace(/;/g, "\\;")

const toUtcStamp = (input) =>
    new Date(input).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")

export const buildIcsContent = (events = []) => {
    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//StudeQ Inc//Academic Violet Studio//EN",
        "CALSCALE:GREGORIAN",
    ]
    for (const ev of events) {
        if (!ev?.title || !ev?.startIso) continue
        lines.push("BEGIN:VEVENT")
        lines.push(`UID:${escapeIcs(String(ev._id || ev.id || Date.now()))}@studeq.app`)
        lines.push(`DTSTAMP:${toUtcStamp(new Date())}`)
        lines.push(`DTSTART:${toUtcStamp(ev.startIso)}`)
        lines.push(`DTEND:${toUtcStamp(ev.endIso || ev.startIso)}`)
        lines.push(`SUMMARY:${escapeIcs(ev.title)} (${escapeIcs(ev.course || "Study")})`)
        if (ev.location) lines.push(`LOCATION:${escapeIcs(ev.location)}`)
        lines.push("END:VEVENT")
    }
    lines.push("END:VCALENDAR")
    return lines.join("\r\n")
}

export const computeExamReadiness = (tasks = [], daysRemaining = 14) => {
    if (!tasks.length) return daysRemaining <= 3 ? 45 : 68
    const totalWeight = tasks.reduce((s, t) => s + Number(t.weight || 1), 0)
    const doneWeight = tasks.filter((t) => t.done).reduce((s, t) => s + Number(t.weight || 1), 0)
    const ratio = totalWeight > 0 ? doneWeight / totalWeight : 0
    const penalty = daysRemaining < 3 && ratio < 0.7 ? 10 : 0
    return Math.max(12, Math.min(99, Math.round(ratio * 100 - penalty)))
}

export const buildExamDaySchedule = (topics = [], days = 7, hoursPerDay = 2) => {
    const count = Math.max(1, Math.min(30, Number(days) || 1))
    const hrs = Math.max(0.5, Number(hoursPerDay) || 1)
    const plan = Array.from({ length: count }, (_, i) => ({
        day: i + 1,
        focusMode: i === count - 1 ? "Timed Mock & Weak Topics" : i % 2 === 0 ? "Active Recall + FSRS" : "Deep Synthesis + Quiz",
        allocatedHours: hrs,
        topics: [],
    }))
    topics.forEach((t, idx) => {
        const slot = idx % Math.max(1, count - 1)
        plan[slot].topics.push(t)
    })
    if (count > 1 && !plan[count - 1].topics.length) {
        plan[count - 1].topics = ["Full Mock Exam", ...topics.slice(0, 2)]
    }
    return plan
}

export const createPlanningService = ({
    planRepo = planningRepository,
    fcRepo = flashcardRepository,
    quizRepo = quizRepository,
    doiLookup = searchAcademicDois,
    cache = defaultRedisAdapter,
} = {}) => {
    const listTimetable = (userId) => planRepo.listEvents(userId)

    const addTimetableBlock = async ({ userId, payload }) => {
        const start = payload.startIso || new Date("2026-12-10T10:00:00Z").toISOString()
        const end =
            payload.endIso ||
            new Date(new Date(start).getTime() + Number(payload.durationMin || 50) * 60000).toISOString()

        const created = await planRepo.createEvent({
            ...payload,
            userId: Number(userId),
            startIso: start,
            endIso: end,
        })
        await cache.del(`timetable:${userId}:ics`)
        return created
    }

    const deleteTimetableBlock = async ({ id, userId }) => {
        const deleted = await planRepo.deleteEventOwned({ id, userId })
        if (!deleted) throw new ApiError(404, "Timetable block not found")
        await cache.del(`timetable:${userId}:ics`)
        return deleted
    }

    const exportTimetableIcs = async (userId) => {
        const cacheKey = `timetable:${userId}:ics`
        const cached = await cache.get(cacheKey)
        if (cached) return cached
        const events = await planRepo.listEvents(userId)
        const ics = buildIcsContent(events)
        await cache.set(cacheKey, ics, 300)
        return ics
    }

    const getExamPlan = async (userId) => {
        const plan = await planRepo.getOrCreateExamPlan(userId)
        return {
            ...plan,
            readiness: computeExamReadiness(plan.tasks, plan.daysRemaining),
        }
    }

    const addExamTask = async ({ userId, title, due, weight }) => {
        const plan = await planRepo.getOrCreateExamPlan(userId)
        const nextTasks = [
            ...(plan.tasks || []),
            { id: `task-${crypto.randomUUID().slice(0, 8)}`, title, due, weight, done: false },
        ]
        const updated = await planRepo.updateExamPlan({ userId, updates: { tasks: nextTasks } })
        return { ...updated, readiness: computeExamReadiness(updated.tasks, updated.daysRemaining) }
    }

    const toggleExamTask = async ({ userId, taskId }) => {
        const plan = await planRepo.getOrCreateExamPlan(userId)
        let found = false
        const nextTasks = (plan.tasks || []).map((t) => {
            if (t.id !== taskId) return t
            found = true
            return { ...t, done: !t.done }
        })
        if (!found) throw new ApiError(404, "Exam task not found")
        const updated = await planRepo.updateExamPlan({ userId, updates: { tasks: nextTasks } })
        await cache.delByPrefix(`dash:${userId}:`)
        return { ...updated, readiness: computeExamReadiness(updated.tasks, updated.daysRemaining) }
    }

    const generateExamPlan = async ({ userId, examName, course, daysRemaining, hoursPerDay, topics }) => {
        const generatedDays = buildExamDaySchedule(topics, daysRemaining, hoursPerDay)
        const updated = await planRepo.updateExamPlan({
            userId,
            updates: {
                ...(examName ? { examName } : {}),
                course,
                daysRemaining,
                generatedDays,
            },
        })
        return { ...updated, readiness: computeExamReadiness(updated.tasks, updated.daysRemaining) }
    }

    const getAnalytics = async ({ user }) => {
        const cacheKey = `analytics:${user.id}`
        const cached = await cache.getJson(cacheKey)
        if (cached) return { ...cached, cached: true }

        const [decks, quizzes, pinnedDois] = await Promise.all([
            fcRepo.findDecksByUser({ userId: user.id }),
            quizRepo.findByUser({ userId: user.id }),
            planRepo.listDois(user.id),
        ])

        const scoredQuizzes = quizzes.filter((q) => typeof q.lastScore === "number")
        const meanQuizScore = scoredQuizzes.length
            ? Math.round(scoredQuizzes.reduce((s, q) => s + q.lastScore, 0) / scoredQuizzes.length)
            : user?.isTrial
              ? 90
              : 0

        const totalCards = decks.reduce((s, d) => s + (d.cards?.length || 0), 0)
        const meanRetention = decks.length
            ? Math.round(decks.reduce((s, d) => s + Number(d.retention || 0), 0) / decks.length)
            : user?.isTrial
              ? 92
              : 0

        const summary = {
            meanRetention,
            meanQuizScore,
            cardsStabilized: totalCards,
            xp: Number(user.totalXp || 0),
            streakDays: Number(user.streak || 0),
            pinnedDois,
            cached: false,
        }

        await cache.setJson(cacheKey, summary, 60)
        return summary
    }

    const searchDois = async ({ userId, q = "" }) => {
        const clean = String(q || "").trim()
        const saved = await planRepo.listDois(userId)
        if (!clean) return saved

        const cacheKey = `doi:q:${crypto.createHash("sha256").update(clean.toLowerCase()).digest("hex").slice(0, 16)}`
        let external = await cache.getJson(cacheKey)
        if (!external) {
            external = await doiLookup(clean)
            await cache.setJson(cacheKey, external, 86400)
        }

        const pinnedSet = new Set(saved.filter((d) => d.pinned).map((d) => d.doi))
        return external.map((item) => ({
            ...item,
            pinned: pinnedSet.has(item.doi),
        }))
    }

    const togglePinDoi = async ({ userId, item }) => {
        const updated = await planRepo.togglePinDoi({ userId, item })
        await cache.del(`analytics:${userId}`)
        return updated
    }

    return {
        listTimetable,
        addTimetableBlock,
        deleteTimetableBlock,
        exportTimetableIcs,
        getExamPlan,
        addExamTask,
        toggleExamTask,
        generateExamPlan,
        getAnalytics,
        searchDois,
        togglePinDoi,
    }
}

const defaultPlanningService = createPlanningService()
export default defaultPlanningService
