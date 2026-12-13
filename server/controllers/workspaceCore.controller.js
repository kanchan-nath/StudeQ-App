import crypto from "crypto"
import fs from "fs"
import { z } from "zod"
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
    pushSubscriptionRepository,
} from "../repositories/pdfSynthesis.repository.js"
import { getPublicVapidKey, isPushConfigured } from "../adapters/notifications/webPush.js"
import defaultDashboardService from "../services/dashboardService.js"
import defaultSynthesisService from "../services/synthesisService.js"
import defaultCreditService from "../services/creditService.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { validatePdfBuffer } from "../adapters/media/pdfParser.js"
import { validateImageBuffer, DEFAULT_MAX_OCR_IMAGES } from "../adapters/media/ocrEngine.js"
import { parseYouTubeVideoId } from "../adapters/media/youtubeTranscript.js"
import { validateAudioBuffer } from "../adapters/media/audioTranscriber.js"
import { safeUnlinkPdf } from "../services/pipelines/pdf.pipeline.js"
import { safeUnlinkFiles } from "../services/pipelines/photoOcr.pipeline.js"
import defaultPastePipeline from "../services/pipelines/paste.pipeline.js"
import defaultTopicPipeline from "../services/pipelines/topic.pipeline.js"
import { enqueuePdfSynthesisJob } from "../queue/pdfSynthesis.queue.js"
import { isQueuedSourceType } from "../services/pipelines/index.js"

const readUploadedBuffer = async (file) => {
    if (!file) return null
    if (file.buffer && Buffer.isBuffer(file.buffer)) return file.buffer
    if (file.path) return fs.promises.readFile(file.path)
    return null
}

const collectUploadedFiles = (req) => {
    const single = req.file || req.files?.file?.[0] || null
    const multi = Array.isArray(req.files?.files) ? req.files.files : []
    const all = []
    if (single) all.push(single)
    for (const f of multi) {
        if (f && !all.includes(f)) all.push(f)
    }
    return { single, all }
}

export const createWorkspaceCoreController = ({
    userRepo = userRepository,
    dashboardSvc = defaultDashboardService,
    synthesisSvc = defaultSynthesisService,
    pastePipeline = defaultPastePipeline,
    topicPipeline = defaultTopicPipeline,
    creditSvc = defaultCreditService,
    cache = defaultRedisAdapter,
    jobRepo = synthesisJobRepository,
    notifRepo = notificationRepository,
    pushSubRepo = pushSubscriptionRepository,
    enqueuePdfJob = enqueuePdfSynthesisJob,
} = {}) => {
    const pushSubscribeSchema = z.object({
        endpoint: z.string().url("Valid push endpoint URL is required"),
        keys: z.object({
            p256dh: z.string().min(10, "Valid p256dh key is required"),
            auth: z.string().min(6, "Valid auth key is required"),
        }),
    })

    const pushUnsubscribeSchema = z.object({
        endpoint: z.string().url("Valid push endpoint URL is required"),
    })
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
        const { single: file, all: uploadedFiles } = collectUploadedFiles(req)
        const uploadedPaths = uploadedFiles.map((f) => f?.path).filter(Boolean)

        const { data, error } = captureSynthesizeSchema.safeParse(req.body)
        if (error) {
            await safeUnlinkFiles(uploadedPaths)
            if (req.creditReceipt) {
                await creditSvc.refund({
                    userId: req.user.id,
                    receipt: req.creditReceipt,
                    reason: "validation_refund",
                })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const cleanCourse =
            data.course && data.course !== "All Courses" ? data.course : "General"

        // Queued Heavy Media Pipelines: PDF, Photo OCR, YouTube, Audio Rec (202 Accepted)
        if (isQueuedSourceType(data.sourceType)) {
            let jobId = null
            try {
                let cleanTitle = String(data.title || "").trim()
                let originalFilename = ""
                let stageMeta = `Queued for ${data.sourceType} synthesis pipeline`
                let jobPayloadExtras = {}

                if (data.sourceType === "PDF") {
                    if (!file) {
                        const missingErr = new ApiError(400, "Please upload a PDF file to synthesize.")
                        missingErr.code = "MISSING_PDF_FILE"
                        throw missingErr
                    }
                    const buffer = await readUploadedBuffer(file)
                    validatePdfBuffer(buffer)
                    originalFilename = String(file.originalname || "document.pdf")
                    cleanTitle =
                        cleanTitle || originalFilename.replace(/\.pdf$/i, "").trim() || "PDF Study Guide"
                    jobPayloadExtras = {
                        originalFilename,
                        filePath: file.path || null,
                    }
                } else if (data.sourceType === "Photo OCR") {
                    if (uploadedFiles.length === 0) {
                        const err = new ApiError(400, "Please upload at least one photo for OCR synthesis.")
                        err.code = "MISSING_IMAGE_FILES"
                        throw err
                    }
                    if (uploadedFiles.length > DEFAULT_MAX_OCR_IMAGES) {
                        const err = new ApiError(
                            400,
                            `You can upload up to ${DEFAULT_MAX_OCR_IMAGES} photos per synthesis session.`
                        )
                        err.code = "MAX_IMAGES_EXCEEDED"
                        throw err
                    }
                    const serializedFiles = []
                    for (let i = 0; i < uploadedFiles.length; i++) {
                        const imgFile = uploadedFiles[i]
                        const imgName = String(imgFile.originalname || `photo-${i + 1}.jpg`)
                        const buf = await readUploadedBuffer(imgFile)
                        validateImageBuffer(buf, { filename: imgName })
                        serializedFiles.push({
                            filePath: imgFile.path || null,
                            originalFilename: imgName,
                        })
                    }
                    originalFilename = serializedFiles[0].originalFilename
                    cleanTitle =
                        cleanTitle ||
                        originalFilename.replace(/\.(png|jpe?g|webp)$/i, "").trim() ||
                        "Photo OCR Study Notes"
                    jobPayloadExtras = {
                        originalFilename,
                        files: serializedFiles,
                    }
                } else if (data.sourceType === "YouTube") {
                    const videoId = parseYouTubeVideoId(data.sourceUrl)
                    if (!videoId) {
                        const err = new ApiError(
                            400,
                            "Please enter a valid YouTube video URL (youtube.com/watch?v=..., youtu.be/..., or /shorts/...)."
                        )
                        err.code = "INVALID_YOUTUBE_URL"
                        throw err
                    }
                    cleanTitle = cleanTitle || `YouTube Lecture (${videoId})`
                    jobPayloadExtras = {
                        sourceUrl: data.sourceUrl,
                    }
                } else if (data.sourceType === "Audio Rec") {
                    if (!file) {
                        const err = new ApiError(400, "Please record or upload an audio file to synthesize.")
                        err.code = "MISSING_AUDIO_BUFFER"
                        throw err
                    }
                    originalFilename = String(file.originalname || "recording.webm")
                    const buf = await readUploadedBuffer(file)
                    validateAudioBuffer(buf, { filename: originalFilename })
                    cleanTitle =
                        cleanTitle ||
                        originalFilename.replace(/\.(mp3|wav|m4a|mp4|webm|ogg|flac)$/i, "").trim() ||
                        "Audio Lecture Notes"
                    jobPayloadExtras = {
                        originalFilename,
                        filePath: file.path || null,
                    }
                }

                jobId = crypto.randomUUID()

                await jobRepo.create({
                    jobId,
                    userId: Number(req.user.id),
                    sourceType: data.sourceType,
                    title: cleanTitle,
                    course: cleanCourse,
                    originalFilename,
                    status: "queued",
                    stage: "queued",
                    progress: 0,
                    stageMeta,
                })

                await enqueuePdfJob({
                    jobId,
                    userId: Number(req.user.id),
                    sourceType: data.sourceType,
                    title: cleanTitle,
                    course: cleanCourse,
                    creditReceipt: req.creditReceipt || null,
                    ...jobPayloadExtras,
                })

                return res.status(202).json(
                    new ApiResponse(
                        202,
                        {
                            jobId,
                            status: "queued",
                            sourceType: data.sourceType,
                            title: cleanTitle,
                            course: cleanCourse,
                            credits: req.creditReceipt,
                        },
                        `${data.sourceType} queued for synthesis`
                    )
                )
            } catch (err) {
                await safeUnlinkPdf(file?.path)
                await safeUnlinkFiles(uploadedPaths)
                if (jobId) {
                    await jobRepo
                        .updateByJobId(jobId, {
                            status: "failed",
                            stage: "failed",
                            errorCode: err?.code || "SYNTHESIS_QUEUE_ERROR",
                            errorMessage: err?.message || `Failed to queue ${data.sourceType} synthesis`,
                            creditRefunded: Boolean(req.creditReceipt),
                        })
                        .catch(() => {})
                }
                if (req.creditReceipt) {
                    await creditSvc.refund({
                        userId: req.user.id,
                        receipt: req.creditReceipt,
                        reason: `${data.sourceType.toLowerCase().replace(/\s+/g, "_")}_enqueue_error_refund`,
                    })
                }
                throw err
            }
        }

        // Instant-Sync Text Pipelines: Paste & Topic (201 Created)
        try {
            await safeUnlinkFiles(uploadedPaths)

            let output
            if (data.sourceType === "Paste") {
                output = await pastePipeline.run({
                    userId: req.user.id,
                    title: data.title || "",
                    course: cleanCourse,
                    rawText: data.rawText || "",
                })
            } else if (data.sourceType === "Topic") {
                output = await topicPipeline.run({
                    userId: req.user.id,
                    title: data.title || "",
                    course: cleanCourse,
                    topic: data.rawText || data.title || "",
                    depth: data.depth || "standard",
                    focusNotes: data.focusNotes || "",
                })
            } else {
                output = await synthesisSvc.synthesizeToNote({
                    userId: req.user.id,
                    sourceType: data.sourceType,
                    title: data.title,
                    rawText: data.rawText,
                    sourceUrl: data.sourceUrl,
                    course: cleanCourse,
                    file,
                })
            }

            return res.status(201).json(
                new ApiResponse(
                    201,
                    {
                        note: output.note,
                        stats: output.stats,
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

    const deleteNotification = asyncHandler(async (req, res) => {
        const id = String(req.params?.id || "").trim()
        const deleted = await notifRepo.deleteOne(id, req.user.id)
        if (!deleted) {
            throw new ApiError(404, "Notification not found")
        }
        return res
            .status(200)
            .json(new ApiResponse(200, {}, "Notification deleted"))
    })

    const clearNotifications = asyncHandler(async (req, res) => {
        const deletedCount = await notifRepo.clearAll(req.user.id)
        return res
            .status(200)
            .json(new ApiResponse(200, { deletedCount }, "Notifications cleared"))
    })

    const getPushVapidKey = asyncHandler(async (_req, res) => {
        const publicKey = getPublicVapidKey()
        return res.status(200).json(
            new ApiResponse(
                200,
                { configured: isPushConfigured(), publicKey },
                "Push configuration fetched"
            )
        )
    })

    const subscribePush = asyncHandler(async (req, res) => {
        const { data, error } = pushSubscribeSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const saved = await pushSubRepo.upsertForUser({
            userId: req.user.id,
            endpoint: data.endpoint,
            keys: data.keys,
            userAgent: req.headers?.["user-agent"] || "",
        })
        return res
            .status(201)
            .json(new ApiResponse(201, { subscribed: true, endpoint: saved?.endpoint || data.endpoint }, "Push subscription saved"))
    })

    const unsubscribePush = asyncHandler(async (req, res) => {
        const { data, error } = pushUnsubscribeSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const deletedCount = await pushSubRepo.deleteByEndpoint(data.endpoint, req.user.id)
        return res
            .status(200)
            .json(new ApiResponse(200, { removed: deletedCount > 0 }, "Push subscription removed"))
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
        deleteNotification,
        clearNotifications,
        getPushVapidKey,
        subscribePush,
        unsubscribePush,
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
    deleteNotification,
    clearNotifications,
    getPushVapidKey,
    subscribePush,
    unsubscribePush,
} = defaultCtrl
