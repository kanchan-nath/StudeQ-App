import test from "node:test"
import assert from "node:assert/strict"
import mongoose from "mongoose"
import { createFolderService } from "../services/folderService.js"
import { createNoteService, formatDailyTitle } from "../services/noteService.js"
import { createFolderSchema, updateFolderSchema } from "../validators/folder.validator.js"
import {
    listNotesQuerySchema,
    moveNoteSchema,
    renameNoteSchema,
    dailyNoteBodySchema,
} from "../validators/batch2.validator.js"

const noopCache = {
    getJson: async () => null,
    setJson: async () => {},
    delByPrefix: async () => {},
}

const makeInMemoryModels = () => {
    const folders = []
    const notes = []

    const FolderModel = {
        find: (q) => ({
            sort: () => ({
                lean: async () => folders.filter((f) => f.userId === q.userId),
            }),
        }),
        findOne: (q) => ({
            lean: async () =>
                folders.find(
                    (f) => String(f._id) === String(q._id) && f.userId === q.userId
                ) || null,
        }),
        create: async (doc) => {
            const dup = folders.find(
                (f) =>
                    f.userId === doc.userId &&
                    f.name === doc.name &&
                    String(f.parentId || "") === String(doc.parentId || "")
            )
            if (dup) {
                const err = new Error("Duplicate")
                err.code = 11000
                throw err
            }
            const created = {
                _id: new mongoose.Types.ObjectId(),
                ...doc,
                createdAt: new Date(),
                updatedAt: new Date(),
            }
            folders.push(created)
            return created
        },
        findOneAndUpdate: (q, update) => ({
            lean: async () => {
                const idx = folders.findIndex(
                    (f) => String(f._id) === String(q._id) && f.userId === q.userId
                )
                if (idx === -1) return null
                folders[idx] = { ...folders[idx], ...(update.$set || update), updatedAt: new Date() }
                return folders[idx]
            },
        }),
        findOneAndDelete: (q) => ({
            lean: async () => {
                const idx = folders.findIndex(
                    (f) => String(f._id) === String(q._id) && f.userId === q.userId
                )
                if (idx === -1) return null
                const [removed] = folders.splice(idx, 1)
                return removed
            },
        }),
        updateMany: async (q, update) => {
            let modifiedCount = 0
            for (const f of folders) {
                if (f.userId === q.userId && String(f.parentId || "") === String(q.parentId || "")) {
                    Object.assign(f, update.$set || update)
                    modifiedCount += 1
                }
            }
            return { modifiedCount }
        },
    }

    const NoteModel = {
        aggregate: async () => {
            const counts = new Map()
            for (const n of notes) {
                const key = n.folderId ? String(n.folderId) : null
                counts.set(key, (counts.get(key) || 0) + 1)
            }
            return [...counts.entries()].map(([_id, count]) => ({ _id, count }))
        },
        findOne: (q) => ({
            lean: async () =>
                notes.find(
                    (n) =>
                        n.userId === q.userId &&
                        n.isDailyNote === q.isDailyNote &&
                        n.dailyDate === q.dailyDate
                ) || null,
        }),
        updateMany: async (q, update) => {
            let modifiedCount = 0
            for (const n of notes) {
                if (n.userId === q.userId && String(n.folderId || "") === String(q.folderId || "")) {
                    Object.assign(n, update.$set || update)
                    modifiedCount += 1
                }
            }
            return { modifiedCount }
        },
    }

    const noteRepo = {
        create: async (payload) => {
            const doc = {
                _id: new mongoose.Types.ObjectId(),
                isPinned: false,
                folderId: null,
                shareToken: null,
                versions: [],
                createdAt: new Date(),
                lastAccessedAt: new Date(),
                ...payload,
            }
            notes.push(doc)
            return doc
        },
        findByUser: async ({ userId, course }) =>
            notes.filter(
                (n) => n.userId === Number(userId) && (course === "All Courses" || n.course === course)
            ),
        findOneOwned: async ({ id, userId }) =>
            notes.find((n) => String(n._id) === String(id) && n.userId === Number(userId)) || null,
        updateOwned: async ({ id, userId, updates }) => {
            const idx = notes.findIndex(
                (n) => String(n._id) === String(id) && n.userId === Number(userId)
            )
            if (idx === -1) return null
            const cur = { ...notes[idx] }
            if (updates.$set) {
                Object.assign(cur, updates.$set)
            } else if (!updates.$push) {
                Object.assign(cur, updates)
            }
            if (updates.$push?.versions?.$each) {
                const nextVersions = [...(cur.versions || []), ...updates.$push.versions.$each]
                const slice = updates.$push.versions.$slice
                cur.versions = slice < 0 ? nextVersions.slice(slice) : nextVersions
            }
            notes[idx] = cur
            return cur
        },
        deleteOwned: async ({ id, userId }) => {
            const idx = notes.findIndex(
                (n) => String(n._id) === String(id) && n.userId === Number(userId)
            )
            if (idx === -1) return null
            const [removed] = notes.splice(idx, 1)
            return removed
        },
    }

    return { folders, notes, FolderModel, NoteModel, noteRepo }
}

test("Wave 1A Validators: folder and note library query schemas enforce strict rules", () => {
    assert.equal(createFolderSchema.safeParse({ name: "Organic Chem" }).success, true)
    assert.equal(createFolderSchema.safeParse({ name: "   " }).success, false)
    assert.equal(createFolderSchema.safeParse({ name: "Bio", color: "purple" }).success, false)
    assert.equal(updateFolderSchema.safeParse({}).success, false)
    assert.equal(listNotesQuerySchema.safeParse({ folderId: "unfiled", sortBy: "title", sortDir: "asc" }).success, true)
    assert.equal(listNotesQuerySchema.safeParse({ folderId: "bad-id" }).success, false)
    assert.equal(moveNoteSchema.safeParse({ folderId: null }).success, true)
    assert.equal(renameNoteSchema.safeParse({ title: "Updated Title" }).success, true)
    assert.equal(dailyNoteBodySchema.safeParse({ date: "2026-12-23" }).success, true)
    assert.equal(dailyNoteBodySchema.safeParse({ date: "2026-02-31" }).success, false)
})

test("Wave 1A Folder Service: CRUD, duplicate rejection, cycle guard, and orphan note cleanup", async () => {
    const { FolderModel, NoteModel, noteRepo } = makeInMemoryModels()
    const folderSvc = createFolderService({ FolderModel, NoteModel, cache: noopCache })

    const f1 = await folderSvc.createFolder({ userId: 1, name: "Chemistry", color: "#7c3aed" })
    const f2 = await folderSvc.createFolder({ userId: 1, name: "Lab Notes", parentId: f1._id })

    await assert.rejects(
        () => folderSvc.createFolder({ userId: 1, name: "Chemistry" }),
        (err) => err.statusCode === 409
    )

    // Self-parent and indirect cycle guard
    await assert.rejects(
        () => folderSvc.updateFolder({ userId: 1, id: f1._id, patch: { parentId: f1._id } }),
        (err) => err.statusCode === 400
    )
    await assert.rejects(
        () => folderSvc.updateFolder({ userId: 1, id: f1._id, patch: { parentId: f2._id } }),
        (err) => err.statusCode === 400
    )

    // Attach a note to f1, then delete f1 and verify orphan note moves to unfiled
    const note = await noteRepo.create({ userId: 1, title: "SN2 Mechanisms", folderId: f1._id })
    const delRes = await folderSvc.deleteFolder({ userId: 1, id: f1._id })
    assert.equal(delRes.movedNotesCount, 1)
    const reloaded = await noteRepo.findOneOwned({ id: note._id, userId: 1 })
    assert.equal(reloaded.folderId, null)
})

test("Wave 1A + 1B Note Service: sorting, folder filter, move, rename, idempotent share, daily note, and version history restore", async () => {
    const { FolderModel, NoteModel, noteRepo } = makeInMemoryModels()
    const folderSvc = createFolderService({ FolderModel, NoteModel, cache: noopCache })
    const noteSvc = createNoteService({ noteRepo, NoteModel, FolderModel, cache: noopCache })

    const folder = await folderSvc.createFolder({ userId: 7, name: "Physics" })
    const nA = await noteSvc.createManualNote({ userId: 7, payload: { title: "Zeta Waves", course: "Physics" } })
    const nB = await noteSvc.createManualNote({ userId: 7, payload: { title: "Alpha Mechanics", course: "Physics" } })

    await noteSvc.moveNote({ id: nA._id, userId: 7, folderId: folder._id })
    const inFolder = await noteSvc.listNotes({ userId: 7, folderId: String(folder._id) })
    assert.equal(inFolder.length, 1)
    assert.equal(inFolder[0].title, "Zeta Waves")

    const sortedAsc = await noteSvc.listNotes({ userId: 7, sortBy: "title", sortDir: "asc" })
    assert.deepEqual(sortedAsc.map((n) => n.title), ["Alpha Mechanics", "Zeta Waves"])

    // Idempotent share link
    const share1 = await noteSvc.shareNote({ id: nB._id, userId: 7 })
    const share2 = await noteSvc.shareNote({ id: nB._id, userId: 7 })
    assert.equal(share1.shareToken, share2.shareToken)
    assert.ok(share1.sharePath.startsWith("/shared/notes/"))

    // Version history + restore with backup snapshot
    await noteSvc.renameNote({ id: nB._id, userId: 7, title: "Alpha Mechanics v2" })
    const versions = await noteSvc.getNoteVersions({ id: nB._id, userId: 7 })
    assert.equal(versions.length, 1)
    assert.equal(versions[0].title, "Alpha Mechanics")

    const restored = await noteSvc.restoreNoteVersion({
        id: nB._id,
        userId: 7,
        versionId: versions[0].versionId,
    })
    assert.equal(restored.title, "Alpha Mechanics")
    assert.equal(restored.versions.some((v) => v.reason === "restore_backup" && v.title === "Alpha Mechanics v2"), true)

    // Idempotent Today's Daily Note
    const daily1 = await noteSvc.getOrCreateDailyNote({ userId: 7, date: "2026-12-23", course: "Physics" })
    const daily2 = await noteSvc.getOrCreateDailyNote({ userId: 7, date: "2026-12-23", course: "Physics" })
    assert.equal(daily1.created, true)
    assert.equal(daily2.created, false)
    assert.equal(String(daily1.note._id), String(daily2.note._id))
    assert.equal(daily1.note.title, formatDailyTitle("2026-12-23"))
})
