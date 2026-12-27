import mongoose from "mongoose"
import { Note } from "../models/note.model.js"
import { Folder } from "../models/folder.model.js"
import prisma from "../lib/prisma.js"
import { getEnvConfig } from "../configs/env.js"

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const createMcpToolsService = ({
    NoteModel = Note,
    FolderModel = Folder,
    prismaClient = prisma,
    appUrl = () => getEnvConfig().publicAppUrl || "https://app-studeq.onrender.com",
} = {}) => {
    const listFoldersAndCourses = async ({ userId }) => {
        const [folders, courses] = await Promise.all([
            FolderModel.find({ userId }).sort({ name: 1 }).lean(),
            prismaClient.course.findMany({
                where: { userId },
                orderBy: { title: "asc" },
                select: { id: true, title: true, code: true, color: true },
            }),
        ])

        return {
            folders: folders.map((f) => ({
                id: String(f._id),
                name: f.name,
                color: f.color || "#7c3aed",
                parentId: f.parentId ? String(f.parentId) : null,
            })),
            courses: courses.map((c) => ({
                id: String(c.id),
                title: c.title,
                code: c.code || "",
                color: c.color || "#7c3aed",
            })),
        }
    }

    const createFolder = async ({ userId, name, color = "#7c3aed", parentId = null }) => {
        const cleanName = name.trim()
        let resolvedParentId = null
        if (parentId) {
            if (!mongoose.Types.ObjectId.isValid(parentId)) {
                throw new Error("Invalid parentId")
            }
            const parent = await FolderModel.findOne({ _id: parentId, userId }).lean()
            if (!parent) {
                throw new Error("Parent folder not found")
            }
            resolvedParentId = parent._id
        }

        const existing = await FolderModel.findOne({
            userId,
            name: cleanName,
            parentId: resolvedParentId,
        }).lean()

        if (existing) {
            return {
                created: false,
                folder: {
                    id: String(existing._id),
                    name: existing.name,
                    color: existing.color || "#7c3aed",
                    parentId: existing.parentId ? String(existing.parentId) : null,
                },
            }
        }

        const created = await FolderModel.create({
            userId,
            name: cleanName,
            color,
            parentId: resolvedParentId,
        })

        return {
            created: true,
            folder: {
                id: String(created._id),
                name: created.name,
                color: created.color || "#7c3aed",
                parentId: created.parentId ? String(created.parentId) : null,
            },
        }
    }

    const saveNote = async ({
        userId,
        title,
        content,
        summary = "",
        course = "General",
        folderId = null,
        folderName = "",
        keyTakeaway = "",
        cues = [],
        sections = [],
        sourceClient = "AI Assistant",
        sourceUrl = "",
    }) => {
        let resolvedFolderId = null
        let resolvedFolderName = null

        if (folderId) {
            if (!mongoose.Types.ObjectId.isValid(folderId)) {
                throw new Error("Invalid folderId")
            }
            const folder = await FolderModel.findOne({ _id: folderId, userId }).lean()
            if (!folder) {
                throw new Error("Folder not found")
            }
            resolvedFolderId = folder._id
            resolvedFolderName = folder.name
        } else if (folderName && folderName.trim()) {
            const { folder } = await createFolder({ userId, name: folderName.trim() })
            resolvedFolderId = folder.id
            resolvedFolderName = folder.name
        }

        const cleanSummary = summary.trim() || content.trim().slice(0, 240)
        const cleanSections = Array.isArray(sections)
            ? sections
                  .filter((s) => s?.heading && s?.body)
                  .map((s) => ({
                      heading: String(s.heading).trim(),
                      body: String(s.body),
                      highlight: String(s.highlight || ""),
                  }))
            : []

        const created = await NoteModel.create({
            userId,
            course: (course || "General").trim(),
            folderId: resolvedFolderId,
            sourceType: "MCP",
            mcpMeta: {
                clientName: String(sourceClient || "AI Assistant").trim().slice(0, 80),
                sourceUrl: String(sourceUrl || "").trim().slice(0, 500),
                savedAt: new Date(),
            },
            title: title.trim(),
            summary: cleanSummary,
            content: content.trim(),
            cues: Array.isArray(cues) ? cues.map((c) => String(c).trim()).filter(Boolean).slice(0, 20) : [],
            sections: cleanSections,
            keyTakeaway: String(keyTakeaway || "").trim(),
        })

        const id = String(created._id)
        const base = appUrl().replace(/\/+$/, "")

        return {
            note: {
                id,
                title: created.title,
                course: created.course,
                folderId: resolvedFolderId ? String(resolvedFolderId) : null,
                folderName: resolvedFolderName,
                sourceType: "MCP",
                sourceClient: created.mcpMeta?.clientName || "AI Assistant",
                url: `${base}/notes/${id}`,
                createdAt: created.createdAt ? created.createdAt.toISOString() : new Date().toISOString(),
            },
            creditsCharged: 0,
        }
    }

    const listRecentNotes = async ({ userId, limit = 10, course = "", folderId = "", query = "" }) => {
        const filter = { userId }
        if (course && course.trim()) {
            filter.course = new RegExp(`^${escapeRegex(course.trim())}$`, "i")
        }
        if (folderId && folderId.trim()) {
            if (!mongoose.Types.ObjectId.isValid(folderId.trim())) {
                throw new Error("Invalid folderId")
            }
            filter.folderId = folderId.trim()
        }
        if (query && query.trim()) {
            const rx = new RegExp(escapeRegex(query.trim()), "i")
            filter.$or = [{ title: rx }, { summary: rx }, { content: rx }]
        }

        const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 20)
        const rows = await NoteModel.find(filter)
            .sort({ updatedAt: -1, createdAt: -1 })
            .limit(safeLimit)
            .lean()

        const base = appUrl().replace(/\/+$/, "")
        return {
            total: rows.length,
            notes: rows.map((n) => ({
                id: String(n._id),
                title: n.title,
                course: n.course || "General",
                folderId: n.folderId ? String(n.folderId) : null,
                sourceType: n.sourceType || "Topic",
                summary: (n.summary || "").slice(0, 240),
                url: `${base}/notes/${String(n._id)}`,
                updatedAt: n.updatedAt ? new Date(n.updatedAt).toISOString() : new Date().toISOString(),
            })),
        }
    }

    return {
        listFoldersAndCourses,
        createFolder,
        saveNote,
        listRecentNotes,
    }
}

const defaultMcpToolsService = createMcpToolsService()
export default defaultMcpToolsService
