import { Router } from "express"
import { verifyJWT } from "../middlewares/auth.middleware.js"
import { requireCredits } from "../middlewares/requireCredits.middleware.js"
import { CREDIT_COSTS } from "../constants/credits.constant.js"
import { upload } from "../middlewares/multer.middleware.js"
import {
    listDocuments,
    getDocumentDetail,
    getJobStatus,
    updateDocument,
    getPageExcerpt,
    uploadDocument,
    addSource,
    toggleSource,
    removeSource,
    askQuestion,
    clearChat,
    pinMessage,
    generateStudio,
    saveStudioArtifact,
    deleteDocument,
} from "../controllers/rag.controller.js"

const router = Router()

const uploadMultiSource = upload.fields([
    { name: "file", maxCount: 1 },
    { name: "files", maxCount: 5 },
])

router.route("/").get(verifyJWT, listDocuments)
router.route("/jobs/:jobId").get(verifyJWT, getJobStatus)

router
    .route("/upload")
    .post(
        verifyJWT,
        uploadMultiSource,
        requireCredits(CREDIT_COSTS.PDF_UPLOAD, "rag_upload"),
        uploadDocument
    )

router
    .route("/:docId")
    .get(verifyJWT, getDocumentDetail)
    .patch(verifyJWT, updateDocument)
    .delete(verifyJWT, deleteDocument)

router
    .route("/:docId/sources")
    .post(
        verifyJWT,
        uploadMultiSource,
        requireCredits(CREDIT_COSTS.PDF_UPLOAD, "rag_add_source"),
        addSource
    )

router
    .route("/:docId/sources/:sourceId")
    .patch(verifyJWT, toggleSource)
    .delete(verifyJWT, removeSource)

router.route("/:docId/pages/:pageNumber").get(verifyJWT, getPageExcerpt)

router
    .route("/:docId/ask")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.RAG_QUERY, "rag_ask"), askQuestion)

router.route("/:docId/messages").delete(verifyJWT, clearChat)
router.route("/:docId/messages/:messageId/pin").post(verifyJWT, pinMessage)

router
    .route("/:docId/studio")
    .post(verifyJWT, requireCredits(CREDIT_COSTS.RAG_QUERY, "rag_studio"), generateStudio)

router
    .route("/:docId/studio/:artifactId/save")
    .post(verifyJWT, saveStudioArtifact)

export default router
