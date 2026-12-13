import test from "node:test"
import assert from "node:assert/strict"
import mongoose from "mongoose"
import { createPlanningService } from "../services/planningService.js"
import { createTimetableReminderService } from "../services/timetableReminder.js"

function makeInMemoryPlanningRepo() {
    const events = []
    return {
        listEvents: async (userId) => events.filter((e) => e.userId === Number(userId)),
        findEventOwned: async ({ id, userId }) =>
            events.find((e) => String(e._id) === String(id) && e.userId === Number(userId)) || null,
        createEvent: async (payload) => {
            const doc = { _id: new mongoose.Types.ObjectId(), ...payload }
            events.push(doc)
            return doc
        },
        createManyEvents: async (items) => {
            const created = items.map((it) => ({ _id: new mongoose.Types.ObjectId(), ...it }))
            events.push(...created)
            return created
        },
        updateEventOwned: async ({ id, userId, updates }) => {
            const idx = events.findIndex(
                (e) => String(e._id) === String(id) && e.userId === Number(userId)
            )
            if (idx === -1) return null
            const next = { ...events[idx] }
            for (const [k, v] of Object.entries(updates)) {
                if (k === "recurrence.endDate") {
                    next.recurrence = { ...(next.recurrence || {}), endDate: v }
                } else {
                    next[k] = v
                }
            }
            events[idx] = next
            return next
        },
        addExcludedDate: async ({ id, userId, dateStr }) => {
            const ev = events.find(
                (e) => String(e._id) === String(id) && e.userId === Number(userId)
            )
            if (!ev) return null
            ev.excludedDates = Array.from(new Set([...(ev.excludedDates || []), dateStr]))
            return ev
        },
        deleteSeriesOverrides: async ({ seriesId, userId }) => {
            for (let i = events.length - 1; i >= 0; i -= 1) {
                if (
                    String(events[i].seriesId) === String(seriesId) &&
                    events[i].userId === Number(userId)
                ) {
                    events.splice(i, 1)
                }
            }
        },
        deleteEventOwned: async ({ id, userId }) => {
            const idx = events.findIndex(
                (e) => String(e._id) === String(id) && e.userId === Number(userId)
            )
            if (idx === -1) return null
            return events.splice(idx, 1)[0]
        },
        getOrCreateExamPlan: async () => ({
            examName: "Finals",
            course: "CS",
            daysRemaining: 5,
            tasks: [{ id: "t1", title: "Graphs Revision", weight: 3, done: false }],
        }),
    }
}

test("planningService enforces 409 conflict unless force=true, supports series scope=this edits, and cancels reminders on completion", async () => {
    const repo = makeInMemoryPlanningRepo()
    const memoryCache = {
        get: async () => null,
        set: async () => {},
        del: async () => {},
        delByPrefix: async () => {},
    }
    const emitted = []
    const notifSaved = []
    const reminderSvc = createTimetableReminderService({
        EventModel: {
            findOne: ({ _id, userId }) => ({
                lean: async () => repo.findEventOwned({ id: _id, userId }),
            }),
        },
        NotificationModel: {
            create: async (doc) => {
                notifSaved.push(doc)
                return doc
            },
        },
    })

    const svc = createPlanningService({
        planRepo: repo,
        fcRepo: { findDecksByUser: async () => [] },
        quizRepo: { findByUser: async () => [] },
        cache: memoryCache,
        reminderSvc,
    })

    const first = await svc.addTimetableBlock({
        userId: 10,
        payload: {
            title: "Algorithms Lecture",
            type: "lecture",
            startDate: "2026-12-14",
            time: "10:00",
            durationMin: 60,
            recurrence: { freq: "weekly", daysOfWeek: ["Mon"] },
        },
    })

    await assert.rejects(
        () =>
            svc.addTimetableBlock({
                userId: 10,
                payload: {
                    title: "Overlapping Study",
                    startDate: "2026-12-14",
                    time: "10:30",
                    durationMin: 45,
                },
            }),
        (err) => err.statusCode === 409 && Array.isArray(err.conflicts) && err.conflicts.length === 1
    )

    const forced = await svc.addTimetableBlock({
        userId: 10,
        payload: {
            title: "Overlapping Study",
            startDate: "2026-12-14",
            time: "10:30",
            durationMin: 45,
            force: true,
        },
    })
    assert.equal(forced.title, "Overlapping Study")

    // Single-occurrence edit on series
    const override = await svc.updateTimetableBlock({
        id: first._id,
        userId: 10,
        payload: {
            scope: "this",
            instanceDate: "2026-12-21",
            time: "12:00",
            title: "Moved Algo Lecture",
        },
    })
    assert.equal(String(override.seriesId), String(first._id))
    assert.equal(override.originalDate, "2026-12-21")

    // Complete forced block -> reminder check skips finished events
    await svc.updateTimetableBlock({
        id: forced._id,
        userId: 10,
        payload: { status: "completed", actualDurationMin: 45 },
    })

    const remSkip = await reminderSvc.fireReminder({
        eventId: forced._id,
        userId: 10,
        occurrenceDate: "2026-12-14",
        offsetMin: 15,
        io: { to: () => ({ emit: (ev, p) => emitted.push({ ev, p }) }) },
        userSocketMap: new Map([[10, new Set(["s1"])]]),
    })
    assert.equal(remSkip.skipped, true)
    assert.equal(remSkip.reason, "event_finished")
    assert.equal(emitted.length, 0)
    assert.equal(notifSaved.length, 0)

    const analytics = await svc.getTimetableAnalytics(10)
    assert.equal(analytics.completedBlocks, 1)
    assert.equal(analytics.completedHours, 0.8)
})
