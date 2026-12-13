import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import {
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
} from "../controllers/planning.controller.js"

const router = Router()

router.route("/timetable").get(verifyJWT, listTimetable).post(verifyJWT, addTimetableBlock)
router.route("/timetable/free-slots").get(verifyJWT, getFreeSlots)
router.route("/timetable/auto-schedule/preview").post(verifyJWT, previewAutoSchedule)
router.route("/timetable/auto-schedule/commit").post(verifyJWT, commitAutoSchedule)
router.route("/timetable/import.ics").post(verifyJWT, importIcs)
router.route("/timetable/export.ics").get(verifyJWT, exportIcs)
router.route("/timetable/analytics").get(verifyJWT, getTimetableAnalytics)
router
    .route("/timetable/:id")
    .patch(verifyJWT, updateTimetableBlock)
    .delete(verifyJWT, deleteTimetableBlock)

router.route("/exam-plan").get(verifyJWT, getExamPlan)
router.route("/exam-plan/tasks").post(verifyJWT, addExamTask)
router.route("/exam-plan/tasks/:taskId").patch(verifyJWT, toggleExamTask)
router
    .route("/exam-plan/generate")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.EXAM_PLAN, "exam_plan"), generateExamPlan)

router.route("/analytics").get(verifyJWT, getAnalytics)
router.route("/analytics/doi").get(verifyJWT, searchDois)
router.route("/analytics/doi/pin").post(verifyJWT, togglePinDoi)

export default router
