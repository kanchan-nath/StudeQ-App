import { Folder } from "../models/folder.model.js"
import { Note } from "../models/note.model.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { ApiError } from "../utils/Async.js"

export const createFolderService = ({
    FolderModel = Folder,
    NoteModel = Note,
    cache = defaultRedisAdapter,
} = {}) => {
    const invalidateCaches = async (userId) => {
        try {
            await cache.delByPrefix(`notes:${userId}:`)
            await cache.delByPrefix(`dash:${userId}:`)
        } catch {
            // non-fatal
        }
    }

    const listFolders = async ({ userId }) => {
        const uid = Number(userId)
        const folders = await FolderModel.find({ userId: uid }).sort({ name: 1, createdAt: 1 }).lean()
        const countRows = await NoteModel.aggregate([
            { $match: { userId: uid } },
            { $group: { _id: "$folderId", count: { $sum: 1 } } },
        ])

        let all = 0
        let unfiled = 0
        const byFolderId = new Map()
        for (const row of countRows) {
            const c = Number(row.count || 0)
            all += c
            if (row._id === null || row._id === undefined) {
                unfiled += c
            } else {
                byFolderId.set(String(row._id), c)
            }
        }

        const enriched = folders.map((f) => ({
            ...f,
            noteCount: byFolderId.get(String(f._id)) || 0,
        }))

        return { folders: enriched, counts: { all, unfiled } }
    }

    const createFolder = async ({ userId, name, color = "#7c3aed", parentId = null }) => {
        const uid = Number(userId)
        const cleanParentId = parentId || null
        if (cleanParentId) {
            const parent = await FolderModel.findOne({ _id: cleanParentId, userId: uid }).lean()
            if (!parent) throw new ApiError(404, "Parent folder not found")
        }
        const existingDup = await FolderModel.findOne({
            userId: uid,
            name,
            parentId: cleanParentId,
        }).lean()
        if (existingDup) {
            throw new ApiError(409, "A folder with this name already exists here")
        }
        try {
            const created = await FolderModel.create({ userId: uid, name, color, parentId: cleanParentId })
            await invalidateCaches(uid)
            return created
        } catch (err) {
            if (err?.code === 11000) {
                throw new ApiError(409, "A folder with this name already exists here")
            }
            throw err
        }
    }

    const updateFolder = async ({ userId, id, patch }) => {
        const uid = Number(userId)
        const existing = await FolderModel.findOne({ _id: id, userId: uid }).lean()
        if (!existing) throw new ApiError(404, "Folder not found")

        if (patch.parentId !== undefined && patch.parentId !== null) {
            if (String(patch.parentId) === String(id)) {
                throw new ApiError(400, "Folder cannot be its own parent")
            }
            let cursorId = String(patch.parentId)
            const visited = new Set([String(id)])
            while (cursorId) {
                if (visited.has(cursorId)) {
                    throw new ApiError(400, "Circular folder hierarchy is not allowed")
                }
                visited.add(cursorId)
                const ancestor = await FolderModel.findOne({ _id: cursorId, userId: uid }).lean()
                if (!ancestor) {
                    if (cursorId === String(patch.parentId)) {
                        throw new ApiError(404, "Parent folder not found")
                    }
                    break
                }
                cursorId = ancestor.parentId ? String(ancestor.parentId) : null
            }
        }

        const targetName = patch.name !== undefined ? patch.name : existing.name
        const targetParentId = patch.parentId !== undefined ? patch.parentId || null : existing.parentId || null
        const dup = await FolderModel.findOne({
            userId: uid,
            name: targetName,
            parentId: targetParentId,
            _id: { $ne: id },
        }).lean()
        if (dup) {
            throw new ApiError(409, "A folder with this name already exists here")
        }

        try {
            const updated = await FolderModel.findOneAndUpdate(
                { _id: id, userId: uid },
                { $set: patch },
                { returnDocument: "after", runValidators: true }
            ).lean()
            await invalidateCaches(uid)
            return updated
        } catch (err) {
            if (err?.code === 11000) {
                throw new ApiError(409, "A folder with this name already exists here")
            }
            throw err
        }
    }

    const deleteFolder = async ({ userId, id }) => {
        const uid = Number(userId)
        const deleted = await FolderModel.findOneAndDelete({ _id: id, userId: uid }).lean()
        if (!deleted) throw new ApiError(404, "Folder not found")

        const noteRes = await NoteModel.updateMany(
            { userId: uid, folderId: id },
            { $set: { folderId: null } }
        )
        await FolderModel.updateMany(
            { userId: uid, parentId: id },
            { $set: { parentId: null } }
        )
        await invalidateCaches(uid)

        return {
            deletedId: String(id),
            movedNotesCount: Number(noteRes?.modifiedCount || 0),
        }
    }

    return {
        listFolders,
        createFolder,
        updateFolder,
        deleteFolder,
    }
}

const defaultFolderService = createFolderService()
export default defaultFolderService
