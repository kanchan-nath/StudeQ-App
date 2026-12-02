import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import {
    onboardingSchema,
    courseCreateSchema,
    captureSynthesizeSchema,
    searchQuerySchema,
} from "../validators/batch1.validator.js"
import { userRepository } from "../repositories/batch1.repository.js"
import defaultDashboardService from "../services/dashboardService.js"
import defaultSynthesisService from "../services/synthesisService.js"
import defaultCreditService from "../services/creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { grantXP } from "../services/xpService.js"
import logger from "../logger/index.js"

export const createWorkspaceCoreController = ({
    userRepo = userRepository,
    dashboardSvc = defaultDashboardService,
    synthesisSvc = defaultSynthesisService,
    creditSvc = defaultCreditService,
    cache = defaultRedisAdapter,
} = {}) => {
    const saveOnboarding = asyncHandler(async (req, res) => {
        const { data, error } = onboardingSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const saved = await userRepo.saveOnboarding({
            userId: req.user.id,
            ...data,
        })

        await cache.del(`user-cache:${req.user.id}`)
        await cache.delByPrefix(`dash:${req.user.id}:`)

        return res
            .status(200)
            .json(new ApiResponse(200, saved, "Onboarding preferences saved"))
    })

    const listCourses = asyncHandler(async (req, res) => {
        const courses = await userRepo.listCourses(req.user.id)
        return res
            .status(200)
            .json(new ApiResponse(200, courses, "Courses fetched"))
    })

    const createCourse = asyncHandler(async (req, res) => {
        const { data, error } = courseCreateSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const course = await userRepo.upsertCourse({
            userId: req.user.id,
            ...data,
        })
        await cache.delByPrefix(`dash:${req.user.id}:`)

        return res
            .status(201)
            .json(new ApiResponse(201, course, "Course saved"))
    })

    const getDashboard = asyncHandler(async (req, res) => {
        const course = String(req.query?.course || "All Courses")
        const snapshot = await dashboardSvc.getDashboardSnapshot({ user: req.user, course })
        return res
            .status(200)
            .json(new ApiResponse(200, snapshot, "Dashboard fetched"))
    })

    const unifiedSearch = asyncHandler(async (req, res) => {
        const { data, error } = searchQuerySchema.safeParse(req.query)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const results = await dashboardSvc.searchWorkspace({
            userId: req.user.id,
            q: data.q,
            course: data.course,
        })

        return res
            .status(200)
            .json(new ApiResponse(200, { results, total: results.length }, "Search completed"))
    })

    const synthesizeCapture = asyncHandler(async (req, res) => {
        const { data, error } = captureSynthesizeSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "validation_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const file = req.file || req.files?.file?.[0] || null
        try {
            const output = await synthesisSvc.synthesizeToNote({
                userId: req.user.id,
                sourceType: data.sourceType,
                title: data.title,
                rawText: data.rawText,
                sourceUrl: data.sourceUrl,
                course: data.course,
                file,
            })

            try {
                await grantXP(req.user.id, "CHAT_SESSION")
            } catch (xpErr) {
                logger.error("Synthesis XP non-fatal failure:", xpErr.message)
            }

            return res
                .status(201)
                .json(
                    new ApiResponse(
                        201,
                        {
                            note: output.note,
                            credits: req.creditReceipt,
                            meta: output.meta,
                        },
                        "Study suite synthesized"
                    )
                )
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "synthesis_error_refund" })
            }
            throw err
        }
    })

    return { saveOnboarding, listCourses, createCourse, getDashboard, unifiedSearch, synthesizeCapture }
}

const defaultCtrl = createWorkspaceCoreController()
export const {
    saveOnboarding,
    listCourses,
    createCourse,
    getDashboard,
    unifiedSearch,
    synthesizeCapture,
} = defaultCtrl
