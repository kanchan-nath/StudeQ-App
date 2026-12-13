import crypto from "crypto"
import fs from "fs"
import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultRagService from "../services/ragService.js"
import defaultCreditService from "../services/creditService.js"
import { ragJobRepository } from "../repositories/batch2.repository.js"
import { notificationRepository } from "../repositories/pdfSynthesis.repository.js"
import { emitToUserSockets } from "../services/queueEvents.js"
import { sendWebPushToUser } from "../adapters/notifications/webPush.js"
import { parseYouTubeVideoId } from "../adapters/media/youtubeTranscript.js"
import logger from "../logger/index.js"
import {
    ragUploadBodySchema,
    ragUpdateSchema,
    ragToggleSourceSchema,
    ragAskSchema,
    ragStudioGenerateSchema,
} from "../validators/batch2.validator.js"

const HEAVY_SOURCE_TYPES = new Set(["PDF", "YouTube", "Audio Rec", "Photo OCR"])

const assertObjectId = (id, label = "document") => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, `Invalid ${label} ID`)
    }
}

const readUploadedFileToMemory = async (file) => {
    if (!file) return null
    const buffer =
        file.buffer && Buffer.isBuffer(file.buffer)
            ? file.buffer
            : file.path
            ? await fs.promises.readFile(file.path)
            : null
    if (file.path) {
        await fs.promises.unlink(file.path).catch(() => {})
    }
    return {
        originalname: file.originalname || "upload",
        mimetype: file.mimetype || "",
        size: file.size || buffer?.length || 0,
        buffer,
    }
}

const validateRagSourceUpfront = ({ sourceType, rawText, sourceUrl, noteId, file, files }) => {
    if (sourceType === "PDF" && !file && String(rawText || "").trim().length < 20) {
        throw new ApiError(400, "Please upload a PDF file or paste source text to index.")
    }
    if (sourceType === "Photo OCR" && !file && (!files || files.length === 0)) {
        throw new ApiError(400, "Please upload at least one photo for OCR indexing.")
    }
    if (sourceType === "YouTube" && !parseYouTubeVideoId(sourceUrl)) {
        throw new ApiError(400, "Please enter a valid YouTube video URL.")
    }
    if (sourceType === "Audio Rec" && !file) {
        throw new ApiError(400, "Please record or upload an audio file to index.")
    }
    if (sourceType === "Paste" && String(rawText || "").trim().length < 20) {
        throw new ApiError(400, "Please paste at least 20 characters of study material.")
    }
    if (sourceType === "Note" && !noteId) {
        throw new ApiError(400, "Please select an existing StudeQ Note.")
    }
}

export const createRagController = ({
    ragSvc = defaultRagService,
    creditSvc = defaultCreditService,
    jobRepo = ragJobRepository,
    notifRepo = notificationRepository,
    webPush = sendWebPushToUser,
    socketEmitter = emitToUserSockets,
} = {}) => {
    const listDocuments = asyncHandler(async (req, res) => {
        const course = String(req.query?.course || "All Courses")
        const docs = await ragSvc.listDocuments({ userId: req.user.id, course })
        return res.status(200).json(new ApiResponse(200, docs, "RAG notebooks fetched"))
    })

    const getDocumentDetail = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const doc = await ragSvc.getDocumentDetail({ docId: req.params.docId, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, doc, "RAG document fetched"))
    })

    const getJobStatus = asyncHandler(async (req, res) => {
        const jobId = String(req.params.jobId || "").trim()
        if (!jobId) throw new ApiError(400, "jobId is required")
        const job = await jobRepo.findByJobIdForUser(jobId, req.user.id)
        if (!job) throw new ApiError(404, "RAG indexing job not found")
        return res.status(200).json(new ApiResponse(200, job, "RAG job status fetched"))
    })

    const updateDocument = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const { data, error } = ragUpdateSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const doc = await ragSvc.updateDocument({ docId: req.params.docId, userId: req.user.id, patch: data })
        return res.status(200).json(new ApiResponse(200, doc, "RAG notebook updated"))
    })

    const getPageExcerpt = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const page = await ragSvc.getPageExcerpt({
            docId: req.params.docId,
            userId: req.user.id,
            pageNumber: Number(req.params.pageNumber),
        })
        return res.status(200).json(new ApiResponse(200, page, "Page excerpt fetched"))
    })

    const runUploadOrAddSource = async (req, res, { existingDocId = null } = {}) => {
        const rawSingleFile = req.file || req.files?.file?.[0] || null
        const rawMultiFiles = Array.isArray(req.files?.files) ? req.files.files : []

        const { data, error } = ragUploadBodySchema.safeParse(req.body || {})
        if (error) {
            if (rawSingleFile?.path) await fs.promises.unlink(rawSingleFile.path).catch(() => {})
            await Promise.all(rawMultiFiles.map((f) => f?.path && fs.promises.unlink(f.path).catch(() => {})))
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_validation_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        // Default to Paste if rawText is provided without a PDF file
        const effectiveSourceType =
            data.sourceType === "PDF" && !rawSingleFile && data.rawText?.trim().length >= 20
                ? "Paste"
                : data.sourceType

        try {
            validateRagSourceUpfront({
                ...data,
                sourceType: effectiveSourceType,
                file: rawSingleFile,
                files: rawMultiFiles,
            })
        } catch (valErr) {
            if (rawSingleFile?.path) await fs.promises.unlink(rawSingleFile.path).catch(() => {})
            await Promise.all(rawMultiFiles.map((f) => f?.path && fs.promises.unlink(f.path).catch(() => {})))
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_validation_refund" })
            }
            throw valErr
        }

        const memFile = await readUploadedFileToMemory(rawSingleFile)
        const memFiles = await Promise.all(rawMultiFiles.map(readUploadedFileToMemory))

        // Heavy sources run asynchronously in background when asyncMode !== false
        const shouldRunAsync =
            data.asyncMode === true || (data.asyncMode !== false && HEAVY_SOURCE_TYPES.has(effectiveSourceType))

        if (!shouldRunAsync) {
            try {
                const doc = existingDocId
                    ? await ragSvc.addSourceToDocument({
                          docId: existingDocId,
                          userId: req.user.id,
                          title: data.title,
                          sourceType: effectiveSourceType,
                          file: memFile,
                          files: memFiles,
                          rawText: data.rawText,
                          sourceUrl: data.sourceUrl,
                          noteId: data.noteId,
                      })
                    : await ragSvc.uploadAndIndexDocument({
                          userId: req.user.id,
                          title: data.title,
                          course: data.course,
                          sourceType: effectiveSourceType,
                          file: memFile,
                          files: memFiles,
                          rawText: data.rawText,
                          sourceUrl: data.sourceUrl,
                          noteId: data.noteId,
                      })
                return res.status(201).json(new ApiResponse(201, doc, "Document indexed for cited RAG"))
            } catch (err) {
                if (req.creditReceipt) {
                    await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_upload_refund" })
                }
                throw err
            }
        }

        // Async 202 Background Indexing + Persistent Notification + Socket + Web Push
        const jobId = `ragjob-${crypto.randomUUID().slice(0, 12)}`
        const userId = req.user.id
        const creditReceipt = req.creditReceipt || null
        const io = req.app?.get?.("io") || null
        const userSocketMap = req.app?.get?.("userSocketMap") || null
        const initialTitle =
            data.title?.trim() ||
            (memFile?.originalname ? memFile.originalname.replace(/\.[^/.]+$/, "").trim() : "") ||
            `${effectiveSourceType} RAG Source`

        await jobRepo.create({
            jobId,
            userId: Number(userId),
            docId: existingDocId || null,
            title: initialTitle,
            course: data.course || "General",
            sourceType: effectiveSourceType,
            status: "queued",
            stage: "queued",
            progress: 10,
            stageMeta: `Queued ${effectiveSourceType} source for grounded RAG indexing...`,
        })

        res.status(202).json(
            new ApiResponse(
                202,
                {
                    jobId,
                    docId: existingDocId || null,
                    status: "queued",
                    title: initialTitle,
                    sourceType: effectiveSourceType,
                    course: data.course || "General",
                },
                "RAG source indexing started in background"
            )
        )

        const runBackgroundIndex = async () => {
            const emitProgress = async ({ stage, progress, stageMeta }) => {
                await jobRepo
                    .updateByJobId(jobId, { status: "processing", stage, progress, stageMeta })
                    .catch(() => {})
                if (io && userSocketMap) {
                    socketEmitter(userSocketMap, io, userId, "rag:progress", {
                        jobId,
                        docId: existingDocId || null,
                        title: initialTitle,
                        sourceType: effectiveSourceType,
                        stage,
                        progress,
                        stageMeta,
                    })
                }
            }

            try {
                const doc = existingDocId
                    ? await ragSvc.addSourceToDocument({
                          docId: existingDocId,
                          userId,
                          title: data.title,
                          sourceType: effectiveSourceType,
                          file: memFile,
                          files: memFiles,
                          rawText: data.rawText,
                          sourceUrl: data.sourceUrl,
                          noteId: data.noteId,
                          onProgress: emitProgress,
                      })
                    : await ragSvc.uploadAndIndexDocument({
                          userId,
                          title: data.title,
                          course: data.course,
                          sourceType: effectiveSourceType,
                          file: memFile,
                          files: memFiles,
                          rawText: data.rawText,
                          sourceUrl: data.sourceUrl,
                          noteId: data.noteId,
                          onProgress: emitProgress,
                      })

                const docObj = typeof doc?.toObject === "function" ? doc.toObject() : doc
                const resolvedDocId = String(docObj._id || docObj.id)
                const chunksIndexed = Number(docObj.vectors || 0)

                await jobRepo
                    .updateByJobId(jobId, {
                        status: "completed",
                        stage: "completed",
                        progress: 100,
                        stageMeta: `Indexed ${chunksIndexed} chunks`,
                        docId: resolvedDocId,
                        title: docObj.title || initialTitle,
                        chunksIndexed,
                    })
                    .catch(() => {})

                const notification = await notifRepo
                    .create({
                        userId: Number(userId),
                        type: "rag_completed",
                        title: `RAG Notebook Ready: ${docObj.title || initialTitle}`,
                        message: `Indexed ${effectiveSourceType} source (${chunksIndexed} chunks). Tap to start cited Q&A.`,
                        link: `/rag/${resolvedDocId}`,
                        meta: { jobId, docId: resolvedDocId, sourceType: effectiveSourceType, chunksIndexed },
                    })
                    .catch((err) => {
                        logger.warn("RAG completion notification save failed:", err.message)
                        return null
                    })

                if (io && userSocketMap) {
                    socketEmitter(userSocketMap, io, userId, "rag:completed", {
                        jobId,
                        docId: resolvedDocId,
                        title: docObj.title || initialTitle,
                        sourceType: effectiveSourceType,
                        chunksIndexed,
                        document: docObj,
                        notification,
                    })
                    if (notification) {
                        socketEmitter(userSocketMap, io, userId, "notification:new", notification)
                    }
                }

                await webPush({
                    userId,
                    payload: notification || {
                        id: jobId,
                        type: "rag_completed",
                        title: `RAG Notebook Ready: ${docObj.title || initialTitle}`,
                        message: `Indexed ${effectiveSourceType} source (${chunksIndexed} chunks).`,
                        link: `/rag/${resolvedDocId}`,
                    },
                }).catch(() => {})
            } catch (err) {
                logger.error(`Background RAG indexing job ${jobId} failed:`, err.message)

                if (creditReceipt) {
                    const marked = await jobRepo.markCreditRefunded(jobId).catch(() => null)
                    if (marked) {
                        await creditSvc
                            .refund({ userId, receipt: creditReceipt, reason: "rag_bg_fail_refund" })
                            .catch(() => {})
                    }
                }

                await jobRepo
                    .updateByJobId(jobId, {
                        status: "failed",
                        stage: "failed",
                        progress: 100,
                        errorCode: err.code || "RAG_INDEX_FAILED",
                        errorMessage: err.message || "RAG source indexing failed.",
                    })
                    .catch(() => {})

                const notification = await notifRepo
                    .create({
                        userId: Number(userId),
                        type: "rag_failed",
                        title: `RAG Indexing Failed: ${initialTitle}`,
                        message: err.message || "Could not index this source for RAG.",
                        link: existingDocId ? `/rag/${existingDocId}` : "/rag",
                        meta: { jobId, sourceType: effectiveSourceType, errorCode: err.code || "ERROR" },
                    })
                    .catch(() => null)

                if (io && userSocketMap) {
                    socketEmitter(userSocketMap, io, userId, "rag:failed", {
                        jobId,
                        title: initialTitle,
                        sourceType: effectiveSourceType,
                        errorCode: err.code || "RAG_INDEX_FAILED",
                        message: err.message || "RAG source indexing failed.",
                        notification,
                    })
                    if (notification) {
                        socketEmitter(userSocketMap, io, userId, "notification:new", notification)
                    }
                }

                await webPush({
                    userId,
                    payload: notification || {
                        id: jobId,
                        type: "rag_failed",
                        title: `RAG Indexing Failed: ${initialTitle}`,
                        message: err.message || "Could not index this source for RAG.",
                        link: "/rag",
                    },
                }).catch(() => {})
            }
        }

        setImmediate(runBackgroundIndex)
    }

    const uploadDocument = asyncHandler(async (req, res) => runUploadOrAddSource(req, res))

    const addSource = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        return runUploadOrAddSource(req, res, { existingDocId: req.params.docId })
    })

    const toggleSource = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const { data, error } = ragToggleSourceSchema.safeParse(req.body || {})
        if (error) throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        const doc = await ragSvc.toggleSourceSelection({
            docId: req.params.docId,
            sourceId: req.params.sourceId,
            userId: req.user.id,
            selected: data.selected,
        })
        return res.status(200).json(new ApiResponse(200, doc, "Source selection updated"))
    })

    const removeSource = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const doc = await ragSvc.removeSourceFromDocument({
            docId: req.params.docId,
            sourceId: req.params.sourceId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, doc, "Source removed from notebook"))
    })

    const askQuestion = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const { data, error } = ragAskSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_ask_validation_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        try {
            const result = await ragSvc.askQuestion({
                docId: req.params.docId,
                userId: req.user.id,
                query: data.query,
                mode: "strict",
                selectedSourceIds: data.selectedSourceIds,
            })
            return res.status(200).json(new ApiResponse(200, result, "Cited answer generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_ask_refund" })
            }
            throw err
        }
    })

    const clearChat = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const doc = await ragSvc.clearMessages({ docId: req.params.docId, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, doc, "Chat thread cleared"))
    })

    const pinMessage = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const result = await ragSvc.pinMessageToNote({
            docId: req.params.docId,
            messageId: req.params.messageId,
            userId: req.user.id,
        })
        return res.status(201).json(new ApiResponse(201, result, "Insight saved to StudeQ Notes"))
    })

    const generateStudio = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const { data, error } = ragStudioGenerateSchema.safeParse(req.body || {})
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_studio_val_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        try {
            const result = await ragSvc.generateStudioArtifact({
                docId: req.params.docId,
                userId: req.user.id,
                type: data.type,
                selectedSourceIds: data.selectedSourceIds,
            })
            return res.status(201).json(new ApiResponse(201, result, "Studio output generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_studio_refund" })
            }
            throw err
        }
    })

    const saveStudioArtifact = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const result = await ragSvc.saveStudioArtifactToWorkspace({
            docId: req.params.docId,
            artifactId: req.params.artifactId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, result, "Studio artifact saved to workspace"))
    })

    const deleteDocument = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        await ragSvc.deleteDocument({ docId: req.params.docId, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, {}, "RAG document deleted"))
    })

    return {
        listDocuments,
        getDocumentDetail,
        getJobStatus,
        updateDocument,
        getPageExcerpt,
        uploadDocument,
        addSource,
        toggleSource,
        removeSource,
        askQuestion,
        clearChat,
        pinMessage,
        generateStudio,
        saveStudioArtifact,
        deleteDocument,
    }
}

const defaultCtrl = createRagController()
export const {
    listDocuments,
    getDocumentDetail,
    getJobStatus,
    updateDocument,
    getPageExcerpt,
    uploadDocument,
    addSource,
    toggleSource,
    removeSource,
    askQuestion,
    clearChat,
    pinMessage,
    generateStudio,
    saveStudioArtifact,
    deleteDocument,
} = defaultCtrl
