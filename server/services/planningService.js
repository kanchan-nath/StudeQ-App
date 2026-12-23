import crypto from "crypto"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { searchAcademicDois } from "../adapters/research/doiSearch.js"
import { planningRepository } from "../repositories/batch4.repository.js"
import { flashcardRepository, quizRepository } from "../repositories/batch3.repository.js"
import { ApiError } from "../utils/Async.js"
import {
    addDaysYmd,
    computeEventTimestamps,
    detectConflicts,
    expandEvents,
    findFreeSlots,
    formatDateYmd,
    getDayOfWeekYmd,
    parseYmd,
} from "./timetableRecurrence.js"
import { buildAutoSchedulePlan } from "./timetableScheduler.js"
import { buildTimetableIcs, parseTimetableIcs } from "./timetableIcs.js"
import { timetableReminderService } from "./timetableReminder.js"
import { evaluateStreakWithFreezes, buildStudyHeatmap } from "../utils/streakHeatmap.util.js"

export const buildIcsContent = (events = []) => buildTimetableIcs(events)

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
        focusMode:
            i === count - 1
                ? "Timed Mock & Weak Topics"
                : i % 2 === 0
                  ? "Active Recall + FSRS"
                  : "Deep Synthesis + Quiz",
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
    reminderSvc = timetableReminderService,
    llmAdapter = null,
} = {}) => {
    const listTimetable = async (userId, query = {}) => {
        const rawEvents = await planRepo.listEvents(userId)
        if (query.expand === "true" || (query.from && query.to)) {
            const from = parseYmd(query.from) ? query.from : formatDateYmd(new Date())
            const to = parseYmd(query.to) ? query.to : addDaysYmd(from, 6)
            return expandEvents(rawEvents, { rangeStart: from, rangeEnd: to })
        }
        return rawEvents
    }

    const addTimetableBlock = async ({
        userId,
        payload,
        io = null,
        userSocketMap = null,
    }) => {
        const computed = computeEventTimestamps({
            startDate: payload.startDate,
            day: payload.day,
            time: payload.time,
            durationMin: payload.durationMin,
            timezone: payload.timezone || "Asia/Kolkata",
            allDay: Boolean(payload.allDay),
        })

        const startIso = payload.startIso || computed.startIso
        const endIso = payload.endIso || computed.endIso

        if (!payload.force && !payload.allDay) {
            const existing = await planRepo.listEvents(userId)
            const windowStart = addDaysYmd(computed.startDate, -1)
            const windowEnd = addDaysYmd(computed.startDate, 1)
            const expanded = expandEvents(existing, { rangeStart: windowStart, rangeEnd: windowEnd })
            const conflicts = detectConflicts(
                { startMs: computed.startMs, endMs: computed.endMs, allDay: Boolean(payload.allDay) },
                expanded
            )
            if (conflicts.length > 0) {
                const err = new ApiError(
                    409,
                    `Schedule conflict with "${conflicts[0].title}" (${conflicts[0].time})`
                )
                err.conflicts = conflicts
                throw err
            }
        }

        const rec = payload.recurrence || { freq: "none" }
        const anchorDay =
            rec.freq === "monthly" && !rec.anchorDay
                ? Number(computed.startDate.split("-")[2])
                : rec.anchorDay || null

        const created = await planRepo.createEvent({
            ...payload,
            userId: Number(userId),
            startDate: computed.startDate,
            day: computed.day,
            time: computed.time,
            durationMin: computed.durationMin,
            timezone: payload.timezone || "Asia/Kolkata",
            startIso,
            endIso,
            recurrence: { ...rec, anchorDay },
        })

        await cache.del(`timetable:${userId}:ics`)
        reminderSvc.scheduleEventReminders(created, { io, userSocketMap })
        return created
    }

    const updateTimetableBlock = async ({
        id,
        userId,
        payload,
        io = null,
        userSocketMap = null,
    }) => {
        const existing = await planRepo.findEventOwned({ id, userId })
        if (!existing) throw new ApiError(404, "Timetable block not found")

        const scope = payload.scope || "all"
        const instanceDate =
            parseYmd(payload.instanceDate) ? payload.instanceDate : existing.startDate

        // Single occurrence edit on a recurring series -> exclude date & spawn override
        if (scope === "this" && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
            await planRepo.addExcludedDate({ id, userId, dateStr: instanceDate })
            const merged = {
                title: payload.title ?? existing.title,
                course: payload.course ?? existing.course,
                type: payload.type ?? existing.type,
                status: payload.status ?? "scheduled",
                day: payload.day ?? getDayOfWeekYmd(instanceDate),
                startDate: payload.startDate ?? instanceDate,
                time: payload.time ?? existing.time,
                durationMin: payload.durationMin ?? existing.durationMin,
                timezone: payload.timezone ?? existing.timezone ?? "Asia/Kolkata",
                allDay: payload.allDay ?? existing.allDay,
                location: payload.location ?? existing.location,
                notes: payload.notes ?? existing.notes,
                linkedResource: payload.linkedResource ?? existing.linkedResource,
                reminders: payload.reminders ?? existing.reminders,
                recurrence: { freq: "none" },
                seriesId: existing._id,
                originalDate: instanceDate,
                userId: Number(userId),
            }
            const computed = computeEventTimestamps(merged)
            const overrideDoc = await planRepo.createEvent({
                ...merged,
                startDate: computed.startDate,
                day: computed.day,
                time: computed.time,
                durationMin: computed.durationMin,
                startIso: computed.startIso,
                endIso: computed.endIso,
            })
            await cache.del(`timetable:${userId}:ics`)
            reminderSvc.scheduleEventReminders(overrideDoc, { io, userSocketMap })
            return overrideDoc
        }

        // Following occurrences edit -> truncate parent & spawn new series
        if (scope === "following" && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
            const truncateEnd = addDaysYmd(instanceDate, -1)
            await planRepo.updateEventOwned({
                id,
                userId,
                updates: { "recurrence.endDate": truncateEnd },
            })
            const merged = {
                title: payload.title ?? existing.title,
                course: payload.course ?? existing.course,
                type: payload.type ?? existing.type,
                status: payload.status ?? "scheduled",
                startDate: payload.startDate ?? instanceDate,
                time: payload.time ?? existing.time,
                durationMin: payload.durationMin ?? existing.durationMin,
                timezone: payload.timezone ?? existing.timezone ?? "Asia/Kolkata",
                allDay: payload.allDay ?? existing.allDay,
                location: payload.location ?? existing.location,
                notes: payload.notes ?? existing.notes,
                linkedResource: payload.linkedResource ?? existing.linkedResource,
                reminders: payload.reminders ?? existing.reminders,
                recurrence: payload.recurrence ?? existing.recurrence,
                userId: Number(userId),
            }
            const computed = computeEventTimestamps(merged)
            const newSeries = await planRepo.createEvent({
                ...merged,
                startDate: computed.startDate,
                day: computed.day,
                time: computed.time,
                durationMin: computed.durationMin,
                startIso: computed.startIso,
                endIso: computed.endIso,
            })
            await cache.del(`timetable:${userId}:ics`)
            reminderSvc.scheduleEventReminders(newSeries, { io, userSocketMap })
            return newSeries
        }

        // Standard "all" update
        const nextDate = payload.startDate ?? existing.startDate
        const nextTime = payload.time ?? existing.time
        const nextDur = payload.durationMin ?? existing.durationMin
        const nextTz = payload.timezone ?? existing.timezone ?? "Asia/Kolkata"
        const nextAllDay = payload.allDay ?? existing.allDay

        const computed = computeEventTimestamps({
            startDate: nextDate,
            day: payload.day ?? existing.day,
            time: nextTime,
            durationMin: nextDur,
            timezone: nextTz,
            allDay: Boolean(nextAllDay),
        })

        const timeChanged =
            payload.startDate !== undefined ||
            payload.time !== undefined ||
            payload.durationMin !== undefined ||
            payload.day !== undefined

        if (timeChanged && !payload.force && !nextAllDay) {
            const allEvents = await planRepo.listEvents(userId)
            const expanded = expandEvents(allEvents, {
                rangeStart: addDaysYmd(computed.startDate, -1),
                rangeEnd: addDaysYmd(computed.startDate, 1),
            })
            const conflicts = detectConflicts(
                { startMs: computed.startMs, endMs: computed.endMs },
                expanded,
                { ignoreEventId: id }
            )
            if (conflicts.length > 0) {
                const err = new ApiError(
                    409,
                    `Schedule conflict with "${conflicts[0].title}" (${conflicts[0].time})`
                )
                err.conflicts = conflicts
                throw err
            }
        }

        const updates = { ...payload }
        delete updates.scope
        delete updates.instanceDate
        delete updates.force

        if (timeChanged) {
            updates.startDate = computed.startDate
            updates.day = computed.day
            updates.time = computed.time
            updates.durationMin = computed.durationMin
            updates.startIso = computed.startIso
            updates.endIso = computed.endIso
        }

        if (payload.status === "completed") {
            updates.completedAt = new Date()
            reminderSvc.cancelEventReminders(id)
        } else if (payload.status === "skipped" || payload.status === "missed") {
            reminderSvc.cancelEventReminders(id)
        }

        const updated = await planRepo.updateEventOwned({ id, userId, updates })
        await cache.del(`timetable:${userId}:ics`)
        if (updated && updated.status === "scheduled") {
            reminderSvc.scheduleEventReminders(updated, { io, userSocketMap })
        }
        return updated
    }

    const deleteTimetableBlock = async ({ id, userId, scope = "all", instanceDate = "" }) => {
        const existing = await planRepo.findEventOwned({ id, userId })
        if (!existing) throw new ApiError(404, "Timetable block not found")

        if (scope === "this" && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
            const targetDate = parseYmd(instanceDate) ? instanceDate : existing.startDate
            const updated = await planRepo.addExcludedDate({ id, userId, dateStr: targetDate })
            await cache.del(`timetable:${userId}:ics`)
            return updated
        }

        if (scope === "following" && existing.recurrence?.freq && existing.recurrence.freq !== "none") {
            const targetDate = parseYmd(instanceDate) ? instanceDate : existing.startDate
            const truncateEnd = addDaysYmd(targetDate, -1)
            const updated = await planRepo.updateEventOwned({
                id,
                userId,
                updates: { "recurrence.endDate": truncateEnd },
            })
            await cache.del(`timetable:${userId}:ics`)
            return updated
        }

        const deleted = await planRepo.deleteEventOwned({ id, userId })
        if (!deleted) throw new ApiError(404, "Timetable block not found")
        if (typeof planRepo.deleteSeriesOverrides === "function") {
            await planRepo.deleteSeriesOverrides({ seriesId: id, userId })
        }
        reminderSvc.cancelEventReminders(id)
        await cache.del(`timetable:${userId}:ics`)
        return deleted
    }

    const getFreeSlots = async (userId, query = {}) => {
        const from = parseYmd(query.from) ? query.from : formatDateYmd(new Date())
        const to = parseYmd(query.to) ? query.to : addDaysYmd(from, 6)
        const rawEvents = await planRepo.listEvents(userId)
        const expanded = expandEvents(rawEvents, { rangeStart: addDaysYmd(from, -1), rangeEnd: to })
        return findFreeSlots(expanded, {
            from,
            to,
            durationMin: Number(query.durationMin || 45),
            wakeStartMin: Number(query.wakeStartMin ?? 420),
            wakeEndMin: Number(query.wakeEndMin ?? 1380),
        })
    }

    const previewAutoSchedule = async (userId, options = {}) => {
        const from = parseYmd(options.from) ? options.from : formatDateYmd(new Date())
        const to = parseYmd(options.to) ? options.to : addDaysYmd(from, 6)
        const [rawEvents, examPlan, decks, quizzes] = await Promise.all([
            planRepo.listEvents(userId),
            planRepo.getOrCreateExamPlan(userId),
            fcRepo.findDecksByUser({ userId }),
            quizRepo.findByUser({ userId }),
        ])
        const expanded = expandEvents(rawEvents, { rangeStart: addDaysYmd(from, -1), rangeEnd: to })
        return buildAutoSchedulePlan({
            examPlan,
            decks,
            quizzes,
            existingOccurrences: expanded,
            options: { ...options, from, to },
            llmAdapter,
        })
    }

    const commitAutoSchedule = async (
        userId,
        { blocks = [], autoShift = true } = {},
        { io = null, userSocketMap = null } = {}
    ) => {
        const existing = await planRepo.listEvents(userId)
        const dates = blocks.map((b) => b.startDate).filter(Boolean).sort()
        const minDate = dates[0] || formatDateYmd(new Date())
        const maxDate = dates[dates.length - 1] || addDaysYmd(minDate, 6)
        const expanded = expandEvents(existing, {
            rangeStart: addDaysYmd(minDate, -1),
            rangeEnd: addDaysYmd(maxDate, 1),
        })

        const toCreate = []
        const skipped = []
        const simulated = [...expanded]

        for (const blk of blocks) {
            const computed = computeEventTimestamps(blk)
            const conflicts = detectConflicts(
                { startMs: computed.startMs, endMs: computed.endMs },
                simulated
            )
            let chosen = computed
            if (conflicts.length > 0) {
                if (!autoShift) {
                    skipped.push({ title: blk.title, reason: "conflict", conflicts })
                    continue
                }
                const { slots } = findFreeSlots(simulated, {
                    from: computed.startDate,
                    to: addDaysYmd(computed.startDate, 6),
                    durationMin: computed.durationMin,
                })
                if (!slots.length) {
                    skipped.push({ title: blk.title, reason: "no_free_slot" })
                    continue
                }
                chosen = computeEventTimestamps({
                    startDate: slots[0].startDate,
                    day: slots[0].day,
                    time: slots[0].time,
                    durationMin: computed.durationMin,
                    timezone: blk.timezone || "Asia/Kolkata",
                })
            }

            const docPayload = {
                ...blk,
                userId: Number(userId),
                startDate: chosen.startDate,
                day: chosen.day,
                time: chosen.time,
                durationMin: chosen.durationMin,
                startIso: chosen.startIso,
                endIso: chosen.endIso,
                source: "auto_scheduler",
            }
            toCreate.push(docPayload)
            simulated.push({
                ...docPayload,
                occurrenceDate: chosen.startDate,
                startMs: chosen.startMs,
                endMs: chosen.endMs,
            })
        }

        const created = toCreate.length ? await planRepo.createManyEvents(toCreate) : []
        await cache.del(`timetable:${userId}:ics`)
        for (const ev of created) {
            reminderSvc.scheduleEventReminders(ev, { io, userSocketMap })
        }
        return { created, skipped }
    }

    const importTimetableIcs = async (
        userId,
        { icsText, skipConflicts = true, defaultCourse = "Imported" },
        { io = null, userSocketMap = null } = {}
    ) => {
        const parsed = parseTimetableIcs(icsText, { defaultCourse })
        if (parsed.fatalError && parsed.events.length === 0) {
            throw new ApiError(400, parsed.fatalError)
        }

        const existing = await planRepo.listEvents(userId)
        const expanded = expandEvents(existing, {
            rangeStart: addDaysYmd(formatDateYmd(new Date()), -30),
            rangeEnd: addDaysYmd(formatDateYmd(new Date()), 60),
        })

        const toInsert = []
        const skippedConflicts = []

        for (const item of parsed.events) {
            const computed = computeEventTimestamps(item)
            if (skipConflicts && !item.allDay) {
                const conflicts = detectConflicts(
                    { startMs: computed.startMs, endMs: computed.endMs },
                    expanded
                )
                if (conflicts.length > 0) {
                    skippedConflicts.push({ title: item.title, startDate: computed.startDate, time: computed.time })
                    continue
                }
            }
            toInsert.push({
                ...item,
                userId: Number(userId),
                startDate: computed.startDate,
                day: computed.day,
                time: computed.time,
                durationMin: computed.durationMin,
                startIso: computed.startIso,
                endIso: computed.endIso,
            })
        }

        const created = toInsert.length ? await planRepo.createManyEvents(toInsert) : []
        await cache.del(`timetable:${userId}:ics`)
        for (const ev of created) {
            reminderSvc.scheduleEventReminders(ev, { io, userSocketMap })
        }
        return {
            importedCount: created.length,
            skippedConflicts,
            warnings: parsed.warnings,
            events: created,
        }
    }

    const getTimetableAnalytics = async (userId) => {
        const events = await planRepo.listEvents(userId)
        const total = events.length
        const completed = events.filter((e) => e.status === "completed").length
        const missed = events.filter((e) => e.status === "missed").length
        const skipped = events.filter((e) => e.status === "skipped").length
        const completedMinutes = events
            .filter((e) => e.status === "completed")
            .reduce((sum, e) => sum + Number(e.actualDurationMin || e.durationMin || 0), 0)
        const plannedMinutes = events.reduce((sum, e) => sum + Number(e.durationMin || 0), 0)
        const adherenceRate = total > 0 ? Math.round((completed / Math.max(1, completed + missed + skipped)) * 100) : 0

        return {
            totalBlocks: total,
            completedBlocks: completed,
            missedBlocks: missed,
            skippedBlocks: skipped,
            completedHours: Math.round((completedMinutes / 60) * 10) / 10,
            plannedHours: Math.round((plannedMinutes / 60) * 10) / 10,
            adherenceRate,
        }
    }

    const exportTimetableIcs = async (userId) => {
        const cacheKey = `timetable:${userId}:ics`
        const cached = await cache.get(cacheKey)
        if (cached) return cached
        const events = await planRepo.listEvents(userId)
        const ics = buildTimetableIcs(events)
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

        const [decks, quizzes, pinnedDois, timetableEvents] = await Promise.all([
            fcRepo.findDecksByUser({ userId: user.id }),
            quizRepo.findByUser({ userId: user.id }),
            planRepo.listDois(user.id),
            planRepo.listEvents(user.id),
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

        const activityEntries = []
        for (const ev of timetableEvents || []) {
            if (ev.status === "completed") {
                activityEntries.push({
                    date: ev.completedAt || ev.startDate,
                    minutes: Number(ev.actualDurationMin || ev.durationMin || 30),
                })
            }
        }
        for (const d of decks || []) {
            for (const c of d.cards || []) {
                if (c.lastReviewedAt) {
                    activityEntries.push({ date: c.lastReviewedAt, minutes: 5 })
                }
            }
        }
        const activityDates = activityEntries.map((e) => e.date).filter(Boolean)
        const streakFreeze = evaluateStreakWithFreezes(activityDates)
        const heatmap = buildStudyHeatmap(activityEntries, {
            weeks: 16,
            freezeDates: streakFreeze.freezeDates,
        })

        const summary = {
            meanRetention,
            meanQuizScore,
            cardsStabilized: totalCards,
            xp: Number(user.totalXp || 0),
            streakDays: Math.max(Number(user.streak || 0), streakFreeze.currentStreak),
            streakFreeze,
            heatmap,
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
        updateTimetableBlock,
        deleteTimetableBlock,
        getFreeSlots,
        previewAutoSchedule,
        commitAutoSchedule,
        importTimetableIcs,
        getTimetableAnalytics,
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
