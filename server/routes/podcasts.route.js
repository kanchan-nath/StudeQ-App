import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import {
    listEpisodes,
    getEpisode,
    generateEpisode,
    interruptHost,
} from "../controllers/podcasts.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listEpisodes)
router
    .route("/generate")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.PODCAST_GENERATE, "podcast_generate"), generateEpisode)
router.route("/:id").get(verifyJWT, getEpisode)
router
    .route("/:id/interrupt")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.TUTOR_TURN, "podcast_interrupt"), interruptHost)

export default router
