import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import {
    listQuizzes,
    getQuiz,
    generateQuiz,
    submitQuiz,
    remediateMissed,
} from "../controllers/quizzes.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listQuizzes)
router
    .route("/generate")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.QUIZ_GENERATE, "quiz_generate"), generateQuiz)
router.route("/:id").get(verifyJWT, getQuiz)
router.route("/:id/submit").post(verifyJWT, submitQuiz)
router.route("/:id/remediate").post(verifyJWT, remediateMissed)

export default router
