/**
 * Pure Streak Freeze & Calendar Study Heatmap Engine (Wave 2B)
 * - 1 Streak Freeze earned per 6 consecutive active days (capped at 3)
 * - Auto-consumes 1 freeze on a single missed day (gap === 2 days)
 * - Resets streak on a 2+ day miss (gap >= 3 days) or when no freeze is available
 */

const pad2 = (n) => String(n).padStart(2, "0")

export const toYmdUtc = (date) => {
    const d = date instanceof Date ? date : new Date(date)
    if (Number.isNaN(d.getTime())) return ""
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

const parseYmdUtc = (ymd) => {
    const [y, m, d] = String(ymd || "").split("-").map(Number)
    if (!y || !m || !d) return null
    return Date.UTC(y, m - 1, d)
}

const diffDaysYmd = (aYmd, bYmd) => {
    const a = parseYmdUtc(aYmd)
    const b = parseYmdUtc(bYmd)
    if (a === null || b === null) return 0
    return Math.round((b - a) / 86400000)
}

const addDaysYmdUtc = (ymd, delta) => {
    const ms = parseYmdUtc(ymd)
    if (ms === null) return ""
    return toYmdUtc(new Date(ms + delta * 86400000))
}

export const evaluateStreakWithFreezes = (
    activityDates = [],
    { todayYmd = toYmdUtc(new Date()), maxFreezes = 3, earnEveryDays = 6 } = {}
) => {
    const uniqueSorted = Array.from(
        new Set(
            (activityDates || [])
                .map((d) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : toYmdUtc(d)))
                .filter(Boolean)
        )
    )
        .filter((d) => !todayYmd || d <= todayYmd)
        .sort()

    if (uniqueSorted.length === 0) {
        return {
            currentStreak: 0,
            longestStreak: 0,
            freezesAvailable: 0,
            freezesEarned: 0,
            freezesUsed: 0,
            freezeDates: [],
            daysUntilNextFreeze: earnEveryDays,
            protectedToday: false,
            maxFreezes,
        }
    }

    let streak = 1
    let longestStreak = 1
    let consecutiveActiveForFreeze = 1
    let freezesAvailable = 0
    let freezesEarned = 0
    let freezesUsed = 0
    const freezeDates = []

    for (let i = 1; i < uniqueSorted.length; i += 1) {
        const prev = uniqueSorted[i - 1]
        const curr = uniqueSorted[i]
        const gap = diffDaysYmd(prev, curr)

        if (gap === 1) {
            streak += 1
            consecutiveActiveForFreeze += 1
            if (consecutiveActiveForFreeze >= earnEveryDays) {
                consecutiveActiveForFreeze = 0
                if (freezesAvailable < maxFreezes) {
                    freezesAvailable += 1
                    freezesEarned += 1
                }
            }
        } else if (gap === 2 && freezesAvailable > 0) {
            freezesAvailable -= 1
            freezesUsed += 1
            freezeDates.push(addDaysYmdUtc(prev, 1))
            streak += 1
            consecutiveActiveForFreeze = 1
        } else {
            streak = 1
            consecutiveActiveForFreeze = 1
        }

        if (streak > longestStreak) longestStreak = streak
    }

    // Check gap from last active date to todayYmd
    const lastDate = uniqueSorted[uniqueSorted.length - 1]
    const gapToToday = todayYmd ? diffDaysYmd(lastDate, todayYmd) : 0
    let currentStreak = streak
    let protectedToday = false

    if (gapToToday === 2) {
        if (freezesAvailable > 0) {
            freezesAvailable -= 1
            freezesUsed += 1
            freezeDates.push(addDaysYmdUtc(lastDate, 1))
            protectedToday = true
        } else {
            currentStreak = 0
            consecutiveActiveForFreeze = 0
        }
    } else if (gapToToday >= 3) {
        currentStreak = 0
        consecutiveActiveForFreeze = 0
    }

    const daysUntilNextFreeze =
        freezesAvailable >= maxFreezes
            ? 0
            : Math.max(1, earnEveryDays - (consecutiveActiveForFreeze % earnEveryDays))

    return {
        currentStreak,
        longestStreak,
        freezesAvailable,
        freezesEarned,
        freezesUsed,
        freezeDates,
        daysUntilNextFreeze,
        protectedToday,
        maxFreezes,
    }
}

export const buildStudyHeatmap = (
    entries = [],
    { weeks = 16, todayYmd = toYmdUtc(new Date()), freezeDates = [] } = {}
) => {
    const safeWeeks = Math.max(4, Math.min(26, Number(weeks) || 16))
    const totalDays = safeWeeks * 7
    const freezeSet = new Set(freezeDates || [])

    const byDate = new Map()
    for (const item of entries || []) {
        const key =
            typeof item === "string"
                ? item.slice(0, 10)
                : item?.date
                ? String(item.date).slice(0, 10)
                : ""
        if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) continue
        const prev = byDate.get(key) || { minutes: 0, count: 0 }
        byDate.set(key, {
            minutes: prev.minutes + Number(item?.minutes || 0),
            count: prev.count + Number(item?.count || (item?.minutes ? 1 : 1)),
        })
    }

    const startYmd = addDaysYmdUtc(todayYmd, -(totalDays - 1))
    const days = []
    let totalMinutes = 0
    let activeDays = 0

    for (let i = 0; i < totalDays; i += 1) {
        const date = addDaysYmdUtc(startYmd, i)
        const stat = byDate.get(date) || { minutes: 0, count: 0 }
        const score = stat.minutes > 0 ? stat.minutes : stat.count * 15
        let level = 0
        if (score >= 90) level = 4
        else if (score >= 50) level = 3
        else if (score >= 25) level = 2
        else if (score > 0) level = 1

        if (score > 0) activeDays += 1
        totalMinutes += stat.minutes

        days.push({
            date,
            minutes: stat.minutes,
            count: stat.count,
            level,
            frozen: freezeSet.has(date),
        })
    }

    return {
        weeks: safeWeeks,
        startDate: startYmd,
        endDate: todayYmd,
        totalMinutes,
        activeDays,
        days,
    }
}
