import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import { uploadCapture } from "../middlewares/multer.middleware.js"
import {
    listDecks,
    getDeck,
    getJobStatus,
    createManualDeck,
    generateAiDeck,
    importCsvDeck,
    importFormattedDeck,
    bulkUpdateCards,
    addCard,
    updateCard,
    deleteCard,
    reviewCard,
    exportCsv,
    deleteDeck,
    listOcclusion,
    saveOcclusionDiagram,
    addOcclusionMask,
    removeOcclusionMask,
} from "../controllers/flashcards.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listDecks).post(verifyJWT, createManualDeck)
router
    .route("/generate")
    .post(
        verifyJWT,
        uploadCapture,
        requireCredits(CREDIT_COSTS.FLASHCARD_GENERATE, "flashcard_generate"),
        generateAiDeck
    )
router.route("/jobs/:jobId").get(verifyJWT, getJobStatus)
router.route("/import-csv").post(verifyJWT, importCsvDeck)
router.route("/import").post(verifyJWT, importFormattedDeck)
router.route("/occlusion").get(verifyJWT, listOcclusion).post(verifyJWT, addOcclusionMask)
router.route("/occlusion/diagram").post(verifyJWT, saveOcclusionDiagram)
router.route("/occlusion/:occId/masks").post(verifyJWT, addOcclusionMask)
router.route("/occlusion/:occId/masks/:maskId").delete(verifyJWT, removeOcclusionMask)
router.route("/:id").get(verifyJWT, getDeck).delete(verifyJWT, deleteDeck)
router.route("/:id/cards").post(verifyJWT, addCard)
router.route("/:id/cards/bulk").post(verifyJWT, bulkUpdateCards)
router.route("/:id/cards/:cardId").patch(verifyJWT, updateCard).delete(verifyJWT, deleteCard)
router.route("/:id/cards/:cardId/review").post(verifyJWT, reviewCard)
router.route("/:id/export.csv").get(verifyJWT, exportCsv)

export default router
