import {
    addDaysYmd,
    formatDateYmd,
    getDayOfWeekYmd,
    parseYmd,
    findFreeSlots,
    timeHmToMinutes,
} from "./timetableRecurrence.js"

const WINDOW_RANGES = {
    morning: [360, 720], // 06:00 - 12:00
    afternoon: [720, 1050], // 12:00 - 17:30
    evening: [1050, 1380], // 17:30 - 23:00
    any: [420, 1380], // 07:00 - 23:00
}

/**
 * Deterministic-first Auto-Scheduler:
 * Collects uncompleted Exam Plan tasks, due FSRS flashcard decks, and weak quiz topics,
 * scores them by urgency, and packs them into verified free slots respecting daily caps.
 * Optional AI pass only polishes block titles/notes inside a 4s timeout with silent fallback.
 */
export const buildAutoSchedulePlan = async ({
    examPlan = null,
    decks = [],
    quizzes = [],
    existingOccurrences = [],
    options = {},
    llmAdapter = null,
} = {}) => {
    const startYmd = parseYmd(options.from) ? options.from : formatDateYmd(new Date())
    const endYmd = parseYmd(options.to) ? options.to : addDaysYmd(startYmd, 6)
    const dailyCapMin = Math.max(30, Math.min(720, Number(options.dailyCapMin || 240)))
    const blockDur = Math.max(15, Math.min(180, Number(options.blockDurationMin || 45)))
    const preferredWindow = options.preferredWindow || "any"
    const timezone = options.timezone || "Asia/Kolkata"

    // 1. Gather candidate study items deterministically
    const candidates = []

    const pendingTasks = (examPlan?.tasks || []).filter((t) => !t.done)
    for (const task of pendingTasks) {
        candidates.push({
            priority: Number(task.weight || 2) * 20 + 40,
            title: task.title,
            course: examPlan?.course || "General",
            type: "study_block",
            durationMin: blockDur,
            notes: `Exam Plan milestone (due ${task.due || "soon"})`,
            linkedResource: {
                kind: "focus_timer",
                resourceId: String(task.id || ""),
                label: task.title,
                deepLinkPath: "/exam-plan",
            },
        })
    }

    for (const deck of decks || []) {
        const dueCount =
            typeof deck.dueCount === "number"
                ? deck.dueCount
                : (deck.cards || []).filter((c) => c.dueNow !== false).length
        if (dueCount > 0) {
            const estMin = Math.min(blockDur, Math.max(20, Math.ceil((dueCount * 20) / 60 / 5) * 5))
            candidates.push({
                priority: Math.min(95, 50 + dueCount * 3),
                title: `FSRS Review: ${deck.title}`,
                course: deck.course || "General",
                type: "fsrs_review",
                durationMin: estMin,
                notes: `${dueCount} due spaced-repetition cards`,
                linkedResource: {
                    kind: "flashcard_deck",
                    resourceId: String(deck._id || deck.id || ""),
                    label: deck.title,
                    deepLinkPath: `/flashcards/${String(deck._id || deck.id || "")}/study`,
                },
            })
        }
    }

    for (const quiz of quizzes || []) {
        const weakTopics = quiz.lastAttempt?.weakTopics || []
        if (weakTopics.length > 0) {
            candidates.push({
                priority: 75,
                title: `Remediate: ${weakTopics[0]} (${quiz.title})`,
                course: quiz.course || "General",
                type: "study_block",
                durationMin: blockDur,
                notes: `Weak quiz topics: ${weakTopics.slice(0, 3).join(", ")}`,
                linkedResource: {
                    kind: "quiz",
                    resourceId: String(quiz._id || quiz.id || ""),
                    label: quiz.title,
                    deepLinkPath: `/quizzes/${String(quiz._id || quiz.id || "")}/run`,
                },
            })
        }
    }

    if (candidates.length === 0) {
        return {
            previewBlocks: [],
            unplacedItems: [],
            meta: {
                reason: "no_pending_study_items",
                aiEnhanced: false,
                totalScheduledMin: 0,
            },
        }
    }

    candidates.sort((a, b) => b.priority - a.priority)

    // Track already-scheduled study minutes per day so dailyCapMin is never exceeded
    const studyTypes = new Set(["study_block", "fsrs_review", "exam"])
    const usedStudyMinByDate = {}
    for (const occ of existingOccurrences) {
        if (!occ || occ.status === "skipped" || occ.status === "missed") continue
        if (studyTypes.has(occ.type || "study_block") && occ.occurrenceDate) {
            usedStudyMinByDate[occ.occurrenceDate] =
                (usedStudyMinByDate[occ.occurrenceDate] || 0) + Number(occ.durationMin || 0)
        }
    }

    const [wakeStartMin, wakeEndMin] = WINDOW_RANGES[preferredWindow] || WINDOW_RANGES.any
    const simulatedOccurrences = [...existingOccurrences]
    const previewBlocks = []
    const unplacedItems = []

    for (const item of candidates.slice(0, 25)) {
        const { slots } = findFreeSlots(simulatedOccurrences, {
            from: startYmd,
            to: endYmd,
            durationMin: item.durationMin,
            wakeStartMin,
            wakeEndMin,
            timezone,
            maxSlots: 40,
        })

        const chosen = slots.find(
            (slot) => (usedStudyMinByDate[slot.startDate] || 0) + item.durationMin <= dailyCapMin
        )

        if (!chosen) {
            unplacedItems.push({
                title: item.title,
                course: item.course,
                reason: slots.length === 0 ? "no_fitting_gap" : "daily_cap_reached",
            })
            continue
        }

        usedStudyMinByDate[chosen.startDate] =
            (usedStudyMinByDate[chosen.startDate] || 0) + item.durationMin

        const block = {
            title: item.title,
            course: item.course,
            type: item.type,
            status: "scheduled",
            day: chosen.day || getDayOfWeekYmd(chosen.startDate),
            startDate: chosen.startDate,
            time: chosen.time,
            durationMin: item.durationMin,
            timezone,
            startIso: chosen.startIso,
            endIso: chosen.endIso,
            location: "StudeQ Focus Studio",
            notes: item.notes,
            linkedResource: item.linkedResource,
            reminders: [{ offsetMin: 15, channel: "in_app" }],
            source: "auto_scheduler",
        }

        previewBlocks.push(block)
        simulatedOccurrences.push({
            ...block,
            occurrenceDate: chosen.startDate,
            startMs: new Date(chosen.startIso).getTime(),
            endMs: new Date(chosen.endIso).getTime(),
        })
    }

    // Optional AI refinement (only refines titles/notes; never breaks deterministic placement)
    let aiEnhanced = false
    if (options.useAi && previewBlocks.length > 0 && typeof llmAdapter?.generateJson === "function") {
        try {
            const concise = previewBlocks.slice(0, 12).map((b, idx) => ({
                idx,
                title: b.title,
                course: b.course,
                type: b.type,
                day: b.day,
                time: b.time,
            }))
            const aiPromise = llmAdapter.generateJson({
                systemPrompt:
                    "You optimize student study block titles for clarity and motivation. Return JSON { items: [{ idx, title, notes }] } keeping exact idx values.",
                userPrompt: JSON.stringify(concise),
                maxTokens: 500,
            })
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error("AI timeout")), 4000)
            )
            const aiRes = await Promise.race([aiPromise, timeoutPromise])
            if (Array.isArray(aiRes?.items)) {
                for (const patch of aiRes.items) {
                    const target = previewBlocks[patch?.idx]
                    if (target && typeof patch.title === "string" && patch.title.trim()) {
                        target.title = patch.title.trim().slice(0, 120)
                        if (typeof patch.notes === "string" && patch.notes.trim()) {
                            target.notes = patch.notes.trim().slice(0, 300)
                        }
                        aiEnhanced = true
                    }
                }
            }
        } catch {
            // Silent deterministic fallback on 429/413/timeout
            aiEnhanced = false
        }
    }

    // Sort chronologically for clean preview rendering
    previewBlocks.sort(
        (a, b) =>
            a.startDate.localeCompare(b.startDate) ||
            timeHmToMinutes(a.time) - timeHmToMinutes(b.time)
    )

    return {
        previewBlocks,
        unplacedItems,
        meta: {
            reason: previewBlocks.length ? "ok" : "no_available_slots",
            aiEnhanced,
            totalScheduledMin: previewBlocks.reduce((s, b) => s + b.durationMin, 0),
        },
    }
}
