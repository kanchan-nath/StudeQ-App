export const SUPPORTED_COUNTRY = "IN"

export const PLAN_CATALOG = Object.freeze({
    free: {
        id: "free",
        name: "Free Scholar",
        monthlyInr: 0,
        yearlyInr: 0,
        dailyCredits: 15,
        popular: false,
        features: [
            "15 daily AI credits (resets 00:00 UTC)",
            "Unlimited manual FSRS flashcards & quizzes",
            "Cited RAG & Cornell/Bionic Note Studio",
            "+5 credits per verified referral",
        ],
    },
    pro: {
        id: "pro",
        name: "StudeQ Pro",
        monthlyInr: 399,
        yearlyInr: 3830,
        dailyCredits: 250,
        popular: true,
        features: [
            "250 daily AI credits",
            "Dual-Host AI Podcasts + Image Occlusion",
            "Exam Plan Generator & Live Quiz Battles",
            "Priority multi-key LLM routing",
        ],
    },
    premium: {
        id: "premium",
        name: "StudeQ Researcher",
        monthlyInr: 899,
        yearlyInr: 8630,
        dailyCredits: 2000,
        popular: false,
        features: [
            "2,000 daily AI credits",
            "Multi-document cross-PDF RAG synthesis",
            "Peer-reviewed DOI citation exports",
            "Early access to new AI models",
        ],
    },
})

export const COUPONS = Object.freeze({
    SCHOLAR20: { code: "SCHOLAR20", discountPercent: 20, active: true },
})
