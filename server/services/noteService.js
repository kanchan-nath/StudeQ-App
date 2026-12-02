import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { noteRepository } from "../repositories/batch1.repository.js"
import { ApiError } from "../utils/Async.js"

const MINDMAP_PROMPT = `Return ONLY JSON for an interactive academic concept mind map:
{
  "center": "Core Theme",
  "nodes": [
    { "id": "node-1", "label": "Subtopic", "branch": "Mechanism", "detail": "Concise exam-ready summary" }
  ]
}`

export const createNoteService = ({
    noteRepo = noteRepository,
    cache = defaultRedisAdapter,
    llm = defaultLlmRouter,
} = {}) => {
    const invalidateUserCaches = async (userId) => {
        await cache.delByPrefix(`notes:${userId}:`)
        await cache.delByPrefix(`dash:${userId}:`)
    }

    const listNotes = async ({ userId, course = "All Courses", q = "" }) => {
        const cleanQuery = String(q || "").trim().toLowerCase()
        const courseKey = course || "All Courses"
        let items = null

        if (!cleanQuery) {
            items = await cache.getJson(`notes:${userId}:${courseKey}`)
        }

        if (!items) {
            items = await noteRepo.findByUser({ userId, course: courseKey, limit: 50 })
            if (!cleanQuery) {
                await cache.setJson(`notes:${userId}:${courseKey}`, items, 120)
            }
        }

        if (!cleanQuery) return items
        return items.filter((n) =>
            `${n.title} ${n.summary} ${n.course}`.toLowerCase().includes(cleanQuery)
        )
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
        })
        await invalidateUserCaches(userId)
        return created
    }

    const updateNote = async ({ id, userId, updates }) => {
        const updated = await noteRepo.updateOwned({ id, userId, updates })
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
        deleteNote,
        generateMindMap,
    }
}

const defaultNoteService = createNoteService()
export default defaultNoteService
