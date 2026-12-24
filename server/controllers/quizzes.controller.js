import mongoose from "mongoose"
import fs from "fs"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultQuizService from "../services/quizService.js"
import defaultCreditService from "../services/creditService.js"
import defaultPostHogAdapter from "../adapters/analytics/posthogAdapter.js"
import { grantXP } from "../services/xpService.js"
import logger from "../logger/index.js"
import { generateQuizSchema, submitQuizSchema } from "../validators/batch3.validator.js"

const assertObjectId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, "Invalid quiz ID")
    }
}

const safeUnlink = async (filePath) => {
    if (!filePath) return
    try {
        await fs.promises.unlink(filePath)
    } catch {
        // non-fatal
    }
}

export const createQuizzesController = ({
    quizSvc = defaultQuizService,
    creditSvc = defaultCreditService,
    analytics = defaultPostHogAdapter,
} = {}) => {
    const listQuizzes = asyncHandler(async (req, res) => {
        const course = String(req.query?.course || "All Courses")
        const quizzes = await quizSvc.listQuizzes({ userId: req.user.id, course })
        return res.status(200).json(new ApiResponse(200, quizzes, "Quizzes fetched"))
    })

    const getQuiz = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const quiz = await quizSvc.getQuiz({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, quiz, "Quiz fetched"))
    })

    const generateQuiz = asyncHandler(async (req, res) => {
        const uploadedFile = req.file || req.files?.file?.[0] || null
        const { data, error } = generateQuizSchema.safeParse(req.body)
        if (error) {
            await safeUnlink(uploadedFile?.path)
            if (req.creditReceipt) {
                await creditSvc.refund({
                    userId: req.user.id,
                    receipt: req.creditReceipt,
                    reason: "quiz_val_refund",
                })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        try {
            const quiz = await quizSvc.generateQuiz({
                userId: req.user.id,
                ...data,
                file: uploadedFile,
            })
            analytics.captureEvent({
                distinctId: req.user.id,
                event: "quiz_generated",
                properties: {
                    has_file: Boolean(uploadedFile),
                    question_count: Array.isArray(quiz?.questions) ? quiz.questions.length : data.numQuestions || null,
                    difficulty: data.difficulty || null,
                },
            })
            return res.status(201).json(new ApiResponse(201, quiz, "Adaptive quiz generated"))
        } catch (err) {
            await safeUnlink(uploadedFile?.path)
            if (req.creditReceipt) {
                await creditSvc.refund({
                    userId: req.user.id,
                    receipt: req.creditReceipt,
                    reason: "quiz_ai_refund",
                })
            }
            throw err
        }
    })

    const submitQuiz = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const { data, error } = submitQuizSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const result = await quizSvc.submitQuiz({
            id: req.params.id,
            userId: req.user.id,
            answers: data.answers,
            timeSpentSec: data.timeSpentSec,
            timedOut: data.timedOut,
            mode: data.mode,
        })

        try {
            await grantXP(req.user.id, "QUIZ_COMPLETE")
        } catch (err) {
            logger.error("Quiz XP failed:", err.message)
        }

        analytics.captureEvent({
            distinctId: req.user.id,
            event: "quiz_completed",
            properties: {
                mode: data.mode || "standard",
                timed_out: Boolean(data.timedOut),
                time_spent_sec: Number(data.timeSpentSec || 0),
                score: result?.score ?? result?.percentage ?? null,
            },
        })

        return res.status(200).json(new ApiResponse(200, result, "Quiz scored with AI diagnostics"))
    })

    const resetQuiz = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const updated = await quizSvc.resetQuizAttempts({
            id: req.params.id,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Quiz reset to unattempted"))
    })

    const deleteQuiz = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        await quizSvc.deleteQuiz({
            id: req.params.id,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, {}, "Quiz deleted"))
    })

    const remediateMissed = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const deck = await quizSvc.createRemediationDeck({
            id: req.params.id,
            userId: req.user.id,
        })
        return res.status(201).json(new ApiResponse(201, deck, "Remediation flashcard deck created"))
    })

    return {
        listQuizzes,
        getQuiz,
        generateQuiz,
        submitQuiz,
        resetQuiz,
        deleteQuiz,
        remediateMissed,
    }
}

const defaultCtrl = createQuizzesController()
export const {
    listQuizzes,
    getQuiz,
    generateQuiz,
    submitQuiz,
    resetQuiz,
    deleteQuiz,
    remediateMissed,
} = defaultCtrl
