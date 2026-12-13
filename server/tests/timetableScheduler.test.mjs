import test from "node:test"
import assert from "node:assert/strict"
import { buildAutoSchedulePlan } from "../services/timetableScheduler.js"
import { computeEventTimestamps } from "../services/timetableRecurrence.js"

test("buildAutoSchedulePlan returns empty cleanly when no pending tasks, due decks, or weak topics exist", async () => {
    const res = await buildAutoSchedulePlan({
        examPlan: { tasks: [{ id: "t1", title: "Done", done: true }] },
        decks: [{ id: "d1", title: "Mastered", dueCount: 0, cards: [] }],
        quizzes: [],
        existingOccurrences: [],
        options: { from: "2026-12-14", to: "2026-12-16" },
    })
    assert.equal(res.previewBlocks.length, 0)
    assert.equal(res.meta.reason, "no_pending_study_items")
})

test("buildAutoSchedulePlan falls back deterministically when optional AI throws 429 and respects dailyCapMin", async () => {
    const existingBusy = computeEventTimestamps({
        startDate: "2026-12-14",
        time: "08:00",
        durationMin: 90,
        timezone: "Asia/Kolkata",
    })
    const res = await buildAutoSchedulePlan({
        examPlan: {
            course: "Organic Chemistry",
            tasks: [
                { id: "t1", title: "SN1/SN2 Drills", weight: 3, done: false },
                { id: "t2", title: "E1/E2 Mechanisms", weight: 2, done: false },
            ],
        },
        decks: [{ id: "d1", title: "Orgo Reagents", course: "Organic Chemistry", dueCount: 12 }],
        quizzes: [],
        existingOccurrences: [
            {
                id: "busy-1",
                type: "study_block",
                occurrenceDate: "2026-12-14",
                ...existingBusy,
            },
        ],
        options: {
            from: "2026-12-14",
            to: "2026-12-16",
            dailyCapMin: 120,
            blockDurationMin: 45,
            useAi: true,
        },
        llmAdapter: {
            generateJson: async () => {
                const err = new Error("429 Too Many Requests")
                err.status = 429
                throw err
            },
        },
    })

    assert.equal(res.meta.aiEnhanced, false)
    assert.ok(res.previewBlocks.length >= 2)
    // Day 2026-12-14 already used 90m of 120m cap, so 45m blocks must advance to 2026-12-15+
    const total14 = 90 + res.previewBlocks
        .filter((b) => b.startDate === "2026-12-14")
        .reduce((s, b) => s + b.durationMin, 0)
    assert.ok(total14 <= 120)
    assert.ok(
        res.previewBlocks
            .filter((b) => b.durationMin === 45)
            .every((b) => b.startDate !== "2026-12-14")
    )
})
