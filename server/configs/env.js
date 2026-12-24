import dotenv from "dotenv"

dotenv.config({ path: `.env.${process.env.NODE_ENV || "development"}` })

export const parseKeyPool = (csvString, singleFallback = "") => {
    const raw = (csvString || singleFallback || "")
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    return Array.from(new Set(raw))
}

export const getEnvConfig = () => ({
    nodeEnv: process.env.NODE_ENV || "development",
    port: Number(process.env.PORT || 3000),
    runEmbeddedWorker: process.env.RUN_EMBEDDED_WORKER === "true",
    groqKeys: parseKeyPool(process.env.LLM_KEYS_GROQ || process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY),
    geminiKeys: parseKeyPool(process.env.LLM_KEYS_GEMINI, process.env.GEMINI_API_KEY),
    nvidiaKeys: parseKeyPool(process.env.LLM_KEYS_NVIDIA, process.env.NVIDIA_DEEPSEEK_API_KEY),
    embeddingProvider: process.env.EMBEDDING_PROVIDER || "api",
    userCacheTtlSeconds: Number(process.env.USER_CACHE_TTL_SECONDS || 300),
    dailyFreeCredits: Number(process.env.DAILY_FREE_CREDITS || 15),
    referralBonusCredits: Number(process.env.REFERRAL_BONUS_CREDITS || 5),
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || "",
    vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || "",
    vapidSubject: process.env.VAPID_SUBJECT || "mailto:support@studeq.app",
    posthogApiKey: process.env.POSTHOG_API_KEY || "",
    posthogHost: process.env.POSTHOG_HOST || "https://us.i.posthog.com",
})
