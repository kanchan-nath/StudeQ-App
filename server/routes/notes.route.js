import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import {
    listNotes,
    getNote,
    createNote,
    getOrCreateDailyNote,
    updateNote,
    togglePin,
    moveNote,
    renameNote,
    shareNote,
    getSharedNote,
    getNoteVersions,
    restoreNoteVersion,
    deleteNote,
    generateMindMap,
} from "../controllers/notes.controller.js"

const router = Router()

router.route("/notes/shared/:token").get(getSharedNote)
router.route("/notes").get(verifyJWT, listNotes).post(verifyJWT, createNote)
router.route("/notes/daily").post(verifyJWT, getOrCreateDailyNote)
router.route("/notes/:id").get(verifyJWT, getNote).patch(verifyJWT, updateNote).delete(verifyJWT, deleteNote)
router.route("/notes/:id/pin").patch(verifyJWT, togglePin)
router.route("/notes/:id/move").patch(verifyJWT, moveNote)
router.route("/notes/:id/rename").patch(verifyJWT, renameNote)
router.route("/notes/:id/share").post(verifyJWT, shareNote)
router.route("/notes/:id/versions").get(verifyJWT, getNoteVersions)
router.route("/notes/:id/versions/:versionId/restore").post(verifyJWT, restoreNoteVersion)
router
    .route("/notes/:id/mindmap")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.MINDMAP_GENERATE, "mindmap_generate"), generateMindMap)

export default router
