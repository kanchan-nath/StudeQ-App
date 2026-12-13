import { pad2, getDayOfWeekYmd, parseYmd, formatDateYmd } from "./timetableRecurrence.js"

const MAX_ICS_BYTES = 1_048_576
const MAX_IMPORT_EVENTS = 500

const FREQ_TO_ICS = {
    daily: "DAILY",
    weekly: "WEEKLY",
    biweekly: "WEEKLY;INTERVAL=2",
    monthly: "MONTHLY",
}

const DAY_TO_ICS = {
    Sun: "SU",
    Mon: "MO",
    Tue: "TU",
    Wed: "WE",
    Thu: "TH",
    Fri: "FR",
    Sat: "SA",
}

const ICS_TO_DAY = {
    SU: "Sun",
    MO: "Mon",
    TU: "Tue",
    WE: "Wed",
    TH: "Thu",
    FR: "Fri",
    SA: "Sat",
}

const escapeIcs = (value = "") =>
    String(value)
        .replace(/\\/g, "\\\\")
        .replace(/\n/g, "\\n")
        .replace(/,/g, "\\,")
        .replace(/;/g, "\\;")

const unescapeIcs = (value = "") =>
    String(value || "")
        .replace(/\\n|\\N/g, "\n")
        .replace(/\\,/g, ",")
        .replace(/\\;/g, ";")
        .replace(/\\\\/g, "\\")

const stripUnsafeText = (value = "") =>
    String(value || "")
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
        .replace(/<\/?[a-z][^>]*>/gi, "")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim()

const toUtcStamp = (input) =>
    new Date(input).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")

const foldLine = (line) => {
    if (line.length <= 75) return line
    const chunks = [line.slice(0, 75)]
    let i = 75
    while (i < line.length) {
        chunks.push(" " + line.slice(i, i + 74))
        i += 74
    }
    return chunks.join("\r\n")
}

export const buildTimetableIcs = (events = []) => {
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
        lines.push(foldLine(`SUMMARY:${escapeIcs(ev.title)} (${escapeIcs(ev.course || "Study")})`))
        if (ev.location) lines.push(foldLine(`LOCATION:${escapeIcs(ev.location)}`))
        if (ev.notes) lines.push(foldLine(`DESCRIPTION:${escapeIcs(ev.notes)}`))
        if (ev.type) lines.push(`CATEGORIES:${escapeIcs(String(ev.type).toUpperCase())}`)

        const rec = ev.recurrence
        if (rec?.freq && rec.freq !== "none" && FREQ_TO_ICS[rec.freq]) {
            let rrule = `RRULE:FREQ=${FREQ_TO_ICS[rec.freq]}`
            if (rec.freq !== "biweekly" && Number(rec.interval || 1) > 1) {
                rrule += `;INTERVAL=${Number(rec.interval)}`
            }
            if ((rec.freq === "weekly" || rec.freq === "biweekly") && rec.daysOfWeek?.length) {
                const byday = rec.daysOfWeek.map((d) => DAY_TO_ICS[d]).filter(Boolean).join(",")
                if (byday) rrule += `;BYDAY=${byday}`
            }
            if (rec.endDate && parseYmd(rec.endDate)) {
                rrule += `;UNTIL=${rec.endDate.replace(/-/g, "")}T235959Z`
            } else if (rec.count) {
                rrule += `;COUNT=${Number(rec.count)}`
            }
            lines.push(rrule)
        }

        if (Array.isArray(ev.excludedDates) && ev.excludedDates.length) {
            const exdates = ev.excludedDates
                .filter((d) => parseYmd(d))
                .map((d) => `${d.replace(/-/g, "")}T000000Z`)
            if (exdates.length) lines.push(foldLine(`EXDATE:${exdates.join(",")}`))
        }

        if (Array.isArray(ev.reminders) && ev.reminders.length) {
            const offset = Number(ev.reminders[0].offsetMin ?? 15)
            lines.push("BEGIN:VALARM")
            lines.push("ACTION:DISPLAY")
            lines.push(`DESCRIPTION:${escapeIcs(ev.title)}`)
            lines.push(`TRIGGER:-PT${Math.max(0, offset)}M`)
            lines.push("END:VALARM")
        }

        lines.push("END:VEVENT")
    }

    lines.push("END:VCALENDAR")
    return lines.join("\r\n")
}

const parseIcsDate = (rawValue = "", params = "") => {
    const clean = String(rawValue || "").trim()
    const isDateOnly = /VALUE=DATE/i.test(params) || /^\d{8}$/.test(clean)
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(clean)
    if (!m) return null
    const ymd = `${m[1]}-${m[2]}-${m[3]}`
    if (!parseYmd(ymd)) return null
    if (isDateOnly || !m[4]) {
        return { ymd, time: "00:00", allDay: true, utc: false }
    }
    const hh = Number(m[4])
    const mm = Number(m[5])
    return {
        ymd,
        time: `${pad2(hh)}:${pad2(mm)}`,
        allDay: false,
        utc: Boolean(m[7]),
        iso: m[7] ? `${ymd}T${pad2(hh)}:${pad2(mm)}:${pad2(Number(m[6] || 0))}Z` : null,
    }
}

const parseDurationIso = (dur = "") => {
    const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/i.exec(String(dur || "").trim())
    if (!m) return null
    return Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
}

export const parseTimetableIcs = (icsText = "", { defaultTimezone = "Asia/Kolkata", defaultCourse = "Imported" } = {}) => {
    const raw = String(icsText || "")
    if (Buffer.byteLength(raw, "utf8") > MAX_ICS_BYTES) {
        return { events: [], warnings: ["ICS file exceeds 1 MB limit"], fatalError: "ICS file exceeds 1 MB limit" }
    }
    const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
    // RFC 5545 line unfolding: newline followed by single space or tab
    const unfolded = normalized.replace(/\n[ \t]/g, "")
    const lines = unfolded.split("\n").map((l) => l.trim()).filter(Boolean)

    if (!lines.some((l) => l.toUpperCase() === "BEGIN:VCALENDAR")) {
        return { events: [], warnings: ["Missing BEGIN:VCALENDAR header"], fatalError: "Invalid .ics calendar file" }
    }

    const events = []
    const warnings = []
    let current = null
    let inAlarm = false

    for (const line of lines) {
        const upper = line.toUpperCase()
        if (upper === "BEGIN:VEVENT") {
            current = {}
            inAlarm = false
            continue
        }
        if (upper === "BEGIN:VALARM") {
            inAlarm = true
            continue
        }
        if (upper === "END:VALARM") {
            inAlarm = false
            continue
        }
        if (upper === "END:VEVENT") {
            if (current) {
                if (events.length >= MAX_IMPORT_EVENTS) {
                    warnings.push(`Reached max ${MAX_IMPORT_EVENTS} events cap; remaining skipped`)
                    current = null
                    break
                }
                const startParsed = parseIcsDate(current.dtstart?.val, current.dtstart?.params)
                if (!startParsed) {
                    warnings.push(`Skipped event "${current.summary || "Untitled"}": invalid or missing DTSTART`)
                } else {
                    const endParsed = current.dtend ? parseIcsDate(current.dtend.val, current.dtend.params) : null
                    let durationMin = startParsed.allDay ? 1440 : 60
                    if (endParsed && !startParsed.allDay) {
                        const sMs = Date.parse(`${startParsed.ymd}T${startParsed.time}:00Z`)
                        const eMs = Date.parse(`${endParsed.ymd}T${endParsed.time}:00Z`)
                        if (Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs) {
                            durationMin = Math.min(720, Math.max(5, Math.round((eMs - sMs) / 60000)))
                        } else if (eMs < sMs) {
                            warnings.push(`Skipped event "${current.summary || "Untitled"}": DTEND precedes DTSTART`)
                            current = null
                            continue
                        }
                    } else if (current.duration) {
                        const dMin = parseDurationIso(current.duration)
                        if (dMin && dMin >= 5) durationMin = Math.min(720, dMin)
                    }

                    const title = stripUnsafeText(unescapeIcs(current.summary || "Imported Class")).slice(0, 120)
                    const location = stripUnsafeText(unescapeIcs(current.location || "Imported Calendar")).slice(0, 80)
                    const notes = stripUnsafeText(unescapeIcs(current.description || "")).slice(0, 500)

                    let recurrence = { freq: "none" }
                    if (current.rrule) {
                        const parts = Object.fromEntries(
                            current.rrule.split(";").map((kv) => kv.split("=").map((s) => s.trim().toUpperCase()))
                        )
                        const f = parts.FREQ
                        const interval = Number(parts.INTERVAL || 1)
                        const daysOfWeek = (parts.BYDAY || "")
                            .split(",")
                            .map((d) => ICS_TO_DAY[d])
                            .filter(Boolean)
                        let endDate = ""
                        if (parts.UNTIL && /^\d{8}/.test(parts.UNTIL)) {
                            const u = parts.UNTIL.slice(0, 8)
                            const ymd = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`
                            if (parseYmd(ymd)) endDate = ymd
                        }
                        if (f === "DAILY") recurrence = { freq: "daily", interval, daysOfWeek: [], endDate }
                        else if (f === "WEEKLY" && interval === 2) recurrence = { freq: "biweekly", interval: 1, daysOfWeek, endDate }
                        else if (f === "WEEKLY") recurrence = { freq: "weekly", interval, daysOfWeek, endDate }
                        else if (f === "MONTHLY") recurrence = { freq: "monthly", interval, daysOfWeek: [], endDate }
                    }

                    events.push({
                        title: title || "Imported Class",
                        course: defaultCourse,
                        type: /exam|midterm|final/i.test(title)
                            ? "exam"
                            : /lab/i.test(title)
                              ? "lab"
                              : "lecture",
                        day: getDayOfWeekYmd(startParsed.ymd),
                        startDate: startParsed.ymd,
                        time: startParsed.time,
                        durationMin,
                        timezone: defaultTimezone,
                        allDay: startParsed.allDay,
                        location: location || "Imported Calendar",
                        notes,
                        recurrence,
                        source: "ics_import",
                    })
                }
            }
            current = null
            continue
        }

        if (!current || inAlarm) continue
        const colonIdx = line.indexOf(":")
        if (colonIdx === -1) continue
        const keyPart = line.slice(0, colonIdx)
        const valPart = line.slice(colonIdx + 1)
        const [rawProp, ...paramParts] = keyPart.split(";")
        const prop = rawProp.toUpperCase()
        const params = paramParts.join(";")

        if (prop === "DTSTART") current.dtstart = { val: valPart, params }
        else if (prop === "DTEND") current.dtend = { val: valPart, params }
        else if (prop === "DURATION") current.duration = valPart
        else if (prop === "SUMMARY") current.summary = valPart
        else if (prop === "LOCATION") current.location = valPart
        else if (prop === "DESCRIPTION") current.description = valPart
        else if (prop === "RRULE") current.rrule = valPart
    }

    return {
        events,
        warnings,
        fatalError: events.length === 0 && warnings.length === 0 ? "No VEVENT entries found in .ics file" : null,
    }
}
