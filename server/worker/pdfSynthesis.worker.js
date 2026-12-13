import { Worker, UnrecoverableError } from "bullmq"
import { Redis } from "ioredis"
import { PDF_SYNTHESIS_QUEUE_NAME } from "../queue/pdfSynthesis.queue.js"
import defaultPdfSynthesisPipeline, { safeUnlinkPdf } from "../services/pipelines/pdf.pipeline.js"
import defaultPhotoOcrPipeline, { safeUnlinkFiles } from "../services/pipelines/photoOcr.pipeline.js"
import defaultYouTubePipeline from "../services/pipelines/youtube.pipeline.js"
import defaultAudioPipeline, { safeUnlinkAudio } from "../services/pipelines/audio.pipeline.js"
import {
    synthesisJobRepository,
    notificationRepository,
} from "../repositories/pdfSynthesis.repository.js"
import defaultCreditService from "../services/creditService.js"
import { emitToUserSockets } from "../services/queueEvents.js"
import { sendWebPushToUser } from "../adapters/notifications/webPush.js"
import logger from "../logger/index.js"

const NON_RETRYABLE_CODES = new Set([
    // PDF
    "MISSING_PDF_BUFFER",
    "MISSING_PDF_FILE",
    "PDF_FILE_MISSING",
    "EMPTY_PDF_FILE",
    "PDF_TOO_LARGE",
    "INVALID_PDF_MAGIC_BYTES",
    "PASSWORD_PROTECTED_PDF",
    "CORRUPTED_PDF",
    "EMPTY_PDF_PAGES",
    "PDF_PAGE_LIMIT_EXCEEDED",
    "SCANNED_PDF_OCR_EMPTY",
    // Photo OCR
    "MISSING_IMAGE_FILES",
    "MAX_IMAGES_EXCEEDED",
    "MISSING_IMAGE_BUFFER",
    "IMAGE_FILE_MISSING",
    "EMPTY_IMAGE_FILE",
    "IMAGE_TOO_LARGE",
    "INVALID_IMAGE_MAGIC_BYTES",
    "OCR_EMPTY_TEXT",
    // YouTube
    "INVALID_YOUTUBE_URL",
    "YOUTUBE_VIDEO_UNAVAILABLE",
    "YOUTUBE_NO_CAPTIONS",
    "YOUTUBE_TRANSCRIPT_TOO_SHORT",
    // Audio Rec
    "MISSING_AUDIO_BUFFER",
    "AUDIO_FILE_MISSING",
    "EMPTY_AUDIO_FILE",
    "AUDIO_TOO_LARGE",
    "INVALID_AUDIO_FORMAT",
    "AUDIO_TRANSCRIPT_EMPTY",
])

const INITIAL_STAGE_BY_SOURCE = {
    PDF: { stage: "validating_pdf", meta: "Starting PDF synthesis pipeline" },
    "Photo OCR": { stage: "validating_images", meta: "Starting Photo OCR synthesis pipeline" },
    YouTube: { stage: "validating_url", meta: "Starting YouTube lecture synthesis pipeline" },
    "Audio Rec": { stage: "validating_audio", meta: "Starting Audio Rec transcription pipeline" },
}

let workerConnection = null
let pdfWorker = null

export const shouldStartEmbeddedWorkers = (env = process.env) => {
    if (env?.NODE_ENV === "test") return false
    if (String(env?.RUN_EMBEDDED_WORKER || "").toLowerCase() === "false") return false
    return true
}

export const createPdfSynthesisProcessor = ({
    pdfPipeline = defaultPdfSynthesisPipeline,
    photoOcrPipeline = defaultPhotoOcrPipeline,
    youtubePipeline = defaultYouTubePipeline,
    audioPipeline = defaultAudioPipeline,
    jobRepo = synthesisJobRepository,
    notifRepo = notificationRepository,
    creditSvc = defaultCreditService,
    pushSender = sendWebPushToUser,
    userSocketMap = null,
    io = null,
} = {}) => {
    const emitUserEvent = (userId, eventName, payload) => {
        if (!userSocketMap || !io) return 0
        try {
            return emitToUserSockets(userSocketMap, io, userId, eventName, payload)
        } catch (err) {
            logger.warn(`Socket emit ${eventName} non-fatal failure:`, err.message)
            return 0
        }
    }

    const cleanupJobTempFiles = async (jobData = {}) => {
        if (jobData.filePath) {
            await safeUnlinkPdf(jobData.filePath)
            await safeUnlinkAudio(jobData.filePath)
        }
        if (Array.isArray(jobData.files) && jobData.files.length > 0) {
            await safeUnlinkFiles(jobData.files.map((f) => f?.filePath).filter(Boolean))
        }
    }

    const finalizeFailure = async ({ jobData, err }) => {
        const { jobId, userId, title, creditReceipt, sourceType = "PDF" } = jobData
        const errorCode = err?.code || "SYNTHESIS_FAILED"
        const errorMessage = err?.message || `${sourceType} synthesis failed`

        await jobRepo.updateByJobId(jobId, {
            status: "failed",
            stage: "failed",
            stageMeta: errorMessage,
            errorCode,
            errorMessage,
        })

        // Refund credits once (idempotent via markCreditRefunded)
        if (creditReceipt) {
            try {
                const marked = await jobRepo.markCreditRefunded(jobId)
                if (marked) {
                    await creditSvc.refund({
                        userId,
                        receipt: creditReceipt,
                        reason: `${sourceType.toLowerCase().replace(/\s+/g, "_")}_pipeline_${errorCode.toLowerCase()}`,
                    })
                }
            } catch (refundErr) {
                logger.error(`Credit refund failed for ${sourceType} job ${jobId}:`, refundErr.message)
            }
        }

        await cleanupJobTempFiles(jobData)

        let notification = null
        try {
            notification = await notifRepo.create({
                userId: Number(userId),
                type: "synthesis_failed",
                title: `${sourceType} Synthesis Failed: ${title}`,
                message: errorMessage,
                link: "/notes",
                meta: { jobId, sourceType, errorCode },
            })
        } catch (notifErr) {
            logger.error(`Failed to persist failure notification for ${jobId}:`, notifErr.message)
        }

        emitUserEvent(userId, "synthesis:failed", {
            jobId,
            sourceType,
            title,
            errorCode,
            message: errorMessage,
            notification,
        })
        if (notification) {
            emitUserEvent(userId, "notification:new", notification)
            try {
                await pushSender({ userId, payload: notification })
            } catch (pushErr) {
                logger.warn(`Web Push failure dispatch non-fatal error for ${jobId}:`, pushErr.message)
            }
        }
    }

    return async (job) => {
        const data = job.data || {}
        const {
            jobId,
            userId,
            title,
            course,
            originalFilename,
            filePath,
            files,
            sourceUrl,
            sourceType = "PDF",
        } = data

        const initial = INITIAL_STAGE_BY_SOURCE[sourceType] || INITIAL_STAGE_BY_SOURCE.PDF

        await jobRepo.updateByJobId(jobId, {
            status: "processing",
            stage: initial.stage,
            progress: 5,
            stageMeta: initial.meta,
        })

        const onProgress = async ({ stage, progress, stageMeta }) => {
            await jobRepo.updateByJobId(jobId, {
                status: "processing",
                stage,
                progress,
                stageMeta,
            })
            await job.updateProgress?.({ stage, progress, stageMeta })
            emitUserEvent(userId, "synthesis:progress", {
                jobId,
                sourceType,
                title,
                course,
                stage,
                progress,
                stageMeta,
            })
        }

        try {
            let output
            if (sourceType === "Photo OCR") {
                output = await photoOcrPipeline.run({
                    userId,
                    title,
                    course,
                    files: Array.isArray(files) ? files : [],
                    onProgress,
                })
            } else if (sourceType === "YouTube") {
                output = await youtubePipeline.run({
                    userId,
                    title,
                    course,
                    sourceUrl,
                    onProgress,
                })
            } else if (sourceType === "Audio Rec") {
                output = await audioPipeline.run({
                    userId,
                    title,
                    course,
                    filePath,
                    originalFilename,
                    onProgress,
                })
            } else {
                output = await pdfPipeline.run({
                    userId,
                    title,
                    course,
                    originalFilename,
                    filePath,
                    onProgress,
                })
            }

            const noteId = String(output.note?._id || output.note?.id || "")
            const stats = output.stats || {}

            await jobRepo.updateByJobId(jobId, {
                status: "completed",
                stage: "completed",
                progress: 100,
                stageMeta: stats.ocrTruncated
                    ? `Completed (OCR processed first ${stats.ocrPagesProcessed} of ${stats.numPages} scanned pages)`
                    : "Study suite ready",
                noteId,
                numPages: stats.numPages || stats.imageCount || 0,
                ocrApplied: Boolean(stats.ocrApplied || sourceType === "Photo OCR"),
                ocrPagesProcessed: stats.ocrPagesProcessed || stats.imagesProcessed || 0,
                ocrTruncated: Boolean(stats.ocrTruncated),
            })

            const ocrNotice = stats.ocrTruncated
                ? ` (Scanned PDF: OCR processed first ${stats.ocrPagesProcessed} of ${stats.numPages} pages.)`
                : ""

            let notification = null
            try {
                notification = await notifRepo.create({
                    userId: Number(userId),
                    type: "synthesis_completed",
                    title: `Study Suite Ready: ${output.note?.title || title}`,
                    message: `Your ${sourceType} "${output.note?.title || title}" has been synthesized into Cornell Notes and a Mind Map.${ocrNotice}`,
                    link: noteId ? `/notes/${noteId}` : "/notes",
                    meta: {
                        jobId,
                        noteId,
                        sourceType,
                        numPages: stats.numPages || stats.imageCount || 0,
                        ocrApplied: Boolean(stats.ocrApplied || sourceType === "Photo OCR"),
                        ocrTruncated: Boolean(stats.ocrTruncated),
                    },
                })
            } catch (notifErr) {
                logger.error(`Failed to persist completion notification for ${jobId}:`, notifErr.message)
            }

            emitUserEvent(userId, "synthesis:completed", {
                jobId,
                sourceType,
                noteId,
                note: output.note,
                stats,
                meta: output.meta,
                notification,
            })
            if (notification) {
                emitUserEvent(userId, "notification:new", notification)
                try {
                    await pushSender({ userId, payload: notification })
                } catch (pushErr) {
                    logger.warn(`Web Push completion dispatch non-fatal error for ${jobId}:`, pushErr.message)
                }
            }

            return { jobId, sourceType, noteId, stats }
        } catch (err) {
            const isNonRetryable =
                NON_RETRYABLE_CODES.has(err?.code) ||
                (Number(err?.statusCode) >= 400 && Number(err?.statusCode) < 500)

            const maxAttempts = Number(job.opts?.attempts || 1)
            const currentAttempt = Number(job.attemptsMade || 0) + 1
            const isFinalAttempt = isNonRetryable || currentAttempt >= maxAttempts

            if (isFinalAttempt) {
                await finalizeFailure({ jobData: data, err })
            }

            if (isNonRetryable) {
                throw new UnrecoverableError(err.message)
            }
            throw err
        }
    }
}

export const startPdfSynthesisWorker = ({
    WorkerClass = Worker,
    RedisClass = Redis,
    userSocketMap = null,
    io = null,
    concurrency = Number(process.env.PDF_WORKER_CONCURRENCY || 2),
} = {}) => {
    if (pdfWorker) return pdfWorker

    const redisUrl = process.env.REDIS_URL
    if (!redisUrl) {
        logger.warn("REDIS_URL not set — synthesis worker disabled")
        return null
    }

    workerConnection = new RedisClass(redisUrl, {
        maxRetriesPerRequest: null,
        tls: redisUrl.startsWith("rediss://") ? {} : undefined,
        retryStrategy: (times) => Math.min(times * 2000, 30000),
    })
    workerConnection?.on?.("error", (err) => {
        logger.error("Synthesis Worker Redis error:", err.message)
    })

    const processor = createPdfSynthesisProcessor({ userSocketMap, io })
    pdfWorker = new WorkerClass(PDF_SYNTHESIS_QUEUE_NAME, processor, {
        connection: workerConnection,
        concurrency,
    })

    pdfWorker.on("active", (job) => {
        logger.info(`>>> SYNTHESIS WORKER ACTIVE [${job.data?.sourceType || "PDF"}]: ${job.id}`)
    })
    pdfWorker.on("completed", (job) => {
        logger.info(`>>> SYNTHESIS WORKER COMPLETED [${job.data?.sourceType || "PDF"}]: ${job.id}`)
    })
    pdfWorker.on("failed", (job, err) => {
        logger.error(`>>> SYNTHESIS WORKER FAILED [${job?.data?.sourceType || "PDF"}]: ${job?.id} — ${err?.message}`)
    })
    pdfWorker.on("error", (err) => {
        logger.error("Synthesis Worker runtime error:", err.message)
    })

    logger.info("BullMQ Capture Synthesis worker started (PDF, Photo OCR, YouTube, Audio Rec)")
    return pdfWorker
}

export const stopPdfSynthesisWorker = async () => {
    if (pdfWorker) {
        await pdfWorker.close()
        pdfWorker = null
    }
    if (workerConnection) {
        workerConnection.disconnect()
        workerConnection = null
    }
}
