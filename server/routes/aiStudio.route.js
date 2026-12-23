import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { asyncHandler, ApiResponse, ApiError } from "../utils/Async.js"
import { UserAiPreferences } from "../models/userAiPreferences.model.js"
import { TUTOR_PERSONAS, SUPPORTED_LANGUAGES } from "../utils/tutorPrompt.util.js"
import { gradeEssayWithFallback } from "../utils/essayGrader.util.js"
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

export default router
