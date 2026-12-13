import test from "node:test"
import assert from "node:assert/strict"
import {
    computeEventTimestamps,
    detectConflicts,
    expandEvents,
    findFreeSlots,
} from "../services/timetableRecurrence.js"

test("detectConflicts treats back-to-back touching events (10:00-11:00 and 11:00-12:00) as non-conflicting", () => {
    const first = computeEventTimestamps({
        startDate: "2026-12-14",
        time: "10:00",
        durationMin: 60,
        timezone: "Asia/Kolkata",
    })
    const second = computeEventTimestamps({
        startDate: "2026-12-14",
        time: "11:00",
        durationMin: 60,
        timezone: "Asia/Kolkata",
    })
    const overlapping = computeEventTimestamps({
        startDate: "2026-12-14",
        time: "10:45",
        durationMin: 30,
        timezone: "Asia/Kolkata",
    })

    const existing = [
        { id: "e1", title: "Orgo Lecture", occurrenceDate: "2026-12-14", ...first },
    ]

    assert.equal(detectConflicts(second, existing).length, 0)
    const hits = detectConflicts(overlapping, existing)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].overlapMin, 15)
})

test("expandEvents preserves Jan 31 anchorDay across Feb and Mar and respects excludedDates & overrides", () => {
    const monthly = {
        _id: "series-1",
        title: "Monthly Lab Review",
        startDate: "2026-01-31",
        time: "14:00",
        durationMin: 60,
        timezone: "Asia/Kolkata",
        recurrence: { freq: "monthly", interval: 1, anchorDay: 31, endDate: "2026-04-30" },
        excludedDates: ["2026-02-28"],
    }
    const override = {
        _id: "ovr-1",
        seriesId: "series-1",
        originalDate: "2026-03-31",
        title: "Rescheduled March Lab",
        startDate: "2026-03-31",
        time: "16:00",
        durationMin: 90,
        timezone: "Asia/Kolkata",
        recurrence: { freq: "none" },
    }

    const occs = expandEvents([monthly, override], {
        rangeStart: "2026-01-31",
        rangeEnd: "2026-04-05",
    })

    const dates = occs.map((o) => `${o.occurrenceDate}:${o.title}:${o.time}`)
    assert.ok(dates.includes("2026-01-31:Monthly Lab Review:14:00"))
    assert.ok(!dates.some((d) => d.startsWith("2026-02-28")))
    assert.ok(dates.includes("2026-03-31:Rescheduled March Lab:16:00"))
    assert.equal(occs.filter((o) => o.occurrenceDate === "2026-03-31").length, 1)
})

test("expandEvents captures midnight-crossing events from previous day and detects next-day conflicts", () => {
    const lateNight = {
        _id: "late-1",
        title: "Late Night Mock",
        startDate: "2026-12-14",
        time: "23:00",
        durationMin: 90,
        timezone: "Asia/Kolkata",
        recurrence: { freq: "none" },
    }
    const occs = expandEvents([lateNight], {
        rangeStart: "2026-12-15",
        rangeEnd: "2026-12-15",
    })
    assert.equal(occs.length, 1)

    const earlyNextDay = computeEventTimestamps({
        startDate: "2026-12-15",
        time: "00:15",
        durationMin: 30,
        timezone: "Asia/Kolkata",
    })
    assert.equal(detectConflicts(earlyNextDay, occs).length, 1)
})

test("findFreeSlots handles oversized duration and zero-slot days gracefully", () => {
    const tooLong = findFreeSlots([], {
        from: "2026-12-14",
        to: "2026-12-14",
        durationMin: 900,
        wakeStartMin: 480,
        wakeEndMin: 1200,
    })
    assert.equal(tooLong.slots.length, 0)
    assert.equal(tooLong.diagnostics.reason, "duration_exceeds_daily_window")

    const fullDayBlock = computeEventTimestamps({
        startDate: "2026-12-14",
        time: "07:00",
        durationMin: 720,
        timezone: "Asia/Kolkata",
    })
    const busy = findFreeSlots(
        [{ id: "b1", occurrenceDate: "2026-12-14", ...fullDayBlock }],
        {
            from: "2026-12-14",
            to: "2026-12-14",
            durationMin: 60,
            wakeStartMin: 420,
            wakeEndMin: 1140,
        }
    )
    assert.equal(busy.slots.length, 0)
    assert.equal(busy.diagnostics.reason, "no_free_slots_in_window")
})
