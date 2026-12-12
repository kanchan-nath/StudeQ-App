import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import { upload } from "../middlewares/multer.middleware.js"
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
        upload.single("file"),
        requireCredits(CREDIT_COSTS.NOTE_SYNTHESIS, "capture_synthesis"),
        synthesizeCapture
    )
router.route("/capture/jobs").get(verifyJWT, listSynthesisJobs)
router.route("/capture/jobs/:jobId").get(verifyJWT, getSynthesisJobStatus)
router.route("/notifications").get(verifyJWT, listNotifications)
router.route("/notifications/read-all").patch(verifyJWT, markAllNotificationsRead)
router.route("/notifications/:id/read").patch(verifyJWT, markNotificationRead)

export default router
