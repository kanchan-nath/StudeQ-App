import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultNoteService from "../services/noteService.js"
import defaultCreditService from "../services/creditService.js"
import defaultPostHogAdapter from "../adapters/analytics/posthogAdapter.js"
import {
    createManualNoteSchema,
    updateNoteSchema,
    togglePinSchema,
    listNotesQuerySchema,
    moveNoteSchema,
    renameNoteSchema,
    dailyNoteBodySchema,
    restoreVersionParamSchema,
    shareTokenParamSchema,
} from "../validators/batch2.validator.js"

const assertObjectId = (id, label = "note") => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, `Invalid ${label} ID`)
    }
}

export const createNotesController = ({
    noteSvc = defaultNoteService,
    creditSvc = defaultCreditService,
    analytics = defaultPostHogAdapter,
} = {}) => {
    const listNotes = asyncHandler(async (req, res) => {
        const parsed = listNotesQuerySchema.safeParse(req.query ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const notes = await noteSvc.listNotes({
            userId: req.user.id,
            course: parsed.data.course,
            q: parsed.data.q,
            folderId: parsed.data.folderId,
            sortBy: parsed.data.sortBy,
            sortDir: parsed.data.sortDir,
        })
        return res.status(200).json(new ApiResponse(200, notes, "Notes fetched"))
    })

    const getNote = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const note = await noteSvc.getNote({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, note, "Note fetched"))
    })

    const createNote = asyncHandler(async (req, res) => {
        const { data, error } = createManualNoteSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const created = await noteSvc.createManualNote({ userId: req.user.id, payload: data })
        analytics.captureEvent({
            distinctId: req.user.id,
            event: "note_created",
            properties: { source: "manual" },
        })
        return res.status(201).json(new ApiResponse(201, created, "Note created"))
    })

    const getOrCreateDailyNote = asyncHandler(async (req, res) => {
        const parsed = dailyNoteBodySchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const { note, created } = await noteSvc.getOrCreateDailyNote({
            userId: req.user.id,
            date: parsed.data.date,
            course: parsed.data.course,
        })
        const statusCode = created ? 201 : 200
        return res
            .status(statusCode)
            .json(new ApiResponse(statusCode, note, created ? "Daily note created" : "Daily note fetched"))
    })

    const updateNote = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const { data, error } = updateNoteSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await noteSvc.updateNote({ id: req.params.id, userId: req.user.id, updates: data })
        return res.status(200).json(new ApiResponse(200, updated, "Note updated"))
    })

    const togglePin = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const { data, error } = togglePinSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const updated = await noteSvc.togglePin({ id: req.params.id, userId: req.user.id, isPinned: data.isPinned })
        return res.status(200).json(new ApiResponse(200, updated, "Note pin updated"))
    })

    const moveNote = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const parsed = moveNoteSchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const updated = await noteSvc.moveNote({
            id: req.params.id,
            userId: req.user.id,
            folderId: parsed.data.folderId,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Note moved"))
    })

    const renameNote = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const parsed = renameNoteSchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const updated = await noteSvc.renameNote({
            id: req.params.id,
            userId: req.user.id,
            title: parsed.data.title,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Note renamed"))
    })

    const shareNote = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const shareData = await noteSvc.shareNote({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, shareData, "Share link ready"))
    })

    const getSharedNote = asyncHandler(async (req, res) => {
        const parsed = shareTokenParamSchema.safeParse(req.params)
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const note = await noteSvc.getSharedNote({ token: parsed.data.token })
        return res.status(200).json(new ApiResponse(200, note, "Shared note fetched"))
    })

    const getNoteVersions = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const versions = await noteSvc.getNoteVersions({ id: req.params.id, userId: req.user.id })
        return res
            .status(200)
            .json(new ApiResponse(200, { versions, total: versions.length }, "Note versions fetched"))
    })

    const restoreNoteVersion = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        const parsed = restoreVersionParamSchema.safeParse(req.params)
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const updated = await noteSvc.restoreNoteVersion({
            id: parsed.data.id,
            userId: req.user.id,
            versionId: parsed.data.versionId,
        })
        return res.status(200).json(new ApiResponse(200, updated, "Note version restored"))
    })

    const deleteNote = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        await noteSvc.deleteNote({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, {}, "Note deleted"))
    })

    const generateMindMap = asyncHandler(async (req, res) => {
        try {
            assertObjectId(req.params.id, "note")
            const updated = await noteSvc.generateMindMap({ id: req.params.id, userId: req.user.id })
            analytics.captureEvent({
                distinctId: req.user.id,
                event: "mindmap_generated",
                properties: { source: "note" },
            })
            return res.status(200).json(new ApiResponse(200, updated, "Mind map generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "mindmap_refund" })
            }
            throw err
        }
    })

    return {
        listNotes,
        getNote,
        createNote,
        getOrCreateDailyNote,
        updateNote,
        togglePin,
        moveNote,
        renameNote,
        shareNote,
        getSharedNote,
        getNoteVersions,
        restoreNoteVersion,
        deleteNote,
        generateMindMap,
    }
}

const defaultCtrl = createNotesController()
export const {
    listNotes,
    getNote,
    createNote,
    getOrCreateDailyNote,
    updateNote,
    togglePin,
    moveNote,
    renameNote,
    shareNote,
    getSharedNote,
    getNoteVersions,
    restoreNoteVersion,
    deleteNote,
    generateMindMap,
} = defaultCtrl
