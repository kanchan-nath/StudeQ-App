export const DAILY_FREE_CREDITS = Number(process.env.DAILY_FREE_CREDITS || 15)
export const WELCOME_BONUS_CREDITS = Number(process.env.WELCOME_BONUS_CREDITS || 50)
export const WELCOME_BONUS_TTL_DAYS = 14

export const REFERRAL_BONUS_CREDITS = Number(process.env.REFERRAL_BONUS_CREDITS || 100)
export const REFERRAL_BONUS_TTL_DAYS = 30
export const MAX_REFERRALS_PER_MONTH = 10

export const PRO_MONTHLY_CREDITS = 600
export const PREMIUM_MONTHLY_CREDITS = 1800
export const PLAN_ROLLOVER_RATIO = 0.25

// Kept for backward compatibility with daily limit helpers
export const PRO_DAILY_CREDITS = PRO_MONTHLY_CREDITS
export const PREMIUM_DAILY_CREDITS = PREMIUM_MONTHLY_CREDITS

export const BUCKET_PRIORITY = Object.freeze({
    daily: 1,
    welcome: 2,
    referral: 3,
    plan_rollover: 4,
    plan_monthly: 5,
    topup: 6,
    bonus: 3,
})

export const CREDIT_COSTS = Object.freeze({
    NOTE_SYNTHESIS: 8,
    MINDMAP_GENERATE: 4,
    NOTES_BUNDLE: 10,
    QUIZ_GENERATE: 6,
    QUIZ_DEEP_GENERATE: 10,
    FLASHCARD_GENERATE: 5,
    FLASHCARD_LARGE_GENERATE: 8,
    PDF_UPLOAD: 5,
    RAG_QUERY: 2,
    PODCAST_GENERATE: 50,
    PODCAST_DEEP_GENERATE: 90,
    ROOM_QUIZ_BATTLE: 8,
    ROOM_AI_TUTOR: 2,
    TUTOR_TURN: 2,
    DOI_SEARCH: 2,
    OCR_EXTRACT: 8,
    EXAM_PLAN: 6,
    TIMETABLE_AUTO_SCHEDULE: 6,
})

export const FEATURE_CREDIT_CHART = Object.freeze([
    { category: "Notes & Maps", action: "Manual Note / Mind Map Edit", cost: 0, note: "Always free" },
    { category: "Notes & Maps", action: "AI Structured Notes (Topic / PDF)", cost: CREDIT_COSTS.NOTE_SYNTHESIS, note: "Cornell / Bionic / Outline" },
    { category: "Notes & Maps", action: "AI Mind Map Generation", cost: CREDIT_COSTS.MINDMAP_GENERATE, note: "From notes or topic" },
    { category: "Notes & Maps", action: "AI Notes + Mind Map Bundle", cost: CREDIT_COSTS.NOTES_BUNDLE, note: "Save 2 credits" },
    { category: "Quizzes", action: "AI Practice Quiz (10–15 Qs)", cost: CREDIT_COSTS.QUIZ_GENERATE, note: "Adaptive + explanations" },
    { category: "Quizzes", action: "AI Deep Exam Quiz (25–30 Qs)", cost: CREDIT_COSTS.QUIZ_DEEP_GENERATE, note: "Full mock test" },
    { category: "Flashcards", action: "Manual Cards & FSRS Review", cost: 0, note: "Unlimited free review" },
    { category: "Flashcards", action: "AI Flashcard Deck (10–20 cards)", cost: CREDIT_COSTS.FLASHCARD_GENERATE, note: "Cloze + Q/A" },
    { category: "RAG Notebook", action: "PDF / Document Ingest (up to 25p)", cost: CREDIT_COSTS.PDF_UPLOAD, note: "Indexed with citations" },
    { category: "RAG Notebook", action: "Cited RAG Chat Query", cost: CREDIT_COSTS.RAG_QUERY, note: "Inline page citations" },
    { category: "Audio Podcasts", action: "Short AI Study Podcast (4–5 min)", cost: CREDIT_COSTS.PODCAST_GENERATE, note: "Dual-host neural audio" },
    { category: "Audio Podcasts", action: "Deep Dive Podcast (8–10 min)", cost: CREDIT_COSTS.PODCAST_DEEP_GENERATE, note: "Extended dual-host audio" },
    { category: "Study Rooms", action: "Create / Join Room, Chat & Timer", cost: 0, note: "Always free" },
    { category: "Study Rooms", action: "Live AI Quiz Battle & Leaderboard", cost: CREDIT_COSTS.ROOM_QUIZ_BATTLE, note: "Host pays · joiners free" },
    { category: "Study Rooms", action: "Room @AI Tutor Question", cost: CREDIT_COSTS.ROOM_AI_TUTOR, note: "Asker pays" },
    { category: "Timetable", action: "Manual Schedule & Countdowns", cost: 0, note: "Always free" },
    { category: "Timetable", action: "AI Auto-Schedule / Exam Plan", cost: CREDIT_COSTS.TIMETABLE_AUTO_SCHEDULE, note: "Conflict-free study plan" },
    { category: "Vision & OCR", action: "AI Diagram / Handwriting OCR", cost: CREDIT_COSTS.OCR_EXTRACT, note: "Image occlusion & LaTeX" },
])

export const getPlanDailyLimit = (planId = "free") => {
    if (planId === "premium") return PREMIUM_MONTHLY_CREDITS
    if (planId === "pro") return PRO_MONTHLY_CREDITS
    return DAILY_FREE_CREDITS
}

export const getPlanMonthlyCredits = (planId = "free") => {
    if (planId === "premium") return PREMIUM_MONTHLY_CREDITS
    if (planId === "pro") return PRO_MONTHLY_CREDITS
    return 0
}
