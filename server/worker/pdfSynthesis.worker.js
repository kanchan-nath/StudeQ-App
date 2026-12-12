import { Worker, UnrecoverableError } from "bullmq"
import { Redis } from "ioredis"
import { PDF_SYNTHESIS_QUEUE_NAME } from "../queue/pdfSynthesis.queue.js"
import defaultPdfSynthesisPipeline, { safeUnlinkPdf } from "../services/pipelines/pdf.pipeline.js"
import {
    synthesisJobRepository,
    notificationRepository,
} from "../repositories/pdfSynthesis.repository.js"
import defaultCreditService from "../services/creditService.js"
import { emitToUserSockets } from "../services/queueEvents.js"
import logger from "../logger/index.js"

const NON_RETRYABLE_CODES = new Set([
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
])

let workerConnection = null
let pdfWorker = null

export const shouldStartEmbeddedWorkers = (env = process.env) => {
    if (env?.NODE_ENV === "test") return false
    if (String(env?.RUN_EMBEDDED_WORKER || "").toLowerCase() === "false") return false
    return true
}

export const createPdfSynthesisProcessor = ({
    pdfPipeline = defaultPdfSynthesisPipeline,
    jobRepo = synthesisJobRepository,
    notifRepo = notificationRepository,
    creditSvc = defaultCreditService,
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

    const finalizeFailure = async ({ jobData, err }) => {
        const { jobId, userId, title, creditReceipt, filePath } = jobData
        const errorCode = err?.code || "PDF_SYNTHESIS_FAILED"
        const errorMessage = err?.message || "PDF synthesis failed"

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
                        reason: `pdf_pipeline_${errorCode.toLowerCase()}`,
                    })
                }
            } catch (refundErr) {
                logger.error(`Credit refund failed for PDF job ${jobId}:`, refundErr.message)
            }
        }

        await safeUnlinkPdf(filePath)

        let notification = null
        try {
            notification = await notifRepo.create({
                userId: Number(userId),
                type: "synthesis_failed",
                title: `PDF Synthesis Failed: ${title}`,
                message: errorMessage,
                link: "/notes",
                meta: { jobId, errorCode },
            })
        } catch (notifErr) {
            logger.error(`Failed to persist failure notification for ${jobId}:`, notifErr.message)
        }

        emitUserEvent(userId, "synthesis:failed", {
            jobId,
            title,
            errorCode,
            message: errorMessage,
            notification,
        })
        if (notification) {
            emitUserEvent(userId, "notification:new", notification)
        }
    }

    return async (job) => {
        const data = job.data || {}
        const { jobId, userId, title, course, originalFilename, filePath } = data

        await jobRepo.updateByJobId(jobId, {
            status: "processing",
            stage: "validating_pdf",
            progress: 5,
            stageMeta: "Starting PDF synthesis pipeline",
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
                sourceType: "PDF",
                title,
                course,
                stage,
                progress,
                stageMeta,
            })
        }

        try {
            const output = await pdfPipeline.run({
                userId,
                title,
                course,
                originalFilename,
                filePath,
                onProgress,
            })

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
                numPages: stats.numPages || 0,
                ocrApplied: Boolean(stats.ocrApplied),
                ocrPagesProcessed: stats.ocrPagesProcessed || 0,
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
                    message: `Your PDF "${output.note?.title || title}" has been synthesized into Cornell Notes and a Mind Map.${ocrNotice}`,
                    link: noteId ? `/notes/${noteId}` : "/notes",
                    meta: {
                        jobId,
                        noteId,
                        numPages: stats.numPages || 0,
                        ocrApplied: Boolean(stats.ocrApplied),
                        ocrTruncated: Boolean(stats.ocrTruncated),
                    },
                })
            } catch (notifErr) {
                logger.error(`Failed to persist completion notification for ${jobId}:`, notifErr.message)
            }

            emitUserEvent(userId, "synthesis:completed", {
                jobId,
                noteId,
                note: output.note,
                stats,
                meta: output.meta,
                notification,
            })
            if (notification) {
                emitUserEvent(userId, "notification:new", notification)
            }

            return { jobId, noteId, stats }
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
        logger.warn("REDIS_URL not set — PDF synthesis worker disabled")
        return null
    }

    workerConnection = new RedisClass(redisUrl, {
        maxRetriesPerRequest: null,
        tls: redisUrl.startsWith("rediss://") ? {} : undefined,
        retryStrategy: (times) => Math.min(times * 2000, 30000),
    })
    workerConnection?.on?.("error", (err) => {
        logger.error("PDF Synthesis Worker Redis error:", err.message)
    })

    const processor = createPdfSynthesisProcessor({ userSocketMap, io })
    pdfWorker = new WorkerClass(PDF_SYNTHESIS_QUEUE_NAME, processor, {
        connection: workerConnection,
        concurrency,
    })

    pdfWorker.on("active", (job) => {
        logger.info(`>>> PDF WORKER ACTIVE: ${job.id}`)
    })
    pdfWorker.on("completed", (job) => {
        logger.info(`>>> PDF WORKER COMPLETED: ${job.id}`)
    })
    pdfWorker.on("failed", (job, err) => {
        logger.error(`>>> PDF WORKER FAILED: ${job?.id} — ${err?.message}`)
    })
    pdfWorker.on("error", (err) => {
        logger.error("PDF Synthesis Worker runtime error:", err.message)
    })

    logger.info("BullMQ PDF Synthesis worker started")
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
