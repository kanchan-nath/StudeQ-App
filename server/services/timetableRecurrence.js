const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const DAY_TO_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const MAX_RANGE_DAYS = 90
const MAX_INSTANCES_PER_SERIES = 200

export const pad2 = (n) => String(n).padStart(2, "0")

export const formatDateYmd = (date) => {
    const y = date.getUTCFullYear()
    const m = pad2(date.getUTCMonth() + 1)
    const d = pad2(date.getUTCDate())
    return `${y}-${m}-${d}`
}

export const parseYmd = (ymd) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim())
    if (!m) return null
    const y = Number(m[1])
    const mo = Number(m[2]) - 1
    const d = Number(m[3])
    const dt = new Date(Date.UTC(y, mo, d))
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) return null
    return dt
}

export const addDaysYmd = (ymd, deltaDays) => {
    const dt = parseYmd(ymd)
    if (!dt) return ymd
    dt.setUTCDate(dt.getUTCDate() + deltaDays)
    return formatDateYmd(dt)
}

export const daysInMonth = (year, monthIndexZeroBased) =>
    new Date(Date.UTC(year, monthIndexZeroBased + 1, 0)).getUTCDate()

export const getDayOfWeekYmd = (ymd) => {
    const dt = parseYmd(ymd)
    return dt ? DAY_NAMES[dt.getUTCDay()] : "Mon"
}

export const normalizeTimeHm = (timeStr = "09:00") => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || "").trim())
    if (!m) return "09:00"
    const hh = Math.min(23, Math.max(0, Number(m[1])))
    const mm = Math.min(59, Math.max(0, Number(m[2])))
    return `${pad2(hh)}:${pad2(mm)}`
}

export const timeHmToMinutes = (timeStr = "09:00") => {
    const [hh, mm] = normalizeTimeHm(timeStr).split(":").map(Number)
    return hh * 60 + mm
}

/**
 * Resolves a local wall-clock date ("YYYY-MM-DD") + time ("HH:mm") in an IANA
 * timezone to an exact UTC epoch timestamp (ms), preserving wall-clock time
 * across DST boundaries.
 */
export const wallClockToUtcMs = (ymd, timeHm, timezone = "Asia/Kolkata") => {
    const dt = parseYmd(ymd)
    if (!dt) return Date.now()
    const [hh, mm] = normalizeTimeHm(timeHm).split(":").map(Number)
    const utcGuess = Date.UTC(
        dt.getUTCFullYear(),
        dt.getUTCMonth(),
        dt.getUTCDate(),
        hh,
        mm,
        0,
        0
    )

    try {
        const dtf = new Intl.DateTimeFormat("en-US", {
            timeZone: timezone || "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
        })
        const parts = dtf.formatToParts(new Date(utcGuess))
        const map = {}
        for (const p of parts) {
            if (p.type !== "literal") map[p.type] = Number(p.value)
        }
        const zonedHour = map.hour === 24 ? 0 : map.hour
        const asUtc = Date.UTC(
            map.year,
            map.month - 1,
            map.day,
            zonedHour,
            map.minute,
            map.second || 0,
            0
        )
        const offsetMs = asUtc - utcGuess
        return utcGuess - offsetMs
    } catch {
        // Invalid timezone fallback: treat as IST (+05:30)
        return utcGuess - 330 * 60000
    }
}

export const resolveNextDateForWeekday = (dayName = "Mon", baseDate = new Date()) => {
    const targetIdx = DAY_TO_INDEX[dayName] ?? 1
    const baseYmd = formatDateYmd(baseDate)
    const baseDt = parseYmd(baseYmd)
    const diff = (targetIdx - baseDt.getUTCDay() + 7) % 7
    return addDaysYmd(baseYmd, diff)
}

export const computeEventTimestamps = ({
    startDate,
    day = "Mon",
    time = "09:00",
    durationMin = 50,
    timezone = "Asia/Kolkata",
    allDay = false,
}) => {
    const resolvedDate = parseYmd(startDate) ? startDate : resolveNextDateForWeekday(day)
    const resolvedTime = allDay ? "00:00" : normalizeTimeHm(time)
    const resolvedDuration = allDay ? 1440 : Math.max(5, Math.min(720, Number(durationMin || 50)))
    const startMs = wallClockToUtcMs(resolvedDate, resolvedTime, timezone)
    const endMs = startMs + resolvedDuration * 60000
    return {
        startDate: resolvedDate,
        day: getDayOfWeekYmd(resolvedDate),
        time: resolvedTime,
        durationMin: resolvedDuration,
        startIso: new Date(startMs).toISOString(),
        endIso: new Date(endMs).toISOString(),
        startMs,
        endMs,
    }
}

/**
 * Expands standalone, recurring series, and single-instance override events
 * into concrete occurrences within [rangeStart, rangeEnd] (capped at 90 days
 * and 200 occurrences per series).
 */
export const expandEvents = (events = [], { rangeStart, rangeEnd, maxInstances = MAX_INSTANCES_PER_SERIES } = {}) => {
    const startDt = parseYmd(rangeStart) || parseYmd(formatDateYmd(new Date()))
    const rawEndDt = parseYmd(rangeEnd) || new Date(startDt.getTime() + 6 * 86400000)
    const maxEndDt = new Date(startDt.getTime() + (MAX_RANGE_DAYS - 1) * 86400000)
    const endDt = rawEndDt > maxEndDt ? maxEndDt : rawEndDt

    const startYmd = formatDateYmd(startDt)
    const endYmd = formatDateYmd(endDt)
    // Include 1 day prior so midnight-crossing occurrences from D-1 are captured
    const scanStartYmd = addDaysYmd(startYmd, -1)

    const overridesBySeriesDate = new Set()
    for (const ev of events) {
        if (ev?.seriesId && ev?.originalDate) {
            overridesBySeriesDate.add(`${String(ev.seriesId)}::${ev.originalDate}`)
        }
    }

    const occurrences = []

    for (const ev of events) {
        if (!ev) continue
        const eventId = String(ev._id || ev.id || "")
        const tz = ev.timezone || "Asia/Kolkata"
        const baseDate = parseYmd(ev.startDate)
            ? ev.startDate
            : ev.startIso
              ? formatDateYmd(new Date(ev.startIso))
              : resolveNextDateForWeekday(ev.day || "Mon")
        const timeHm = ev.allDay ? "00:00" : normalizeTimeHm(ev.time || "09:00")
        const durMin = ev.allDay ? 1440 : Math.max(5, Number(ev.durationMin || 50))
        const rec = ev.recurrence || { freq: "none" }
        const freq = rec.freq || "none"

        if (freq === "none") {
            const startMs = wallClockToUtcMs(baseDate, timeHm, tz)
            const endMs = startMs + durMin * 60000
            const rangeStartMs = wallClockToUtcMs(startYmd, "00:00", tz)
            const rangeEndMs = wallClockToUtcMs(addDaysYmd(endYmd, 1), "00:00", tz)
            if (endMs > rangeStartMs && startMs < rangeEndMs) {
                occurrences.push({
                    ...ev,
                    id: eventId,
                    instanceId: `${eventId}::${baseDate}`,
                    occurrenceDate: baseDate,
                    day: getDayOfWeekYmd(baseDate),
                    time: timeHm,
                    durationMin: durMin,
                    startMs,
                    endMs,
                    startIso: new Date(startMs).toISOString(),
                    endIso: new Date(endMs).toISOString(),
                    isRecurringInstance: Boolean(ev.seriesId),
                })
            }
            continue
        }

        const excluded = new Set(Array.isArray(ev.excludedDates) ? ev.excludedDates : [])
        const seriesEndYmd = parseYmd(rec.endDate) && rec.endDate < endYmd ? rec.endDate : endYmd
        const interval = Math.max(1, Number(rec.interval || 1))
        const maxCount = rec.count ? Math.min(maxInstances, Number(rec.count)) : maxInstances
        const daysSet = new Set(
            Array.isArray(rec.daysOfWeek) && rec.daysOfWeek.length
                ? rec.daysOfWeek
                : [getDayOfWeekYmd(baseDate)]
        )

        let producedTotal = 0
        const effectiveStartYmd = baseDate > scanStartYmd ? baseDate : scanStartYmd

        if (freq === "monthly") {
            const baseParsed = parseYmd(baseDate)
            const anchorDay = Number(rec.anchorDay || baseParsed.getUTCDate())
            let year = baseParsed.getUTCFullYear()
            let month = baseParsed.getUTCMonth()
            let guard = 0

            while (guard < 240 && producedTotal < maxCount) {
                guard += 1
                const clampedDay = Math.min(anchorDay, daysInMonth(year, month))
                const occYmd = `${year}-${pad2(month + 1)}-${pad2(clampedDay)}`
                if (occYmd > seriesEndYmd) break
                if (occYmd >= baseDate) {
                    producedTotal += 1
                    const isOverridden = overridesBySeriesDate.has(`${eventId}::${occYmd}`)
                    if (occYmd >= scanStartYmd && !excluded.has(occYmd) && !isOverridden) {
                        const startMs = wallClockToUtcMs(occYmd, timeHm, tz)
                        const endMs = startMs + durMin * 60000
                        const rangeStartMs = wallClockToUtcMs(startYmd, "00:00", tz)
                        const rangeEndMs = wallClockToUtcMs(addDaysYmd(endYmd, 1), "00:00", tz)
                        if (endMs > rangeStartMs && startMs < rangeEndMs) {
                            occurrences.push({
                                ...ev,
                                id: eventId,
                                instanceId: `${eventId}::${occYmd}`,
                                occurrenceDate: occYmd,
                                day: getDayOfWeekYmd(occYmd),
                                time: timeHm,
                                durationMin: durMin,
                                startMs,
                                endMs,
                                startIso: new Date(startMs).toISOString(),
                                endIso: new Date(endMs).toISOString(),
                                isRecurringInstance: true,
                            })
                        }
                    }
                }
                month += interval
                while (month >= 12) {
                    month -= 12
                    year += 1
                }
            }
            continue
        }

        // Daily, Weekly, Biweekly
        const baseEpochDays = Math.floor(parseYmd(baseDate).getTime() / 86400000)
        const weekStep = freq === "biweekly" ? 2 * interval : interval
        let cursorYmd = effectiveStartYmd
        let guard = 0

        while (cursorYmd <= seriesEndYmd && guard < 400 && producedTotal < maxCount) {
            guard += 1
            const cursorDays = Math.floor(parseYmd(cursorYmd).getTime() / 86400000)
            const diffDays = cursorDays - baseEpochDays

            let matches = false
            if (diffDays >= 0) {
                if (freq === "daily") {
                    matches = diffDays % interval === 0
                } else {
                    const weekIndex = Math.floor(diffDays / 7)
                    const dayName = getDayOfWeekYmd(cursorYmd)
                    matches = weekIndex % weekStep === 0 && daysSet.has(dayName)
                }
            }

            if (matches) {
                producedTotal += 1
                const isOverridden = overridesBySeriesDate.has(`${eventId}::${cursorYmd}`)
                if (!excluded.has(cursorYmd) && !isOverridden) {
                    const startMs = wallClockToUtcMs(cursorYmd, timeHm, tz)
                    const endMs = startMs + durMin * 60000
                    const rangeStartMs = wallClockToUtcMs(startYmd, "00:00", tz)
                    const rangeEndMs = wallClockToUtcMs(addDaysYmd(endYmd, 1), "00:00", tz)
                    if (endMs > rangeStartMs && startMs < rangeEndMs) {
                        occurrences.push({
                            ...ev,
                            id: eventId,
                            instanceId: `${eventId}::${cursorYmd}`,
                            occurrenceDate: cursorYmd,
                            day: getDayOfWeekYmd(cursorYmd),
                            time: timeHm,
                            durationMin: durMin,
                            startMs,
                            endMs,
                            startIso: new Date(startMs).toISOString(),
                            endIso: new Date(endMs).toISOString(),
                            isRecurringInstance: true,
                        })
                    }
                }
            }
            cursorYmd = addDaysYmd(cursorYmd, 1)
        }
    }

    occurrences.sort((a, b) => a.startMs - b.startMs)
    return occurrences
}

/**
 * Strict interval overlap check: back-to-back touching events
 * (aEndMs === bStartMs) are NEVER flagged as conflicts.
 */
export const detectConflicts = (
    candidate,
    occurrences = [],
    { ignoreEventId = null, ignoreDate = null } = {}
) => {
    if (!candidate || candidate.allDay) return []
    const candStart = Number(candidate.startMs)
    const candEnd = Number(candidate.endMs)
    if (!Number.isFinite(candStart) || !Number.isFinite(candEnd) || candEnd <= candStart) return []

    const conflicts = []
    for (const occ of occurrences) {
        if (!occ || occ.allDay) continue
        if (occ.status === "skipped" || occ.status === "missed") continue
        if (ignoreEventId && String(occ.id || occ._id) === String(ignoreEventId)) {
            if (!ignoreDate || occ.occurrenceDate === ignoreDate) continue
        }
        const occStart = Number(occ.startMs ?? new Date(occ.startIso).getTime())
        const occEnd = Number(occ.endMs ?? new Date(occ.endIso).getTime())
        if (candStart < occEnd && occStart < candEnd) {
            const overlapMin = Math.round(
                (Math.min(candEnd, occEnd) - Math.max(candStart, occStart)) / 60000
            )
            conflicts.push({
                id: String(occ.id || occ._id || ""),
                title: occ.title,
                type: occ.type || "study_block",
                occurrenceDate: occ.occurrenceDate || "",
                time: occ.time,
                durationMin: occ.durationMin,
                overlapMin,
            })
        }
    }
    return conflicts
}

/**
 * Computes open study slots across [from, to] inside [wakeStartMin, wakeEndMin]
 * using sweep-line interval merging. Never throws on 0 slots or oversized durations.
 */
export const findFreeSlots = (
    occurrences = [],
    {
        from,
        to,
        durationMin = 45,
        wakeStartMin = 420,
        wakeEndMin = 1380,
        timezone = "Asia/Kolkata",
        maxSlots = 30,
    } = {}
) => {
    const safeDur = Math.max(5, Number(durationMin || 45))
    const windowMin = wakeEndMin - wakeStartMin
    if (safeDur > windowMin) {
        return {
            slots: [],
            diagnostics: {
                reason: "duration_exceeds_daily_window",
                requestedDurationMin: safeDur,
                dailyWindowMin: windowMin,
            },
        }
    }

    const startYmd = parseYmd(from) ? from : formatDateYmd(new Date())
    const endYmd = parseYmd(to) ? to : addDaysYmd(startYmd, 6)

    const slots = []
    let busyMinutesTotal = 0
    let cursorYmd = startYmd
    let guard = 0

    while (cursorYmd <= endYmd && guard < MAX_RANGE_DAYS && slots.length < maxSlots) {
        guard += 1
        const dayStartMs = wallClockToUtcMs(
            cursorYmd,
            `${pad2(Math.floor(wakeStartMin / 60))}:${pad2(wakeStartMin % 60)}`,
            timezone
        )
        const dayEndMs = dayStartMs + windowMin * 60000

        const busy = []
        for (const occ of occurrences) {
            if (!occ || occ.allDay) continue
            if (occ.status === "skipped" || occ.status === "missed") continue
            const s = Math.max(dayStartMs, Number(occ.startMs ?? new Date(occ.startIso).getTime()))
            const e = Math.min(dayEndMs, Number(occ.endMs ?? new Date(occ.endIso).getTime()))
            if (e > s) busy.push([s, e])
        }

        busy.sort((a, b) => a[0] - b[0])
        const merged = []
        for (const interval of busy) {
            if (!merged.length || interval[0] > merged[merged.length - 1][1]) {
                merged.push([...interval])
            } else {
                merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], interval[1])
            }
        }

        for (const [s, e] of merged) {
            busyMinutesTotal += Math.round((e - s) / 60000)
        }

        let pointer = dayStartMs
        const gaps = []
        for (const [s, e] of merged) {
            if (s - pointer >= safeDur * 60000) gaps.push([pointer, s])
            pointer = Math.max(pointer, e)
        }
        if (dayEndMs - pointer >= safeDur * 60000) gaps.push([pointer, dayEndMs])

        for (const [gs, ge] of gaps) {
            if (slots.length >= maxSlots) break
            const gapMin = Math.round((ge - gs) / 60000)
            const offsetMin = Math.round((gs - dayStartMs) / 60000) + wakeStartMin
            const hh = Math.floor(offsetMin / 60)
            const mm = offsetMin % 60
            slots.push({
                startDate: cursorYmd,
                day: getDayOfWeekYmd(cursorYmd),
                time: `${pad2(hh)}:${pad2(mm)}`,
                durationMin: safeDur,
                availableGapMin: gapMin,
                startIso: new Date(gs).toISOString(),
                endIso: new Date(gs + safeDur * 60000).toISOString(),
            })
        }

        cursorYmd = addDaysYmd(cursorYmd, 1)
    }

    return {
        slots,
        diagnostics: {
            reason: slots.length ? "ok" : "no_free_slots_in_window",
            busyMinutes: busyMinutesTotal,
            daysScanned: guard,
        },
    }
}
