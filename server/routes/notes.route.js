import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import {
    listNotes,
    getNote,
    createNote,
    updateNote,
    togglePin,
    deleteNote,
    generateMindMap,
} from "../controllers/notes.controller.js"

const router = Router()

router.route("/notes").get(verifyJWT, listNotes).post(verifyJWT, createNote)
router.route("/notes/:id").get(verifyJWT, getNote).patch(verifyJWT, updateNote).delete(verifyJWT, deleteNote)
router.route("/notes/:id/pin").patch(verifyJWT, togglePin)
router
    .route("/notes/:id/mindmap")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.MINDMAP_GENERATE, "mindmap_generate"), generateMindMap)

export default router
