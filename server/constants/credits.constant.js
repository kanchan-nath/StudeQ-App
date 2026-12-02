export const DAILY_FREE_CREDITS = Number(process.env.DAILY_FREE_CREDITS || 15)
export const PRO_DAILY_CREDITS = 250
export const PREMIUM_DAILY_CREDITS = 2000
export const REFERRAL_BONUS_CREDITS = Number(process.env.REFERRAL_BONUS_CREDITS || 5)

export const CREDIT_COSTS = Object.freeze({
    NOTE_SYNTHESIS: 2,
    MINDMAP_GENERATE: 1,
    QUIZ_GENERATE: 2,
    FLASHCARD_GENERATE: 1,
    PDF_UPLOAD: 3,
    RAG_QUERY: 1,
    PODCAST_GENERATE: 4,
    TUTOR_TURN: 1,
    DOI_SEARCH: 1,
    OCR_EXTRACT: 2,
    EXAM_PLAN: 2,
})

export const getPlanDailyLimit = (planId = "free") => {
    if (planId === "premium") return PREMIUM_DAILY_CREDITS
    if (planId === "pro") return PRO_DAILY_CREDITS
    return DAILY_FREE_CREDITS
}
