import mongoose from "mongoose"
import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultRagService from "../services/ragService.js"
import defaultCreditService from "../services/creditService.js"
import { ragUploadBodySchema, ragAskSchema } from "../validators/batch2.validator.js"

const assertObjectId = (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, "Invalid document ID")
    }
}

export const createRagController = ({
    ragSvc = defaultRagService,
    creditSvc = defaultCreditService,
} = {}) => {
    const listDocuments = asyncHandler(async (req, res) => {
        const course = String(req.query?.course || "All Courses")
        const docs = await ragSvc.listDocuments({ userId: req.user.id, course })
        return res.status(200).json(new ApiResponse(200, docs, "RAG notebooks fetched"))
    })

    const getDocumentDetail = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const doc = await ragSvc.getDocumentDetail({ docId: req.params.docId, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, doc, "RAG document fetched"))
    })

    const getPageExcerpt = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const page = await ragSvc.getPageExcerpt({
            docId: req.params.docId,
            userId: req.user.id,
            pageNumber: Number(req.params.pageNumber),
        })
        return res.status(200).json(new ApiResponse(200, page, "Page excerpt fetched"))
    })

    const uploadDocument = asyncHandler(async (req, res) => {
        const { data, error } = ragUploadBodySchema.safeParse(req.body || {})
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_validation_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        const file = req.file || req.files?.file?.[0] || null
        try {
            const doc = await ragSvc.uploadAndIndexDocument({
                userId: req.user.id,
                title: data.title,
                course: data.course,
                file,
                rawText: data.rawText,
            })
            return res.status(201).json(new ApiResponse(201, doc, "Document indexed for cited RAG"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_upload_refund" })
            }
            throw err
        }
    })

    const askQuestion = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        const { data, error } = ragAskSchema.safeParse(req.body)
        if (error) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_ask_validation_refund" })
            }
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }

        try {
            const result = await ragSvc.askQuestion({
                docId: req.params.docId,
                userId: req.user.id,
                query: data.query,
                mode: data.mode,
            })
            return res.status(200).json(new ApiResponse(200, result, "Cited answer generated"))
        } catch (err) {
            if (req.creditReceipt) {
                await creditSvc.refund({ userId: req.user.id, receipt: req.creditReceipt, reason: "rag_ask_refund" })
            }
            throw err
        }
    })

    const deleteDocument = asyncHandler(async (req, res) => {
        assertObjectId(req.params.docId)
        await ragSvc.deleteDocument({ docId: req.params.docId, userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, {}, "RAG document deleted"))
    })

    return { listDocuments, getDocumentDetail, getPageExcerpt, uploadDocument, askQuestion, deleteDocument }
}

const defaultCtrl = createRagController()
export const {
    listDocuments,
    getDocumentDetail,
    getPageExcerpt,
    uploadDocument,
    askQuestion,
    deleteDocument,
} = defaultCtrl
