import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import defaultFolderService from "../services/folderService.js"
import {
    createFolderSchema,
    updateFolderSchema,
    folderIdParamSchema,
} from "../validators/folder.validator.js"

export const createFolderController = ({ folderSvc = defaultFolderService } = {}) => {
    const listFolders = asyncHandler(async (req, res) => {
        const data = await folderSvc.listFolders({ userId: req.user.id })
        return res.status(200).json(new ApiResponse(200, data, "Folders fetched"))
    })

    const createFolder = asyncHandler(async (req, res) => {
        const { data, error } = createFolderSchema.safeParse(req.body ?? {})
        if (error) {
            throw new ApiError(400, error.issues.map((e) => e.message).join(", "))
        }
        const folder = await folderSvc.createFolder({
            userId: req.user.id,
            name: data.name,
            color: data.color,
            parentId: data.parentId,
        })
        return res.status(201).json(new ApiResponse(201, { folder }, "Folder created"))
    })

    const updateFolder = asyncHandler(async (req, res) => {
        const idParsed = folderIdParamSchema.safeParse(req.params)
        if (!idParsed.success) {
            throw new ApiError(400, idParsed.error.issues.map((e) => e.message).join(", "))
        }
        const bodyParsed = updateFolderSchema.safeParse(req.body ?? {})
        if (!bodyParsed.success) {
            throw new ApiError(400, bodyParsed.error.issues.map((e) => e.message).join(", "))
        }
        const folder = await folderSvc.updateFolder({
            userId: req.user.id,
            id: idParsed.data.id,
            patch: bodyParsed.data,
        })
        return res.status(200).json(new ApiResponse(200, { folder }, "Folder updated"))
    })

    const deleteFolder = asyncHandler(async (req, res) => {
        const idParsed = folderIdParamSchema.safeParse(req.params)
        if (!idParsed.success) {
            throw new ApiError(400, idParsed.error.issues.map((e) => e.message).join(", "))
        }
        const result = await folderSvc.deleteFolder({
            userId: req.user.id,
            id: idParsed.data.id,
        })
        return res.status(200).json(new ApiResponse(200, result, "Folder deleted"))
    })

    return { listFolders, createFolder, updateFolder, deleteFolder }
}

const defaultCtrl = createFolderController()
export const { listFolders, createFolder, updateFolder, deleteFolder } = defaultCtrl
