import crypto from "node:crypto"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { noteRepository } from "../repositories/batch1.repository.js"
import { Note, MAX_NOTE_VERSIONS } from "../models/note.model.js"
import { Folder } from "../models/folder.model.js"
import { ApiError } from "../utils/Async.js"

const MINDMAP_PROMPT = `Return ONLY JSON for an interactive academic concept mind map:
{
  "center": "Core Theme",
  "nodes": [
    { "id": "node-1", "label": "Subtopic", "branch": "Mechanism", "detail": "Concise exam-ready summary" }
  ]
}`

const CONTENT_TRACKED_FIELDS = ["title", "summary", "content", "cues", "sections", "keyTakeaway"]

export const formatDailyTitle = (dateStr) => {
    const [y, m, d] = dateStr.split("-").map(Number)
    const formatted = new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)))
    return `Daily Note - ${formatted}`
}

export const getTodayUtcDate = () => new Date().toISOString().slice(0, 10)

export const buildVersionSnapshot = (note, reason = "manual_edit") => ({
    versionId: crypto.randomUUID(),
    title: note.title ?? "",
    summary: note.summary ?? "",
    content: note.content ?? "",
    cues: Array.isArray(note.cues) ? note.cues : [],
    sections: Array.isArray(note.sections) ? note.sections : [],
    keyTakeaway: note.keyTakeaway ?? "",
    savedAt: new Date(),
    reason,
})

const hasTrackedFieldChanged = (existingNote, updates) =>
    CONTENT_TRACKED_FIELDS.some((field) => {
        if (!(field in updates)) return false
        const isArr = field === "sections" || field === "cues"
        const prevVal = existingNote[field] ?? (isArr ? [] : "")
        const nextVal = updates[field] ?? (isArr ? [] : "")
        return JSON.stringify(prevVal) !== JSON.stringify(nextVal)
    })

const sortNotesList = (items, sortBy = "createdAt", sortDir = "desc") => {
    const dir = sortDir === "asc" ? 1 : -1
    return [...items].sort((a, b) => {
        const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0)
        if (pinDiff !== 0) return pinDiff

        if (sortBy === "title" || sortBy === "sourceType") {
            const av = String(a[sortBy] || "").toLowerCase()
            const bv = String(b[sortBy] || "").toLowerCase()
            return av.localeCompare(bv) * dir
        }

        const at = new Date(a[sortBy] || a.createdAt || 0).getTime()
        const bt = new Date(b[sortBy] || b.createdAt || 0).getTime()
        return (at - bt) * dir
    })
}

export const createNoteService = ({
    noteRepo = noteRepository,
    NoteModel = Note,
    FolderModel = Folder,
    cache = defaultRedisAdapter,
    llm = defaultLlmRouter,
} = {}) => {
    const invalidateUserCaches = async (userId) => {
        try {
            await cache.delByPrefix(`notes:${userId}:`)
            await cache.delByPrefix(`dash:${userId}:`)
        } catch {
            // non-fatal
        }
    }

    const listNotes = async ({
        userId,
        course = "All Courses",
        q = "",
        folderId = "all",
        sortBy = "createdAt",
        sortDir = "desc",
    }) => {
        const cleanQuery = String(q || "").trim().toLowerCase()
        const courseKey = course || "All Courses"
        let items = null

        if (!cleanQuery && folderId === "all") {
            items = await cache.getJson(`notes:${userId}:${courseKey}`)
        }

        if (!items) {
            items = await noteRepo.findByUser({ userId, course: courseKey, limit: 100 })
            if (!cleanQuery && folderId === "all") {
                await cache.setJson(`notes:${userId}:${courseKey}`, items, 120)
            }
        }

        let filtered = items
        if (folderId === "unfiled") {
            filtered = filtered.filter((n) => !n.folderId)
        } else if (folderId && folderId !== "all") {
            filtered = filtered.filter((n) => String(n.folderId || "") === String(folderId))
        }

        if (cleanQuery) {
            filtered = filtered.filter((n) =>
                `${n.title || ""} ${n.summary || ""} ${n.course || ""} ${n.sourceType || ""}`
                    .toLowerCase()
                    .includes(cleanQuery)
            )
        }

        return sortNotesList(filtered, sortBy, sortDir)
    }

    const getNote = async ({ id, userId }) => {
        const note = await noteRepo.findOneOwned({ id, userId })
        if (!note) throw new ApiError(404, "Note not found")
        return note
    }

    const createManualNote = async ({ userId, payload }) => {
        const uid = Number(userId)
        if (payload.folderId) {
            const folder = await FolderModel.findOne({ _id: payload.folderId, userId: uid }).lean()
            if (!folder) throw new ApiError(404, "Target folder not found")
        }
        const cleanCourse =
            payload.course && payload.course !== "All Courses" ? payload.course : "General"
        const cleanCues = Array.isArray(payload.cues)
            ? payload.cues.map((c) => String(c || "").trim()).filter(Boolean)
            : []

        const created = await noteRepo.create({
            ...payload,
            course: cleanCourse,
            cues: cleanCues,
            folderId: payload.folderId || null,
            userId: uid,
            sourceType: "Manual",
            lastAccessedAt: new Date(),
        })
        await invalidateUserCaches(uid)
        return created
    }

    const updateNote = async ({ id, userId, updates, reason = "manual_edit" }) => {
        const uid = Number(userId)
        const existing = await noteRepo.findOneOwned({ id, userId: uid })
        if (!existing) throw new ApiError(404, "Note not found")

        const sanitizedUpdates = { ...updates }
        if ("course" in sanitizedUpdates) {
            sanitizedUpdates.course =
                sanitizedUpdates.course && sanitizedUpdates.course !== "All Courses"
                    ? sanitizedUpdates.course
                    : "General"
        }
        if ("cues" in sanitizedUpdates) {
            sanitizedUpdates.cues = Array.isArray(sanitizedUpdates.cues)
                ? sanitizedUpdates.cues.map((c) => String(c || "").trim()).filter(Boolean)
                : []
        }
        if ("folderId" in sanitizedUpdates) {
            if (sanitizedUpdates.folderId) {
                const folder = await FolderModel.findOne({
                    _id: sanitizedUpdates.folderId,
                    userId: uid,
                }).lean()
                if (!folder) throw new ApiError(404, "Target folder not found")
            } else {
                sanitizedUpdates.folderId = null
            }
        }

        const nextUpdate = { $set: { ...sanitizedUpdates, lastAccessedAt: new Date() } }
        if (hasTrackedFieldChanged(existing, sanitizedUpdates)) {
            const snapshot = buildVersionSnapshot(existing, reason)
            nextUpdate.$push = {
                versions: {
                    $each: [snapshot],
                    $slice: -MAX_NOTE_VERSIONS,
                },
            }
        }

        const updated = await noteRepo.updateOwned({ id, userId: uid, updates: nextUpdate })
        if (!updated) throw new ApiError(404, "Note not found")
        await invalidateUserCaches(uid)
        return updated
    }

    const togglePin = async ({ id, userId, isPinned }) => {
        const updated = await noteRepo.updateOwned({
            id,
            userId,
            updates: { $set: { isPinned: Boolean(isPinned) } },
        })
        if (!updated) throw new ApiError(404, "Note not found")
        await invalidateUserCaches(userId)
        return updated
    }

    const moveNote = async ({ id, userId, folderId }) => {
        const uid = Number(userId)
        if (folderId !== null && folderId !== undefined) {
            const folder = await FolderModel.findOne({ _id: folderId, userId: uid }).lean()
            if (!folder) throw new ApiError(404, "Target folder not found")
        }
        const updated = await noteRepo.updateOwned({
            id,
            userId: uid,
            updates: { $set: { folderId: folderId || null } },
        })
        if (!updated) throw new ApiError(404, "Note not found")
        await invalidateUserCaches(uid)
        return updated
    }

    const renameNote = async ({ id, userId, title }) => {
        return updateNote({ id, userId, updates: { title }, reason: "manual_edit" })
    }

    const shareNote = async ({ id, userId }) => {
        const existing = await noteRepo.findOneOwned({ id, userId })
        if (!existing) throw new ApiError(404, "Note not found")

        let shareToken = existing.shareToken
        if (!shareToken) {
            shareToken = crypto.randomBytes(16).toString("base64url")
            await noteRepo.updateOwned({
                id,
                userId,
                updates: { $set: { shareToken } },
            })
            await invalidateUserCaches(userId)
        }

        return {
            noteId: String(existing._id || id),
            shareToken,
            sharePath: `/shared/notes/${shareToken}`,
        }
    }

    const getSharedNote = async ({ token }) => {
        const note = await NoteModel.findOne({ shareToken: token })
            .select(
                "_id title course sourceType shareToken isDailyNote dailyDate retentionScore summary cues sections keyTakeaway mindMap createdAt updatedAt"
            )
            .lean()
        if (!note) throw new ApiError(404, "Shared note not found")

        return {
            _id: String(note._id),
            id: String(note._id),
            title: note.title || "Untitled Note",
            course: note.course || "General",
            sourceType: note.sourceType || "Manual",
            shareToken: note.shareToken,
            isDailyNote: Boolean(note.isDailyNote),
            dailyDate: note.dailyDate || null,
            retentionScore: Number(note.retentionScore ?? 92),
            summary: note.summary || "",
            cues: Array.isArray(note.cues) ? note.cues : [],
            sections: Array.isArray(note.sections) ? note.sections : [],
            keyTakeaway: note.keyTakeaway || "",
            mindMap: note.mindMap || { center: note.title || "Concept Map", nodes: [] },
            createdAt: note.createdAt || null,
            updatedAt: note.updatedAt || null,
        }
    }

    const getOrCreateDailyNote = async ({ userId, date, course }) => {
        const uid = Number(userId)
        const dailyDate = date || getTodayUtcDate()
        const cleanCourse = course && course !== "All Courses" ? course : "Daily Notes"

        const existing = await NoteModel.findOne({ userId: uid, isDailyNote: true, dailyDate }).lean()
        if (existing) {
            return { note: existing, created: false }
        }

        try {
            const created = await noteRepo.create({
                userId: uid,
                isDailyNote: true,
                dailyDate,
                sourceType: "Daily",
                title: formatDailyTitle(dailyDate),
                course: cleanCourse,
                summary: `Daily study log and active recall notes for ${dailyDate}.`,
                content: "",
                cues: ["Top 3 concepts studied today?", "What still needs review tomorrow?"],
                sections: [
                    {
                        heading: "Key Takeaways",
                        body: "Capture lecture highlights, formulas (e.g. $E = mc^2$), and follow-up questions.",
                        highlight: dailyDate,
                    },
                ],
                keyTakeaway: `Daily study checkpoint for ${dailyDate}.`,
                lastAccessedAt: new Date(),
                versions: [],
            })
            await invalidateUserCaches(uid)
            return { note: created, created: true }
        } catch (err) {
            if (err?.code === 11000) {
                const winner = await NoteModel.findOne({ userId: uid, isDailyNote: true, dailyDate }).lean()
                if (winner) return { note: winner, created: false }
            }
            throw err
        }
    }

    const getNoteVersions = async ({ id, userId }) => {
        const note = await noteRepo.findOneOwned({ id, userId })
        if (!note) throw new ApiError(404, "Note not found")
        const versions = [...(note.versions || [])].sort(
            (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
        )
        return versions
    }

    const restoreNoteVersion = async ({ id, userId, versionId }) => {
        const existing = await noteRepo.findOneOwned({ id, userId })
        if (!existing) throw new ApiError(404, "Note not found")

        const target = (existing.versions || []).find((v) => v.versionId === versionId)
        if (!target) throw new ApiError(404, "Version snapshot not found")

        const backupSnapshot = buildVersionSnapshot(existing, "restore_backup")
        const restoredFields = {
            title: target.title,
            summary: target.summary,
            content: target.content,
            sections: target.sections || [],
            keyTakeaway: target.keyTakeaway || "",
            lastAccessedAt: new Date(),
        }
        if (Array.isArray(target.cues)) {
            restoredFields.cues = target.cues
        }

        const updated = await noteRepo.updateOwned({
            id,
            userId,
            updates: {
                $set: restoredFields,
                $push: {
                    versions: {
                        $each: [backupSnapshot],
                        $slice: -MAX_NOTE_VERSIONS,
                    },
                },
            },
        })
        if (!updated) throw new ApiError(404, "Note not found")
        await invalidateUserCaches(userId)
        return updated
    }

    const deleteNote = async ({ id, userId }) => {
        const deleted = await noteRepo.deleteOwned({ id, userId })
        if (!deleted) throw new ApiError(404, "Note not found")
        await invalidateUserCaches(userId)
        return deleted
    }

    const generateMindMap = async ({ id, userId }) => {
        const note = await getNote({ id, userId })
        const contextText = [
            note.title,
            note.summary,
            ...(note.sections || []).map((s) => `${s.heading}: ${s.body}`),
        ].join("\n")

        const aiRes = await llm.complete({
            systemPrompt: MINDMAP_PROMPT,
            untrustedContext: contextText,
            userPrompt: `Build 4 to 6 structured concept nodes centered on "${note.title}".`,
            expectJson: true,
        })

        const rawNodes = Array.isArray(aiRes?.data?.nodes) ? aiRes.data.nodes : []
        const normalizedNodes = rawNodes
            .filter((n) => n && (n.label || n.title || n.name))
            .slice(0, 8)
            .map((n, idx) => ({
                id: String(n.id || `node-${idx + 1}`),
                label: String(n.label || n.title || n.name).trim(),
                branch: String(n.branch || "Concept").trim() || "Concept",
                detail: String(n.detail || n.description || "").trim(),
            }))

        const fallbackNodes = Array.isArray(note.mindMap?.nodes) ? note.mindMap.nodes : []
        const finalNodes = normalizedNodes.length ? normalizedNodes : fallbackNodes
        if (!finalNodes.length) {
            const err = new ApiError(502, "Mind map generation returned no concept nodes. Please try again.")
            err.code = "MINDMAP_EMPTY_RESULT"
            throw err
        }

        const mindMap = {
            center: String(aiRes?.data?.center || note.mindMap?.center || note.title || "Concept Map").trim(),
            nodes: finalNodes,
        }

        const updated = await noteRepo.updateOwned({ id, userId, updates: { $set: { mindMap } } })
        if (!updated) throw new ApiError(404, "Note not found")
        await invalidateUserCaches(userId)
        return updated
    }

    return {
        listNotes,
        getNote,
        createManualNote,
        updateNote,
        togglePin,
        moveNote,
        renameNote,
        shareNote,
        getSharedNote,
        getOrCreateDailyNote,
        getNoteVersions,
        restoreNoteVersion,
        deleteNote,
        generateMindMap,
    }
}

const defaultNoteService = createNoteService()
export default defaultNoteService
