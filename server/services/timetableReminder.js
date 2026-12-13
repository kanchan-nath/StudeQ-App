import { Notification } from "../models/notification.model.js"
import { TimetableEvent } from "../models/planning.model.js"
import { expandEvents, formatDateYmd, addDaysYmd } from "./timetableRecurrence.js"
import logger from "../logger/index.js"

const MAX_TIMEOUT_MS = 24 * 60 * 60 * 1000 // 24h cap to prevent 32-bit setTimeout overflow

export const createTimetableReminderService = ({
    EventModel = TimetableEvent,
    NotificationModel = Notification,
} = {}) => {
    // Map<eventId, Map<jobKey, ReturnType<typeof setTimeout>>>
    const activeTimers = new Map()
    // Set<jobKey> for idempotency across edits/reconnects
    const sentJobKeys = new Set()

    const cancelEventReminders = (eventId) => {
        const key = String(eventId || "")
        const map = activeTimers.get(key)
        if (!map) return 0
        let count = 0
        for (const handle of map.values()) {
            clearTimeout(handle)
            count += 1
        }
        activeTimers.delete(key)
        return count
    }

    const fireReminder = async ({
        eventId,
        userId,
        occurrenceDate,
        offsetMin,
        io = null,
        userSocketMap = null,
    }) => {
        const jobKey = `timetable-rem:${eventId}:${occurrenceDate}:${offsetMin}`
        if (sentJobKeys.has(jobKey)) return { skipped: true, reason: "already_sent" }

        // Re-verify event in DB before emitting (handles deleted/completed/moved blocks)
        let ev = null
        try {
            ev = await EventModel.findOne({ _id: eventId, userId: Number(userId) }).lean()
        } catch {
            ev = null
        }
        if (!ev) return { skipped: true, reason: "event_deleted" }
        if (ev.status === "completed" || ev.status === "skipped") {
            return { skipped: true, reason: "event_finished" }
        }
        if (Array.isArray(ev.excludedDates) && ev.excludedDates.includes(occurrenceDate)) {
            return { skipped: true, reason: "occurrence_excluded" }
        }

        sentJobKeys.add(jobKey)
        if (sentJobKeys.size > 5000) {
            const first = sentJobKeys.values().next().value
            sentJobKeys.delete(first)
        }

        const title =
            offsetMin === 0
                ? `Starting now: ${ev.title}`
                : `In ${offsetMin}m: ${ev.title}`
        const deepLink = ev.linkedResource?.deepLinkPath || "/timetable"
        const message = `${ev.course || "General"} · ${ev.time}${ev.location ? ` · ${ev.location}` : ""}`

        let savedNotif = null
        try {
            savedNotif = await NotificationModel.create({
                userId: Number(userId),
                type: "timetable_reminder",
                title,
                message,
                link: deepLink,
                meta: {
                    eventId: String(ev._id || eventId),
                    occurrenceDate,
                    offsetMin,
                    linkedResource: ev.linkedResource || null,
                },
            })
        } catch (err) {
            logger.error("Timetable reminder Notification persist failed (non-fatal):", err?.message)
        }

        const socketPayload = {
            ...(savedNotif?.toObject ? savedNotif.toObject() : savedNotif || {}),
            eventId: String(ev._id || eventId),
            title,
            message,
            link: deepLink,
            type: "timetable_reminder",
        }

        if (io && userSocketMap) {
            const sockets = userSocketMap.get(Number(userId)) || userSocketMap.get(String(userId))
            if (sockets) {
                for (const sid of sockets) {
                    io.to(sid).emit("notification:new", socketPayload)
                    io.to(sid).emit("timetable:reminder", socketPayload)
                }
            }
        }

        return { sent: true, jobKey, notification: socketPayload }
    }

    const scheduleEventReminders = (
        event,
        { io = null, userSocketMap = null, nowMs = Date.now() } = {}
    ) => {
        if (!event) return 0
        const eventId = String(event._id || event.id || "")
        if (!eventId || event.status === "completed" || event.status === "skipped") return 0

        cancelEventReminders(eventId)

        const reminders = Array.isArray(event.reminders) && event.reminders.length
            ? event.reminders
            : [{ offsetMin: 15, channel: "in_app" }]

        const todayYmd = formatDateYmd(new Date(nowMs))
        const tomorrowYmd = addDaysYmd(todayYmd, 1)
        const occurrences = expandEvents([event], { rangeStart: todayYmd, rangeEnd: tomorrowYmd })

        let scheduledCount = 0
        const eventTimers = new Map()

        for (const occ of occurrences) {
            for (const rem of reminders) {
                const offsetMin = Math.max(0, Number(rem.offsetMin ?? 15))
                const triggerAtMs = occ.startMs - offsetMin * 60000
                const delayMs = triggerAtMs - nowMs
                if (delayMs <= 0 || delayMs > MAX_TIMEOUT_MS) continue

                const jobKey = `timetable-rem:${eventId}:${occ.occurrenceDate}:${offsetMin}`
                if (sentJobKeys.has(jobKey) || eventTimers.has(jobKey)) continue

                const handle = setTimeout(() => {
                    eventTimers.delete(jobKey)
                    fireReminder({
                        eventId,
                        userId: event.userId,
                        occurrenceDate: occ.occurrenceDate,
                        offsetMin,
                        io,
                        userSocketMap,
                    }).catch((err) => logger.error("Timetable reminder error:", err?.message))
                }, delayMs)
                if (typeof handle.unref === "function") handle.unref()
                eventTimers.set(jobKey, handle)
                scheduledCount += 1
            }
        }

        if (eventTimers.size > 0) {
            activeTimers.set(eventId, eventTimers)
        }
        return scheduledCount
    }

    return {
        scheduleEventReminders,
        cancelEventReminders,
        fireReminder,
        getActiveTimerCount: (eventId) => activeTimers.get(String(eventId || ""))?.size || 0,
    }
}

export const timetableReminderService = createTimetableReminderService()
