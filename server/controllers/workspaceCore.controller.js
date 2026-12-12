import crypto from "crypto"
import fs from "fs"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import {
    onboardingSchema,
    courseCreateSchema,
    captureSynthesizeSchema,
    searchQuerySchema,
} from "../validators/batch1.validator.js"
import { userRepository } from "../repositories/batch1.repository.js"
import {
    synthesisJobRepository,
    notificationRepository,
} from "../repositories/pdfSynthesis.repository.js"
import defaultDashboardService from "../services/dashboardService.js"
import defaultSynthesisService from "../services/synthesisService.js"
import defaultCreditService from "../services/creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { validatePdfBuffer } from "../adapters/media/pdfParser.js"
import { safeUnlinkPdf } from "../services/pipelines/pdf.pipeline.js"
import { enqueuePdfSynthesisJob } from "../queue/pdfSynthesis.queue.js"
import { grantXP } from "../services/xpService.js"
import logger from "../logger/index.js"

const readUploadedBuffer = async (file) => {
    if (!file) return null
    if (file.buffer && Buffer.isBuffer(file.buffer)) return file.buffer
    if (file.path) return fs.promises.readFile(file.path)
    return null
}

export const createWorkspaceCoreController = ({
    userRepo = userRepository,
    dashboardSvc = defaultDashboardService,
    synthesisSvc = defaultSynthesisService,
    creditSvc = defaultCreditService,
    cache = defaultRedisAdapter,
    jobRepo = synthesisJobRepository,
    notifRepo = notificationRepository,
    enqueuePdfJob = enqueuePdfSynthesisJob,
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
        const file = req.file || req.files?.file?.[0] || null
        const { data, error } = captureSynthesizeSchema.safeParse(req.body)
        if (error) {
            await safeUnlinkPdf(file?.path)
            if (req.creditReceipt) {
                await creditSvc.refund({
                    userId: req.user.id,
                    receipt: req.creditReceipt,
                    reason: "validation_refund",
                })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        // Dedicated BullMQ PDF Synthesis Pipeline (202 Accepted)
        if (data.sourceType === "PDF") {
            let jobId = null
            try {
                if (!file) {
                    const missingErr = new ApiError(400, "Please upload a PDF file to synthesize.")
                    missingErr.code = "MISSING_PDF_FILE"
                    throw missingErr
                }

                const buffer = await readUploadedBuffer(file)
                validatePdfBuffer(buffer)

                const cleanCourse =
                    data.course && data.course !== "All Courses" ? data.course : "General"
                const originalFilename = String(file.originalname || "document.pdf")
                const cleanTitle =
                    String(data.title || "").trim() ||
                    originalFilename.replace(/\.pdf$/i, "").trim() ||
                    "PDF Study Guide"

                jobId = crypto.randomUUID()

                await jobRepo.create({
                    jobId,
                    userId: Number(req.user.id),
                    sourceType: "PDF",
                    title: cleanTitle,
                    course: cleanCourse,
                    originalFilename,
                    status: "queued",
                    stage: "queued",
                    progress: 0,
                    stageMeta: "Queued for PDF synthesis pipeline",
                })

                await enqueuePdfJob({
                    jobId,
                    userId: Number(req.user.id),
                    title: cleanTitle,
                    course: cleanCourse,
                    originalFilename,
                    filePath: file.path || null,
                    creditReceipt: req.creditReceipt || null,
                })

                return res.status(202).json(
                    new ApiResponse(
                        202,
                        {
                            jobId,
                            status: "queued",
                            sourceType: "PDF",
                            title: cleanTitle,
                            course: cleanCourse,
                            credits: req.creditReceipt,
                        },
                        "PDF queued for synthesis"
                    )
                )
            } catch (err) {
                await safeUnlinkPdf(file?.path)
                if (jobId) {
                    await jobRepo
                        .updateByJobId(jobId, {
                            status: "failed",
                            stage: "failed",
                            errorCode: err?.code || "PDF_QUEUE_ERROR",
                            errorMessage: err?.message || "Failed to queue PDF synthesis",
                            creditRefunded: Boolean(req.creditReceipt),
                        })
                        .catch(() => {})
                }
                if (req.creditReceipt) {
                    await creditSvc.refund({
                        userId: req.user.id,
                        receipt: req.creditReceipt,
                        reason: "pdf_enqueue_error_refund",
                    })
                }
                throw err
            }
        }

        // Non-PDF source types keep their separate path untouched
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

            return res.status(201).json(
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
                await creditSvc.refund({
                    userId: req.user.id,
                    receipt: req.creditReceipt,
                    reason: "synthesis_error_refund",
                })
            }
            throw err
        }
    })

    const listSynthesisJobs = asyncHandler(async (req, res) => {
        const jobs = await jobRepo.listRecentForUser(req.user.id)
        return res
            .status(200)
            .json(new ApiResponse(200, { jobs }, "Synthesis jobs fetched"))
    })

    const getSynthesisJobStatus = asyncHandler(async (req, res) => {
        const jobId = String(req.params?.jobId || "").trim()
        if (!jobId) {
            throw new ApiError(400, "jobId parameter is required")
        }
        const job = await jobRepo.findByJobIdForUser(jobId, req.user.id)
        if (!job) {
            throw new ApiError(404, "Synthesis job not found")
        }
        return res
            .status(200)
            .json(new ApiResponse(200, job, "Synthesis job status fetched"))
    })

    const listNotifications = asyncHandler(async (req, res) => {
        const notifications = await notifRepo.listForUser(req.user.id)
        const unreadCount = notifications.filter((n) => !n.read).length
        return res
            .status(200)
            .json(new ApiResponse(200, { notifications, unreadCount }, "Notifications fetched"))
    })

    const markNotificationRead = asyncHandler(async (req, res) => {
        const id = String(req.params?.id || "").trim()
        const updated = await notifRepo.markRead(id, req.user.id)
        if (!updated) {
            throw new ApiError(404, "Notification not found")
        }
        return res
            .status(200)
            .json(new ApiResponse(200, updated, "Notification marked as read"))
    })

    const markAllNotificationsRead = asyncHandler(async (req, res) => {
        const modifiedCount = await notifRepo.markAllRead(req.user.id)
        return res
            .status(200)
            .json(new ApiResponse(200, { modifiedCount }, "All notifications marked as read"))
    })

    return {
        saveOnboarding,
        listCourses,
        createCourse,
        getDashboard,
        unifiedSearch,
        synthesizeCapture,
        listSynthesisJobs,
        getSynthesisJobStatus,
        listNotifications,
        markNotificationRead,
        markAllNotificationsRead,
    }
}

const defaultCtrl = createWorkspaceCoreController()
export const {
    saveOnboarding,
    listCourses,
    createCourse,
    getDashboard,
    unifiedSearch,
    synthesizeCapture,
    listSynthesisJobs,
    getSynthesisJobStatus,
    listNotifications,
    markNotificationRead,
    markAllNotificationsRead,
} = defaultCtrl
