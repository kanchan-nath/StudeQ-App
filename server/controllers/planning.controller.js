import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultPlanningService from "../services/planningService.js"
import defaultCreditService from "../services/creditService.js"
import {
    createTimetableSchema,
    updateTimetableSchema,
    freeSlotsQuerySchema,
    autoScheduleSchema,
    autoScheduleCommitSchema,
    importIcsSchema,
    createExamTaskSchema,
    generateExamPlanSchema,
    pinDoiSchema,
} from "../validators/batch4.validator.js"

export const createPlanningController = ({
    planSvc = defaultPlanningService,
    creditSvc = defaultCreditService,
} = {}) => {
    const listTimetable = asyncHandler(async (req, res) => {
        const events = await planSvc.listTimetable(req.user.id, req.query || {})
        return res.status(200).json(new ApiResponse(200, events, "Timetable events fetched"))
    })

    const addTimetableBlock = asyncHandler(async (req, res) => {
        const { data, error } = createTimetableSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        try {
            const ev = await planSvc.addTimetableBlock({
                userId: req.user.id,
                payload: data,
                io: req.app?.get?.("io") || null,
                userSocketMap: req.app?.get?.("userSocketMap") || null,
            })
            return res.status(201).json(new ApiResponse(201, ev, "Timetable block saved"))
        } catch (err) {
            if (err.statusCode === 409 && err.conflicts) {
                return res.status(409).json({
                    success: false,
                    statusCode: 409,
                    message: err.message,
                    data: { conflicts: err.conflicts },
                })
            }
            throw err
        }
    })

    const updateTimetableBlock = asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid timetable block ID")
        }
        const { data, error } = updateTimetableSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        try {
            const updated = await planSvc.updateTimetableBlock({
                id: req.params.id,
                userId: req.user.id,
                payload: data,
                io: req.app?.get?.("io") || null,
                userSocketMap: req.app?.get?.("userSocketMap") || null,
            })
            return res.status(200).json(new ApiResponse(200, updated, "Timetable block updated"))
        } catch (err) {
            if (err.statusCode === 409 && err.conflicts) {
                return res.status(409).json({
                    success: false,
                    statusCode: 409,
                    message: err.message,
                    data: { conflicts: err.conflicts },
                })
            }
            throw err
        }
    })

    const deleteTimetableBlock = asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid timetable block ID")
        }
        const scope = ["this", "following", "all"].includes(req.query?.scope) ? req.query.scope : "all"
        const instanceDate = String(req.query?.instanceDate || "")
        await planSvc.deleteTimetableBlock({
            id: req.params.id,
            userId: req.user.id,
            scope,
            instanceDate,
        })
        return res.status(200).json(new ApiResponse(200, {}, "Timetable block deleted"))
    })

    const getFreeSlots = asyncHandler(async (req, res) => {
        const { data, error } = freeSlotsQuerySchema.safeParse(req.query || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const result = await planSvc.getFreeSlots(req.user.id, data)
        return res.status(200).json(new ApiResponse(200, result, "Free study slots computed"))
    })

    const previewAutoSchedule = asyncHandler(async (req, res) => {
        const { data, error } = autoScheduleSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const plan = await planSvc.previewAutoSchedule(req.user.id, data)
        return res.status(200).json(new ApiResponse(200, plan, "Auto-schedule preview ready"))
    })

    const commitAutoSchedule = asyncHandler(async (req, res) => {
        const { data, error } = autoScheduleCommitSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const result = await planSvc.commitAutoSchedule(req.user.id, data, {
            io: req.app?.get?.("io") || null,
            userSocketMap: req.app?.get?.("userSocketMap") || null,
        })
        return res.status(201).json(new ApiResponse(201, result, "Auto-scheduled blocks saved"))
    })

    const importIcs = asyncHandler(async (req, res) => {
        const { data, error } = importIcsSchema.safeParse(req.body || {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const result = await planSvc.importTimetableIcs(req.user.id, data, {
            io: req.app?.get?.("io") || null,
            userSocketMap: req.app?.get?.("userSocketMap") || null,
        })
        return res.status(201).json(new ApiResponse(201, result, "Calendar .ics imported"))
    })

    const getTimetableAnalytics = asyncHandler(async (req, res) => {
        const stats = await planSvc.getTimetableAnalytics(req.user.id)
        return res.status(200).json(new ApiResponse(200, stats, "Timetable analytics fetched"))
    })

    const exportIcs = asyncHandler(async (req, res) => {
        const ics = await planSvc.exportTimetableIcs(req.user.id)
        res.setHeader("Content-Type", "text/calendar; charset=utf-8")
        res.setHeader("Content-Disposition", "attachment; filename=\"studeq-study-timetable.ics\"")
        return res.status(200).send(ics)
    })

    const getExamPlan = asyncHandler(async (req, res) => {
        const plan = await planSvc.getExamPlan(req.user.id)
        return res.status(200).json(new ApiResponse(200, plan, "Exam plan fetched"))
    })

    const addExamTask = asyncHandler(async (req, res) => {
        const { data, error } = createExamTaskSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const plan = await planSvc.addExamTask({ userId: req.user.id, ...data })
        return res.status(201).json(new ApiResponse(201, plan, "Exam task added"))
    })

    const toggleExamTask = asyncHandler(async (req, res) => {
        const plan = await planSvc.toggleExamTask({
            userId: req.user.id,
            taskId: req.params.taskId,
        })
        return res.status(200).json(new ApiResponse(200, plan, "Task completion updated"))
    })

    const generateExamPlan = asyncHandler(async (req, res) => {
        const { data, error } = generateExamPlanSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({
                    userId: req.user.id,
                    receipt: req.creditReceipt,
                    reason: "exam_plan_val_refund",
                })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const plan = await planSvc.generateExamPlan({ userId: req.user.id, ...data })
        return res.status(200).json(new ApiResponse(200, plan, "AI Exam study plan generated"))
    })

    const getAnalytics = asyncHandler(async (req, res) => {
        const summary = await planSvc.getAnalytics({ user: req.user })
        return res.status(200).json(new ApiResponse(200, summary, "Mastery analytics fetched"))
    })

    const searchDois = asyncHandler(async (req, res) => {
        const items = await planSvc.searchDois({ userId: req.user.id, q: req.query?.q || "" })
        return res.status(200).json(new ApiResponse(200, items, "Academic DOIs fetched"))
    })

    const togglePinDoi = asyncHandler(async (req, res) => {
        const { data, error } = pinDoiSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const saved = await planSvc.togglePinDoi({ userId: req.user.id, item: data })
        return res.status(200).json(new ApiResponse(200, saved, "DOI pin state toggled"))
    })

    return {
        listTimetable,
        addTimetableBlock,
        updateTimetableBlock,
        deleteTimetableBlock,
        getFreeSlots,
        previewAutoSchedule,
        commitAutoSchedule,
        importIcs,
        getTimetableAnalytics,
        exportIcs,
        getExamPlan,
        addExamTask,
        toggleExamTask,
        generateExamPlan,
        getAnalytics,
        searchDois,
        togglePinDoi,
    }
}

const defaultCtrl = createPlanningController()
export const {
    listTimetable,
    addTimetableBlock,
    updateTimetableBlock,
    deleteTimetableBlock,
    getFreeSlots,
    previewAutoSchedule,
    commitAutoSchedule,
    importIcs,
    getTimetableAnalytics,
    exportIcs,
    getExamPlan,
    addExamTask,
    toggleExamTask,
    generateExamPlan,
    getAnalytics,
    searchDois,
    togglePinDoi,
} = defaultCtrl
