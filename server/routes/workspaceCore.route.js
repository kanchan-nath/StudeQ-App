import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import { uploadCapture } from "../middlewares/multer.middleware.js"
import {
    saveOnboarding,
    listCourses,
    createCourse,
    getDashboard,
    unifiedSearch,
    synthesizeCapture,
    listSynthesisJobs,
    getSynthesisJobStatus,
    listNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearNotifications,
    getPushVapidKey,
    subscribePush,
    unsubscribePush,
} from "../controllers/workspaceCore.controller.js"

const router = Router()

router.route("/onboarding").post(verifyJWT, saveOnboarding)
router.route("/courses").get(verifyJWT, listCourses).post(verifyJWT, createCourse)
router.route("/dashboard").get(verifyJWT, getDashboard)
router.route("/search").get(verifyJWT, unifiedSearch)
router
    .route("/capture/synthesize")
    .post(
        verifyJWT,
        uploadCapture,
        requireCredits(CREDIT_COSTS.NOTE_SYNTHESIS, "capture_synthesis"),
        synthesizeCapture
    )
router.route("/capture/jobs").get(verifyJWT, listSynthesisJobs)
router.route("/capture/jobs/:jobId").get(verifyJWT, getSynthesisJobStatus)

router
    .route("/notifications")
    .get(verifyJWT, listNotifications)
    .delete(verifyJWT, clearNotifications)
router.route("/notifications/read-all").patch(verifyJWT, markAllNotificationsRead)
router.route("/notifications/push/vapid-key").get(verifyJWT, getPushVapidKey)
router
    .route("/notifications/push/subscribe")
    .post(verifyJWT, subscribePush)
    .delete(verifyJWT, unsubscribePush)
router.route("/notifications/:id/read").patch(verifyJWT, markNotificationRead)
router.route("/notifications/:id").delete(verifyJWT, deleteNotification)

export default router
