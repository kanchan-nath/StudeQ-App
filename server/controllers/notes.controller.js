import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultNoteService from "../services/noteService.js"
import defaultCreditService from "../services/creditService.js"
import { createManualNoteSchema, updateNoteSchema, togglePinSchema } from "../validators/batch2.validator.js"

const assertObjectId = (id, label = "note") => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, `Invalid ${label} ID`)
    }
}

export const createNotesController = ({
    noteSvc = defaultNoteService,
    creditSvc = defaultCreditService,
} = {}) => {
    const listNotes = asyncHandler(async (req, res) => {
        const course = String(req.query?.course || "All Courses")
        const q = String(req.query?.q || "")
        const notes = await noteSvc.listNotes({ userId: req.user.id, course, q })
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
        return res.status(201).json(new ApiResponse(201, created, "Note created"))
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

    const deleteNote = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        await noteSvc.deleteNote({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, {}, "Note deleted"))
    })

    const generateMindMap = asyncHandler(async (req, res) => {
        assertObjectId(req.params.id, "note")
        try {
            const updated = await noteSvc.generateMindMap({ id: req.params.id, userId: req.user.id })
            return res.status(200).json(new ApiResponse(200, updated, "Mind map generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "mindmap_refund" })
            }
            throw err
        }
    })

    return { listNotes, getNote, createNote, updateNote, togglePin, deleteNote, generateMindMap }
}

const defaultCtrl = createNotesController()
export const { listNotes, getNote, createNote, updateNote, togglePin, deleteNote, generateMindMap } = defaultCtrl
