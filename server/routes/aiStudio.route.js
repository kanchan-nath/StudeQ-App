import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiResponse, ApiError } from "../utils/Async.js"
import { UserAiPreferences } from "../models/userAiPreferences.model.js"
import { UserFeedback } from "../models/feedback.model.js"
import { TUTOR_PERSONAS, SUPPORTED_LANGUAGES } from "../utils/tutorPrompt.util.js"
import { gradeEssayWithFallback } from "../utils/essayGrader.util.js"
import { generateSlideDeckFromText, exportSlideDeckHtml } from "../utils/slideDeck.util.js"
import { validateAndRedeemPromoCode } from "../utils/promoCode.util.js"
import { slideDeckBodySchema } from "../validators/batch2.validator.js"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"

const router = Router()

const DEFAULT_PREFS = {
    memoryItems: [],
    customRules: "",
    defaultPersona: "mentor",
    guidedModeDefault: false,
    defaultLanguage: "en",
    redeemedPromoCodes: [],
}

router.get(
    "/users/ai-preferences",
    verifyJWT,
    asyncHandler(async (req, res) => {
        const userId = Number(req.user.id)
        const doc = await UserAiPreferences.findOne({ userId }).lean()
        return res
            .status(200)
            .json(new ApiResponse(200, doc ? { ...DEFAULT_PREFS, ...doc } : { userId, ...DEFAULT_PREFS }, "AI preferences fetched"))
    })
)

router.put(
    "/users/ai-preferences",
    verifyJWT,
    asyncHandler(async (req, res) => {
        const userId = Number(req.user.id)
        const body = req.body || {}
        const update = {}

        if (Array.isArray(body.memoryItems)) {
            update.memoryItems = body.memoryItems
                .map((m) => String(m || "").trim())
                .filter(Boolean)
                .slice(0, 20)
        }
        if (typeof body.customRules === "string") {
            update.customRules = body.customRules.trim().slice(0, 2000)
        }
        if (typeof body.defaultPersona === "string" && TUTOR_PERSONAS[body.defaultPersona]) {
            update.defaultPersona = body.defaultPersona
        }
        if (typeof body.guidedModeDefault === "boolean") {
            update.guidedModeDefault = body.guidedModeDefault
        }
        if (typeof body.defaultLanguage === "string" && SUPPORTED_LANGUAGES[body.defaultLanguage]) {
            update.defaultLanguage = body.defaultLanguage
        }

        const saved = await UserAiPreferences.findOneAndUpdate(
            { userId },
            { $set: update, $setOnInsert: { userId } },
            { upsert: true, new: true }
        ).lean()

        return res.status(200).json(new ApiResponse(200, { ...DEFAULT_PREFS, ...saved }, "AI preferences updated"))
    })
)

router.post(
    "/ai/grade-essay",
    verifyJWT,
    asyncHandler(async (req, res) => {
        const { essayText = "", prompt = "", rubricNotes = "" } = req.body || {}
        if (!String(essayText || "").trim()) {
            throw new ApiError(400, "Please provide essayText to grade.")
        }
        const result = await gradeEssayWithFallback({
            essayText,
            prompt,
            rubricNotes,
            llm: defaultLlmRouter,
        })
        return res.status(200).json(new ApiResponse(200, result, "Essay graded"))
    })
)

router.post(
    "/ai/slide-deck",
    verifyJWT,
    asyncHandler(async (req, res) => {
        const parsed = slideDeckBodySchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const { title, sourceText, slideCount, language } = parsed.data
        const deck = generateSlideDeckFromText({
            title: title || "Study Presentation",
            sourceText,
            slideCount,
            language,
        })
        const html = exportSlideDeckHtml(deck)
        return res.status(200).json(new ApiResponse(200, { deck, html }, "Slide deck generated"))
    })
)

router.post(
    "/users/redeem-code",
    verifyJWT,
    asyncHandler(async (req, res) => {
        const userId = Number(req.user.id)
        const { code = "" } = req.body || {}
        const existing = await UserAiPreferences.findOne({ userId }).lean()
        const result = validateAndRedeemPromoCode({
            code,
            redeemedCodes: existing?.redeemedPromoCodes || [],
        })
        if (!result.valid) {
            throw new ApiError(400, result.error)
        }
        await UserAiPreferences.findOneAndUpdate(
            { userId },
            { $addToSet: { redeemedPromoCodes: result.code }, $setOnInsert: { userId } },
            { upsert: true, new: true }
        )
        return res.status(200).json(new ApiResponse(200, result, result.message))
    })
)

router.post(
    "/users/feedback",
    verifyJWT,
    asyncHandler(async (req, res) => {
        const userId = Number(req.user.id)
        const { category = "feature", rating = 5, message = "", pageContext = "settings" } = req.body || {}
        const cleanMsg = String(message || "").trim()
        if (cleanMsg.length < 5) {
            throw new ApiError(400, "Feedback message must be at least 5 characters.")
        }
        const allowed = ["bug", "feature", "content", "billing", "other"]
        const safeCategory = allowed.includes(category) ? category : "other"
        const safeRating = Math.max(1, Math.min(5, Number(rating) || 5))
        const doc = await UserFeedback.create({
            userId,
            category: safeCategory,
            rating: safeRating,
            message: cleanMsg.slice(0, 2000),
            pageContext: String(pageContext || "settings").slice(0, 200),
        })
        return res
            .status(201)
            .json(new ApiResponse(201, { id: doc._id, category: safeCategory, rating: safeRating }, "Feedback submitted"))
    })
)

export default router
