import {
    DAILY_FREE_CREDITS,
    WELCOME_BONUS_CREDITS,
    REFERRAL_BONUS_CREDITS,
    PRO_MONTHLY_CREDITS,
    PREMIUM_MONTHLY_CREDITS,
    FEATURE_CREDIT_CHART,
} from "./credits.constant.js"

export const SUPPORTED_COUNTRY = "IN"

export const PLAN_CATALOG = Object.freeze({
    free: {
        id: "free",
        name: "Free Scholar",
        badge: "Starter",
        tagline: "Daily AI credits + 50 welcome bonus to get started free.",
        monthlyInr: 0,
        yearlyInr: 0,
        monthlyUsd: 0,
        yearlyUsd: 0,
        dailyCredits: DAILY_FREE_CREDITS,
        monthlyCredits: 0,
        welcomeCredits: WELCOME_BONUS_CREDITS,
        rolloverPercent: 0,
        rolloverCap: 0,
        popular: false,
        features: [
            `${DAILY_FREE_CREDITS} daily AI credits (resets 00:00 UTC)`,
            `${WELCOME_BONUS_CREDITS} one-time Welcome Bonus credits (14-day expiry)`,
            `+${REFERRAL_BONUS_CREDITS} credits each on verified peer referral`,
            "Unlimited manual FSRS flashcards, study rooms & timetable",
        ],
    },
    pro: {
        id: "pro",
        name: "Student Pro",
        badge: "Most Popular",
        tagline: "Built for daily exam prep, cited RAG, and smart quizzes.",
        monthlyInr: 249,
        yearlyInr: 1999,
        monthlyUsd: 7.99,
        yearlyUsd: 59.99,
        dailyCredits: PRO_MONTHLY_CREDITS,
        monthlyCredits: PRO_MONTHLY_CREDITS,
        rolloverPercent: 25,
        rolloverCap: 150,
        popular: true,
        features: [
            `${PRO_MONTHLY_CREDITS} AI credits every month`,
            "25% unused rollover (up to 150 credits into next cycle)",
            "Dual-Host AI Podcasts, Image Occlusion & Exam Planner",
            "Live Quiz Battles, Leaderboards & Priority AI routing",
        ],
    },
    premium: {
        id: "premium",
        name: "Scholar",
        badge: "Power Tier",
        tagline: "High-volume synthesis, deep podcasts & multi-PDF research.",
        monthlyInr: 599,
        yearlyInr: 4999,
        monthlyUsd: 15.99,
        yearlyUsd: 119.99,
        dailyCredits: PREMIUM_MONTHLY_CREDITS,
        monthlyCredits: PREMIUM_MONTHLY_CREDITS,
        rolloverPercent: 25,
        rolloverCap: 450,
        popular: false,
        features: [
            `${PREMIUM_MONTHLY_CREDITS.toLocaleString()} AI credits every month`,
            "25% unused rollover (up to 450 credits into next cycle)",
            "Multi-document cross-PDF RAG & Deep Dive Podcasts",
            "Peer-reviewed DOI citation exports & early model access",
        ],
    },
})

export const TOPUP_PACKS = Object.freeze({
    cram_300: {
        id: "cram_300",
        name: "Exam Cram Pack",
        badge: "One-Time Top-Up",
        credits: 300,
        priceInr: 149,
        priceUsd: 3.99,
        expiryMonths: 12,
        description: "Instant 300 credits for finals week. Valid for 12 months.",
    },
    booster_1000: {
        id: "booster_1000",
        name: "Semester Booster",
        badge: "Best Value Pack",
        credits: 1000,
        priceInr: 399,
        priceUsd: 10.99,
        expiryMonths: 12,
        description: "1,000 extra credits for heavy projects & audio podcasts. Valid for 12 months.",
    },
})

export const COUPONS = Object.freeze({
    SCHOLAR20: { code: "SCHOLAR20", discountPercent: 20, active: true },
})

export { FEATURE_CREDIT_CHART }
