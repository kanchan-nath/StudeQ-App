import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultQuizService from "../services/quizService.js"
import defaultCreditService from "../services/creditService.js"
import { grantXP } from "../services/xpService.js"
import logger from "../logger/index.js"
import { generateQuizSchema, submitQuizSchema } from "../validators/batch3.validator.js"

const assertObjectId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, "Invalid quiz ID")
    }
}

export const createQuizzesController = ({
    quizSvc = defaultQuizService,
    creditSvc = defaultCreditService,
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
        const { data, error } = generateQuizSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "quiz_val_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        try {
            const quiz = await quizSvc.generateQuiz({ userId: req.user.id, ...data })
            return res.status(201).json(new ApiResponse(201, quiz, "Adaptive quiz generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "quiz_ai_refund" })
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
        })

        try {
            await grantXP(req.user.id, "QUIZ_COMPLETE")
        } catch (err) {
            logger.error("Quiz XP failed:", err.message)
        }

        return res.status(200).json(new ApiResponse(200, result, "Quiz scored with diagnostics"))
    })

    const remediateMissed = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const deck = await quizSvc.createRemediationDeck({
            id: req.params.id,
            userId: req.user.id,
        })
        return res.status(201).json(new ApiResponse(201, deck, "Remediation flashcard deck created"))
    })

    return { listQuizzes, getQuiz, generateQuiz, submitQuiz, remediateMissed }
}

const defaultCtrl = createQuizzesController()
export const { listQuizzes, getQuiz, generateQuiz, submitQuiz, remediateMissed } = defaultCtrl
