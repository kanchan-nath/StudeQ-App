import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultPlanningService from "../services/planningService.js"
import defaultCreditService from "../services/creditService.js"
import {
    createTimetableSchema,
    createExamTaskSchema,
    generateExamPlanSchema,
    pinDoiSchema,
} from "../validators/batch4.validator.js"

export const createPlanningController = ({
    planSvc = defaultPlanningService,
    creditSvc = defaultCreditService,
} = {}) => {
    const listTimetable = asyncHandler(async (req, res) => {
        const events = await planSvc.listTimetable(req.user.id)
        return res.status(200).json(new ApiResponse(200, events, "Timetable events fetched"))
    })

    const addTimetableBlock = asyncHandler(async (req, res) => {
        const { data, error } = createTimetableSchema.safeParse(req.body)
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const ev = await planSvc.addTimetableBlock({ userId: req.user.id, payload: data })
        return res.status(201).json(new ApiResponse(201, ev, "Timetable block saved"))
    })

    const deleteTimetableBlock = asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, "Invalid timetable block ID")
        }
        await planSvc.deleteTimetableBlock({ id: req.params.id, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, {}, "Timetable block deleted"))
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
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "exam_plan_val_refund" })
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
        deleteTimetableBlock,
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
    deleteTimetableBlock,
    exportIcs,
    getExamPlan,
    addExamTask,
    toggleExamTask,
    generateExamPlan,
    getAnalytics,
    searchDois,
    togglePinDoi,
} = defaultCtrl
