import crypto from "crypto"
import fs from "fs"
import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultFsrsService, { formatDeckCsv } from "../services/fsrsService.js"
import defaultCreditService from "../services/creditService.js"
import { flashcardJobRepository } from "../repositories/batch3.repository.js"
import { notificationRepository } from "../repositories/pdfSynthesis.repository.js"
import { emitToUserSockets } from "../services/queueEvents.js"
import { sendWebPushToUser } from "../adapters/notifications/webPush.js"
import { parseYouTubeVideoId } from "../adapters/media/youtubeTranscript.js"
import { grantXP } from "../services/xpService.js"
import logger from "../logger/index.js"
import {
    createDeckSchema,
    aiGenerateDeckSchema,
    cardPayloadSchema,
    updateCardSchema,
    bulkCardsActionSchema,
    importCsvDeckSchema,
    importFormattedDeckSchema,
    reviewCardSchema,
    addOcclusionMaskSchema,
    saveOcclusionDiagramSchema,
} from "../validators/batch3.validator.js"

const assertObjectId = (id, label = "deck") => {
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

const validateSourceInputUpfront = ({ sourceType, topic, rawText, sourceUrl, noteId, title, file, files }) => {
    if (sourceType === "PDF" && !file) {
        throw new ApiError(400, "Please upload a PDF file to generate flashcards.")
    }
    if (sourceType === "Photo OCR" && (!files?.length && !file)) {
        throw new ApiError(400, "Please upload at least one photo for OCR flashcards.")
    }
    if (sourceType === "YouTube" && !parseYouTubeVideoId(sourceUrl)) {
        throw new ApiError(400, "Please enter a valid YouTube video URL.")
    }
    if (sourceType === "Audio Rec" && !file) {
        throw new ApiError(400, "Please record or upload an audio file to generate flashcards.")
    }
    if (sourceType === "Paste" && String(rawText || topic || "").trim().length < 20) {
        throw new ApiError(400, "Please paste at least 20 characters of study material.")
    }
    if (sourceType === "Note" && !noteId) {
        throw new ApiError(400, "Please select an existing StudeQ Note.")
    }
    if (sourceType === "Topic" && String(topic || title || "").trim().length < 2) {
        throw new ApiError(400, "Please enter a topic (at least 2 characters).")
    }
}

export const createFlashcardsController = ({
    fsrsSvc = defaultFsrsService,
    creditSvc = defaultCreditService,
    jobRepo = flashcardJobRepository,
    notifRepo = notificationRepository,
    webPush = sendWebPushToUser,
    socketEmitter = emitToUserSockets,
} = {}) => {
    const listDecks = asyncHandler(async (req, res) => {
        const course = String(req.query?.course || "All Courses")
        const data = await fsrsSvc.listDecks({ userId: req.user.id, course })
        return res.status(200).json(new ApiResponse(200, data, "Flashcards fetched"))
    })

    const getDeck = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const deck = await fsrsSvc.getDeck({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, deck, "Deck fetched"))
    })

    const getJobStatus = asyncHandler(async (req, res) => {
        const jobId = String(req.params.jobId || "").trim()
        if (!jobId) throw new ApiError(400, "jobId is required")
        const job = await jobRepo.findByJobIdForUser(jobId, req.user.id)
        if (!job) throw new ApiError(404, "Flashcard generation job not found")
        return res.status(200).json(new ApiResponse(200, job, "Flashcard job status fetched"))
    })

    const createManualDeck = asyncHandler(async (req, res) => {
        const { data, error } = createDeckSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const deck = await fsrsSvc.createManualDeck({ userId: req.user.id, ...data })
        return res.status(201).json(new ApiResponse(201, deck, "Flashcard deck created"))
    })

    const generateAiDeck = asyncHandler(async (req, res) => {
        const rawSingleFile = req.file || req.files?.file?.[0] || null
        const rawMultiFiles = Array.isArray(req.files?.files) ? req.files.files : []

        const { data, error } = aiGenerateDeckSchema.safeParse(req.body)
        if (error) {
            if (rawSingleFile?.path) await fs.promises.unlink(rawSingleFile.path).catch(() => {})
            await Promise.all(rawMultiFiles.map((f) => f?.path && fs.promises.unlink(f.path).catch(() => {})))
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "fc_val_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        try {
            validateSourceInputUpfront({
                ...data,
                file: rawSingleFile,
                files: rawMultiFiles,
            })
        } catch (valErr) {
            if (rawSingleFile?.path) await fs.promises.unlink(rawSingleFile.path).catch(() => {})
            await Promise.all(rawMultiFiles.map((f) => f?.path && fs.promises.unlink(f.path).catch(() => {})))
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "fc_val_refund" })
            }
            throw valErr
        }

        // Read uploaded files into memory BEFORE returning 202 so background task is self-contained
        const memFile = await readUploadedFileToMemory(rawSingleFile)
        const memFiles = await Promise.all(rawMultiFiles.map(readUploadedFileToMemory))

        // Synchronous fallback when asyncMode === false
        if (data.asyncMode === false) {
            try {
                const deck = await fsrsSvc.generateAiDeck({
                    userId: req.user.id,
                    ...data,
                    file: memFile,
                    files: memFiles,
                })
                return res.status(201).json(new ApiResponse(201, deck, "AI flashcard deck generated"))
            } catch (err) {
                if (req.creditReceipt) {
                    await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "fc_ai_refund" })
                }
                throw err
            }
        }

        // Async 202 Background Generation + Persistent Notification + Socket + Web Push
        const jobId = `fcjob-${crypto.randomUUID().slice(0, 12)}`
        const userId = req.user.id
        const creditReceipt = req.creditReceipt || null
        const io = req.app?.get?.("io") || null
        const userSocketMap = req.app?.get?.("userSocketMap") || null
        const initialTitle =
            data.title?.trim() ||
            (memFile?.originalname ? memFile.originalname.replace(/\.[^/.]+$/, "").trim() : "") ||
            (data.topic?.trim() ? data.topic.trim().slice(0, 48) : `${data.sourceType} Flashcards`)

        await jobRepo.create({
            jobId,
            userId: Number(userId),
            title: initialTitle,
            course: data.course || "General",
            sourceType: data.sourceType,
            cardStyle: data.cardStyle,
            cardCount: data.count,
            status: "queued",
            stage: "queued",
            progress: 8,
            stageMeta: `Queued ${data.sourceType} flashcard generation...`,
        })

        // Respond immediately so user can switch tabs or close the browser safely
        res.status(202).json(
            new ApiResponse(
                202,
                {
                    jobId,
                    status: "queued",
                    title: initialTitle,
                    sourceType: data.sourceType,
                    course: data.course || "General",
                    cardCount: data.count,
                },
                "Flashcard generation started in background"
            )
        )

        const runBackgroundJob = async () => {
            const emitProgress = async ({ stage, progress, stageMeta }) => {
                await jobRepo
                    .updateByJobId(jobId, { status: "processing", stage, progress, stageMeta })
                    .catch(() => {})
                if (io && userSocketMap) {
                    socketEmitter(userSocketMap, io, userId, "flashcard:progress", {
                        jobId,
                        title: initialTitle,
                        sourceType: data.sourceType,
                        course: data.course || "General",
                        stage,
                        progress,
                        stageMeta,
                    })
                }
            }

            try {
                const deck = await fsrsSvc.generateAiDeck({
                    userId,
                    ...data,
                    file: memFile,
                    files: memFiles,
                    onProgress: emitProgress,
                })

                const deckObj = typeof deck?.toObject === "function" ? deck.toObject() : deck
                const deckId = String(deckObj._id || deckObj.id)
                const cardsGenerated = Array.isArray(deckObj.cards) ? deckObj.cards.length : 0

                await jobRepo
                    .updateByJobId(jobId, {
                        status: "completed",
                        stage: "completed",
                        progress: 100,
                        stageMeta: `Generated ${cardsGenerated} flashcards`,
                        deckId,
                        title: deckObj.title || initialTitle,
                        cardsGenerated,
                    })
                    .catch(() => {})

                const notification = await notifRepo
                    .create({
                        userId: Number(userId),
                        type: "flashcard_completed",
                        title: `Flashcard Deck Ready: ${deckObj.title || initialTitle}`,
                        message: `Generated ${cardsGenerated} FSRS cards from ${data.sourceType}. Tap to start studying.`,
                        link: `/flashcards/${deckId}/study`,
                        meta: { jobId, deckId, sourceType: data.sourceType, cardsGenerated },
                    })
                    .catch((err) => {
                        logger.warn("Flashcard completion notification save failed:", err.message)
                        return null
                    })

                if (io && userSocketMap) {
                    socketEmitter(userSocketMap, io, userId, "flashcard:completed", {
                        jobId,
                        deckId,
                        title: deckObj.title || initialTitle,
                        sourceType: data.sourceType,
                        cardsGenerated,
                        deck: deckObj,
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
                        type: "flashcard_completed",
                        title: `Flashcard Deck Ready: ${deckObj.title || initialTitle}`,
                        message: `Generated ${cardsGenerated} FSRS cards from ${data.sourceType}.`,
                        link: `/flashcards/${deckId}/study`,
                    },
                }).catch(() => {})
            } catch (err) {
                logger.error(`Background flashcard job ${jobId} failed:`, err.message)

                if (creditReceipt) {
                    const marked = await jobRepo.markCreditRefunded(jobId).catch(() => null)
                    if (marked) {
                        await creditSvc
                            .refund({ userId, receipt: creditReceipt, reason: "fc_bg_fail_refund" })
                            .catch(() => {})
                    }
                }

                await jobRepo
                    .updateByJobId(jobId, {
                        status: "failed",
                        stage: "failed",
                        progress: 100,
                        errorCode: err.code || "FLASHCARD_GENERATION_FAILED",
                        errorMessage: err.message || "Flashcard generation failed.",
                    })
                    .catch(() => {})

                const notification = await notifRepo
                    .create({
                        userId: Number(userId),
                        type: "flashcard_failed",
                        title: `Flashcard Generation Failed: ${initialTitle}`,
                        message: err.message || "Could not generate flashcards from this source.",
                        link: "/flashcards",
                        meta: { jobId, sourceType: data.sourceType, errorCode: err.code || "ERROR" },
                    })
                    .catch(() => null)

                if (io && userSocketMap) {
                    socketEmitter(userSocketMap, io, userId, "flashcard:failed", {
                        jobId,
                        title: initialTitle,
                        sourceType: data.sourceType,
                        errorCode: err.code || "FLASHCARD_GENERATION_FAILED",
                        message: err.message || "Flashcard generation failed.",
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
                        type: "flashcard_failed",
                        title: `Flashcard Generation Failed: ${initialTitle}`,
                        message: err.message || "Could not generate flashcards from this source.",
                        link: "/flashcards",
                    },
                }).catch(() => {})
            }
        }

        setImmediate(runBackgroundJob)
    })

    const importCsvDeck = asyncHandler(async (req, res) => {
        const { data, error } = importCsvDeckSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const deck = await fsrsSvc.importCsvDeck({ userId: req.user.id, ...data })
        return res.status(201).json(new ApiResponse(201, deck, "CSV deck imported"))
    })

    const importFormattedDeck = asyncHandler(async (req, res) => {
        const { data, error } = importFormattedDeckSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const deck = await fsrsSvc.importFormattedDeck({ userId: req.user.id, ...data })
        return res.status(201).json(new ApiResponse(201, deck, "Deck imported"))
    })

    const bulkUpdateCards = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const { data, error } = bulkCardsActionSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await fsrsSvc.bulkUpdateCards({
            deckId: req.params.id,
            userId: req.user.id,
            ...data,
        })
        return res.status(200).json(new ApiResponse(200, out, "Bulk card action applied"))
    })

    const addCard = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const { data, error } = cardPayloadSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        if (!data.clozeTemplate && (!data.front || !data.back)) {
            throw new ApiError(400, "Card requires front and back (or a clozeTemplate).")
        }
        const out = await fsrsSvc.addCard({ deckId: req.params.id, userId: req.user.id, card: data })
        return res.status(201).json(new ApiResponse(201, out, "Flashcard added"))
    })

    const updateCard = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const { data, error } = updateCardSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const out = await fsrsSvc.updateCard({
            deckId: req.params.id,
            cardId: req.params.cardId,
            userId: req.user.id,
            patch: data,
        })
        return res.status(200).json(new ApiResponse(200, out, "Flashcard updated"))
    })

    const deleteCard = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const deck = await fsrsSvc.deleteCard({
            deckId: req.params.id,
            cardId: req.params.cardId,
            userId: req.user.id,
        })
        return res.status(200).json(new ApiResponse(200, deck, "Flashcard deleted"))
    })

    const reviewCard = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const { data, error } = reviewCardSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const out = await fsrsSvc.reviewCard({
            deckId: req.params.id,
            cardId: req.params.cardId,
            userId: req.user.id,
            rating: data.rating,
        })

        try {
            await grantXP(req.user.id, "FLASHCARD_SESSION")
        } catch (err) {
            logger.error("Flashcard review XP failed:", err.message)
        }

        return res.status(200).json(new ApiResponse(200, out, "FSRS card reviewed"))
    })

    const exportCsv = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        const deck = await fsrsSvc.getDeck({ id: req.params.id, userId: req.user.id })
        const csv = formatDeckCsv(deck)
        res.setHeader("Content-Type", "text/csv; charset=utf-8")
        res.setHeader("Content-Disposition", `attachment; filename="studeq-${req.params.id}.csv"`)
        return res.status(200).send(csv)
    })

    const deleteDeck = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id)
        await fsrsSvc.deleteDeck({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, {}, "Deck deleted"))
    })

    const listOcclusion = asyncHandler(async (req, res) => {
        const items = await fsrsSvc.listOcclusion({ userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, items, "Occlusion diagrams fetched"))
    })

    const saveOcclusionDiagram = asyncHandler(async (req, res) => {
        const { data, error } = saveOcclusionDiagramSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        if (data.occId) assertObjectId(data.occId, "occlusion diagram")
        const saved = await fsrsSvc.saveOcclusionDiagram({
            userId: req.user.id,
            ...data,
        })
        return res.status(201).json(new ApiResponse(201, saved, "Occlusion diagram saved"))
    })

    const addOcclusionMask = asyncHandler(async (req, res) => {
        const { occId } = req.params
        if (occId) assertObjectId(occId, "occlusion diagram")
        const { data, error } = addOcclusionMaskSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const saved = await fsrsSvc.addOcclusionMask({
            userId: req.user.id,
            occId: occId || null,
            title: data.title,
            course: data.course,
            imageUrl: data.imageUrl,
            mask: { label: data.label, x: data.x, y: data.y, w: data.w, h: data.h },
        })
        return res.status(201).json(new ApiResponse(201, saved, "Occlusion mask saved"))
    })

    const removeOcclusionMask = asyncHandler(async (req, res) => {
        const { occId, maskId } = req.params
        assertObjectId(occId, "occlusion diagram")
        const saved = await fsrsSvc.removeOcclusionMask({
            userId: req.user.id,
            occId,
            maskId,
        })
        return res.status(200).json(new ApiResponse(200, saved, "Occlusion mask removed"))
    })

    return {
        listDecks,
        getDeck,
        getJobStatus,
        createManualDeck,
        generateAiDeck,
        importCsvDeck,
        importFormattedDeck,
        bulkUpdateCards,
        addCard,
        updateCard,
        deleteCard,
        reviewCard,
        exportCsv,
        deleteDeck,
        listOcclusion,
        saveOcclusionDiagram,
        addOcclusionMask,
        removeOcclusionMask,
    }
}

const defaultCtrl = createFlashcardsController()
export const {
    listDecks,
    getDeck,
    getJobStatus,
    createManualDeck,
    generateAiDeck,
    importCsvDeck,
    importFormattedDeck,
    bulkUpdateCards,
    addCard,
    updateCard,
    deleteCard,
    reviewCard,
    exportCsv,
    deleteDeck,
    listOcclusion,
    saveOcclusionDiagram,
    addOcclusionMask,
    removeOcclusionMask,
} = defaultCtrl
