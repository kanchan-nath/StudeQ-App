import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import { uploadCapture } from "../middlewares/multer.middleware.js"
import {
    listQuizzes,
    getQuiz,
    generateQuiz,
    submitQuiz,
    resetQuiz,
    deleteQuiz,
    remediateMissed,
} from "../controllers/quizzes.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listQuizzes)
router
    .route("/generate")
    .post(
        verifyJWT,
        uploadCapture,
        requireCredits(CREDIT_COSTS.QUIZ_GENERATE, "quiz_generate"),
        generateQuiz
    )
router.route("/:id").get(verifyJWT, getQuiz).delete(verifyJWT, deleteQuiz)
router.route("/:id/submit").post(verifyJWT, submitQuiz)
router.route("/:id/reset").post(verifyJWT, resetQuiz)
router.route("/:id/remediate").post(verifyJWT, remediateMissed)

export default router
