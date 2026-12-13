import test from "node:test"
import assert from "node:assert/strict"
import { buildTimetableIcs, parseTimetableIcs } from "../services/timetableIcs.js"

test("buildTimetableIcs & parseTimetableIcs round-trip RRULE, VALARM, and escaped text", () => {
    const ics = buildTimetableIcs([
        {
            _id: "ev-1",
            title: "Physics, Optics; Lab",
            course: "Physics II",
            type: "lab",
            startIso: "2026-12-14T09:00:00Z",
            endIso: "2026-12-14T10:30:00Z",
            location: "Room 302, Science Block",
            notes: "Bring lab coat\nCheck laser alignment",
            recurrence: { freq: "weekly", interval: 1, daysOfWeek: ["Mon", "Wed"], endDate: "2027-01-30" },
            reminders: [{ offsetMin: 15, channel: "in_app" }],
        },
    ])

    assert.ok(ics.includes("RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270130T235959Z"))
    assert.ok(ics.includes("BEGIN:VALARM"))

    const parsed = parseTimetableIcs(ics)
    assert.equal(parsed.fatalError, null)
    assert.equal(parsed.events.length, 1)
    assert.ok(parsed.events[0].title.includes("Physics, Optics; Lab"))
    assert.equal(parsed.events[0].durationMin, 90)
    assert.equal(parsed.events[0].recurrence.freq, "weekly")
    assert.deepEqual(parsed.events[0].recurrence.daysOfWeek, ["Mon", "Wed"])
})

test("parseTimetableIcs unfolds CRLF lines, strips XSS, handles VALUE=DATE, and skips malformed VEVENTs", () => {
    const raw = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        "DTSTART;VALUE=DATE:20261220",
        "SUMMARY:<script>alert(1)</script>Finals Week",
        "DESCRIPTION:Study hard",
        "  with folded line",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "SUMMARY:Broken Event Without DTSTART",
        "END:VEVENT",
        "END:VCALENDAR",
    ].join("\r\n")

    const parsed = parseTimetableIcs(raw)
    assert.equal(parsed.events.length, 1)
    assert.equal(parsed.events[0].allDay, true)
    assert.equal(parsed.events[0].title, "Finals Week")
    assert.equal(parsed.events[0].notes, "Study hard with folded line")
    assert.equal(parsed.warnings.length, 1)
})
