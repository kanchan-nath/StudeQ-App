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

const CONTENT_TRACKED_FIELDS = ["title", "summary", "content", "sections", "keyTakeaway"]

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
    sections: Array.isArray(note.sections) ? note.sections : [],
    keyTakeaway: note.keyTakeaway ?? "",
    savedAt: new Date(),
    reason,
})

const hasTrackedFieldChanged = (existingNote, updates) =>
    CONTENT_TRACKED_FIELDS.some((field) => {
        if (!(field in updates)) return false
        const prevVal = existingNote[field] ?? (field === "sections" ? [] : "")
        const nextVal = updates[field] ?? (field === "sections" ? [] : "")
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
        const created = await noteRepo.create({
            ...payload,
            userId: Number(userId),
            sourceType: "Manual",
            lastAccessedAt: new Date(),
        })
        await invalidateUserCaches(userId)
        return created
    }

    const updateNote = async ({ id, userId, updates, reason = "manual_edit" }) => {
        const existing = await noteRepo.findOneOwned({ id, userId })
        if (!existing) throw new ApiError(404, "Note not found")

        const nextUpdate = { $set: { ...updates, lastAccessedAt: new Date() } }
        if (hasTrackedFieldChanged(existing, updates)) {
            const snapshot = buildVersionSnapshot(existing, reason)
            nextUpdate.$push = {
                versions: {
                    $each: [snapshot],
                    $slice: -MAX_NOTE_VERSIONS,
                },
            }
        }

        const updated = await noteRepo.updateOwned({ id, userId, updates: nextUpdate })
        if (!updated) throw new ApiError(404, "Note not found")
        await invalidateUserCaches(userId)
        return updated
    }

    const togglePin = async ({ id, userId, isPinned }) => {
        const updated = await noteRepo.updateOwned({
            id,
            userId,
            updates: { isPinned: Boolean(isPinned) },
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

    const getOrCreateDailyNote = async ({ userId, date, course }) => {
        const uid = Number(userId)
        const dailyDate = date || getTodayUtcDate()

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
                course: course || "Daily Notes",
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
        const updated = await noteRepo.updateOwned({
            id,
            userId,
            updates: {
                $set: {
                    title: target.title,
                    summary: target.summary,
                    content: target.content,
                    sections: target.sections || [],
                    keyTakeaway: target.keyTakeaway || "",
                    lastAccessedAt: new Date(),
                },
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

        const mindMap = aiRes?.data?.nodes?.length
            ? aiRes.data
            : { center: note.title, nodes: note.mindMap?.nodes || [] }

        const updated = await noteRepo.updateOwned({ id, userId, updates: { mindMap } })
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
        getOrCreateDailyNote,
        getNoteVersions,
        restoreNoteVersion,
        deleteNote,
        generateMindMap,
    }
}

const defaultNoteService = createNoteService()
export default defaultNoteService
