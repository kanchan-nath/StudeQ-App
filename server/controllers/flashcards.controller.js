import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultFsrsService, { formatDeckCsv } from "../services/fsrsService.js"
import defaultCreditService from "../services/creditService.js"
import { grantXP } from "../services/xpService.js"
import logger from "../logger/index.js"
import {
    createDeckSchema,
    aiGenerateDeckSchema,
    reviewCardSchema,
    addOcclusionMaskSchema,
} from "../validators/batch3.validator.js"

const assertObjectId = (id, label = "deck") => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, `Invalid ${label} ID`)
    }
}

export const createFlashcardsController = ({
    fsrsSvc = defaultFsrsService,
    creditSvc = defaultCreditService,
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

    const createManualDeck = asyncHandler(async (req, res) => {
        const { data, error } = createDeckSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const deck = await fsrsSvc.createManualDeck({ userId: req.user.id, ...data })
        return res.status(201).json(new ApiResponse(201, deck, "Flashcard deck created"))
    })

    const generateAiDeck = asyncHandler(async (req, res) => {
        const { data, error } = aiGenerateDeckSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "fc_val_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        try {
            const deck = await fsrsSvc.generateAiDeck({ userId: req.user.id, ...data })
            return res.status(201).json(new ApiResponse(201, deck, "AI flashcard deck generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "fc_ai_refund" })
            }
            throw err
        }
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
            mask: { label: data.label, x: data.x, y: data.y, w: data.w, h: data.h },
        })
        return res.status(201).json(new ApiResponse(201, saved, "Occlusion mask saved"))
    })

    return {
        listDecks,
        getDeck,
        createManualDeck,
        generateAiDeck,
        reviewCard,
        exportCsv,
        deleteDeck,
        listOcclusion,
        addOcclusionMask,
    }
}

const defaultCtrl = createFlashcardsController()
export const {
    listDecks,
    getDeck,
    createManualDeck,
    generateAiDeck,
    reviewCard,
    exportCsv,
    deleteDeck,
    listOcclusion,
    addOcclusionMask,
} = defaultCtrl
