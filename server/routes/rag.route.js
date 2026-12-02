import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import { upload } from "../middlewares/multer.middleware.js"
import {
    listDocuments,
    getDocumentDetail,
    getPageExcerpt,
    uploadDocument,
    askQuestion,
    deleteDocument,
} from "../controllers/rag.controller.js"

const router = Router()

router.route("/").get(verifyJWT, listDocuments)
router
    .route("/upload")
    .post(
        verifyJWT,
        upload.single("file"),
        requireCredits(CREDIT_COSTS.PDF_UPLOAD, "rag_upload"),
        uploadDocument
    )
router.route("/:docId").get(verifyJWT, getDocumentDetail).delete(verifyJWT, deleteDocument)
router.route("/:docId/pages/:pageNumber").get(verifyJWT, getPageExcerpt)
router
    .route("/:docId/ask")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.RAG_QUERY, "rag_ask"), askQuestion)

export default router
