import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import {
    listDecks,
    getDeck,
    createManualDeck,
    generateAiDeck,
    reviewCard,
    exportCsv,
    deleteDeck,
    listOcclusion,
    addOcclusionMask,
} from "../controllers/flashcards.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listDecks).post(verifyJWT, createManualDeck)
router
    .route("/generate")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.FLASHCARD_GENERATE, "flashcard_generate"), generateAiDeck)
router.route("/occlusion").get(verifyJWT, listOcclusion).post(verifyJWT, addOcclusionMask)
router.route("/occlusion/:occId/masks").post(verifyJWT, addOcclusionMask)
router.route("/:id").get(verifyJWT, getDeck).delete(verifyJWT, deleteDeck)
router.route("/:id/cards/:cardId/review").post(verifyJWT, reviewCard)
router.route("/:id/export.csv").get(verifyJWT, exportCsv)

export default router
