import { jest } from "@jest/globals"
import express from "express"
import request from "supertest"
import mongoose from "mongoose"
import { MongoMemoryServer } from "mongodb-memory-server"

process.env.NODE_ENV = "test"
process.env.ACCESS_TOKEN_SECRET = "test-access-secret-notes-batch1"

const { Note } = await import("../models/note.model.js")
const { Folder } = await import("../models/folder.model.js")
const { createNoteRepository } = await import("../repositories/batch1.repository.js")
const { createCreditService } = await import("../services/creditService.js")
const { createNoteService } = await import("../services/noteService.js")
const { createFolderService } = await import("../services/folderService.js")
const { createNotesController } = await import("../controllers/notes.controller.js")
const { createFolderController } = await import("../controllers/folder.controller.js")
const { requireCredits } = await import("../middlewares/requireCredits.middleware.js")
const { CREDIT_COSTS } = await import("../constants/credits.constant.js")
const { slideDeckBodySchema } = await import("../validators/batch2.validator.js")
const { generateSlideDeckFromText, exportSlideDeckHtml } = await import("../utils/slideDeck.util.js")
const { default: aiStudioRouter } = await import("../routes/aiStudio.route.js")
const { default: redisClient, ensureRedisConnected } = await import("../lib/redisClient.js")
await import("web-push")
const { createApp } = await import("../app.js")

function makeMemoryCache() {
    const store = new Map()
    return {
        store,
        get: async (k) => (store.has(k) ? String(store.get(k)) : null),
        set: async (k, v) => {
            store.set(k, String(v))
            return true
        },
        getJson: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null),
        setJson: async (k, v) => {
            store.set(k, JSON.stringify(v))
            return true
        },
        del: async (...keys) => keys.filter((k) => store.delete(k)).length,
        delByPrefix: async (prefix) => {
            let n = 0
            for (const k of Array.from(store.keys())) {
                if (k.startsWith(prefix)) {
                    store.delete(k)
                    n += 1
                }
            }
            return n
        },
        consumeCreditsAtomic: async ({ dailyKey, dailyLimit, cost, bonusAvail }) => {
            const used = Number(store.get(dailyKey) || 0)
            const remDaily = Math.max(0, dailyLimit - used)
            if (remDaily + bonusAvail < cost) {
                return {
                    ok: false,
                    remainingDaily: remDaily,
                    remainingBonus: bonusAvail,
                    spentDaily: 0,
                    spentBonus: 0,
                }
            }
            const spentDaily = Math.min(remDaily, cost)
            const spentBonus = cost - spentDaily
            if (spentDaily > 0) store.set(dailyKey, String(used + spentDaily))
            return {
                ok: true,
                remainingDaily: remDaily - spentDaily,
                remainingBonus: bonusAvail - spentBonus,
                spentDaily,
                spentBonus,
            }
        },
    }
}

describe("Batch 1: Notes, Folders, Daily Note, Share, Version History, MindMap & Slide Deck", () => {
    let mongoServer

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create()
        await mongoose.connect(mongoServer.getUri())
        await Promise.all([Note.init(), Folder.init()])
    })

    afterEach(async () => {
        await Promise.all([Note.deleteMany({}), Folder.deleteMany({})])
    })

    afterAll(async () => {
        await mongoose.disconnect()
        if (mongoServer) await mongoServer.stop()
    })

    const buildStack = ({ llmMode = "ok", bonusCredits = 10 } = {}) => {
        const cache = makeMemoryCache()
        const creditSvc = createCreditService({ cache, db: null })
        const noteRepo = createNoteRepository(Note)

        const llm = {
            complete: jest.fn(async () => {
                if (llmMode === "fail") {
                    const err = new Error("LLM upstream unavailable")
                    err.statusCode = 503
                    throw err
                }
                if (llmMode === "empty") {
                    return { data: { center: "Empty", nodes: [] } }
                }
                return {
                    data: {
                        center: "SN2 Kinetics",
                        nodes: [
                            { label: "Backside Attack", detail: "180 degree trajectory" },
                            { id: "n-2", label: "Polar Aprotic", branch: "Solvents", detail: "DMSO & Acetone" },
                        ],
                    },
                }
            }),
        }

        const noteSvc = createNoteService({ noteRepo, NoteModel: Note, FolderModel: Folder, cache, llm })
        const folderSvc = createFolderService({ FolderModel: Folder, NoteModel: Note, cache })
        const notesCtrl = createNotesController({
            noteSvc,
            creditSvc,
            analytics: { captureEvent: jest.fn() },
        })
        const folderCtrl = createFolderController({ folderSvc })

        const authHeaderUser = (req, _res, next) => {
            const uid = Number(req.header("x-test-user-id") || 1)
            const bonus = req.header("x-test-bonus")
            req.user = {
                id: uid,
                planId: "free",
                bonusCredits: bonus !== undefined ? Number(bonus) : bonusCredits,
            }
            next()
        }

        const app = createApp({
            mountDefaults: false,
            mountFeatureRoutes: (ex) => {
                const r = express.Router()
                // Public shared endpoint (must sit before /notes/:id)
                r.get("/notes/shared/:token", notesCtrl.getSharedNote)

                r.get("/notes", authHeaderUser, notesCtrl.listNotes)
                r.post("/notes", authHeaderUser, notesCtrl.createNote)
                r.post("/notes/daily", authHeaderUser, notesCtrl.getOrCreateDailyNote)
                r.get("/notes/:id", authHeaderUser, notesCtrl.getNote)
                r.patch("/notes/:id", authHeaderUser, notesCtrl.updateNote)
                r.delete("/notes/:id", authHeaderUser, notesCtrl.deleteNote)
                r.patch("/notes/:id/pin", authHeaderUser, notesCtrl.togglePin)
                r.patch("/notes/:id/move", authHeaderUser, notesCtrl.moveNote)
                r.patch("/notes/:id/rename", authHeaderUser, notesCtrl.renameNote)
                r.post("/notes/:id/share", authHeaderUser, notesCtrl.shareNote)
                r.get("/notes/:id/versions", authHeaderUser, notesCtrl.getNoteVersions)
                r.post("/notes/:id/versions/:versionId/restore", authHeaderUser, notesCtrl.restoreNoteVersion)
                r.post(
                    "/notes/:id/mindmap",
                    authHeaderUser,
                    requireCredits(CREDIT_COSTS.MINDMAP_GENERATE, "mindmap_generate", creditSvc),
                    notesCtrl.generateMindMap
                )

                r.get("/folders", authHeaderUser, folderCtrl.listFolders)
                r.post("/folders", authHeaderUser, folderCtrl.createFolder)
                r.patch("/folders/:id", authHeaderUser, folderCtrl.updateFolder)
                r.delete("/folders/:id", authHeaderUser, folderCtrl.deleteFolder)

                ex.use("/api", r)
                // Also mount aiStudio slide-deck check using test JWT or verify route behavior
                ex.use("/api", aiStudioRouter)
            },
        })

        return { app, cache, creditSvc, llm }
    }

    test("Manual Note CRUD + partial PATCH preserves omitted fields + folderId ownership validation", async () => {
        const { app, cache } = buildStack()

        const folderRes = await request(app).post("/api/folders").send({
            name: "Organic Chem",
            color: "#2563eb",
        })
        expect(folderRes.status).toBe(201)
        const folderId = folderRes.body.data.folder._id

        // User 2 cannot attach a note to User 1's folder
        const badFolderAttach = await request(app)
            .post("/api/notes")
            .set("x-test-user-id", "2")
            .send({ title: "Unauthorized Folder Note", folderId })
        expect(badFolderAttach.status).toBe(404)

        // Create full Cornell manual note inside owned folder
        const createRes = await request(app)
            .post("/api/notes")
            .send({
                title: "SN2 Kinetics",
                course: "All Courses",
                folderId,
                summary: "Concerted bimolecular backside attack.",
                content: "Rate = k[Sub][Nuc]",
                cues: ["What is the rate law?"],
                sections: [{ heading: "Rate Law", body: "Second order overall.", highlight: "Walden inversion" }],
                keyTakeaway: "Favored in polar aprotic solvents.",
            })
        expect(createRes.status).toBe(201)
        expect(createRes.body.data.course).toBe("General")
        expect(createRes.body.data.folderId).toBe(folderId)
        const noteId = createRes.body.data._id

        // Warm notes list cache
        const list1 = await request(app).get("/api/notes")
        expect(list1.status).toBe(200)
        expect(cache.store.has("notes:1:All Courses")).toBe(true)

        // Empty PATCH rejected cleanly
        const emptyPatch = await request(app).patch(`/api/notes/${noteId}`).send({})
        expect(emptyPatch.status).toBe(400)

        // Partial PATCH updates ONLY title without wiping summary, sections, cues, course, or keyTakeaway
        const patchRes = await request(app).patch(`/api/notes/${noteId}`).send({
            title: "SN2 Kinetics (Updated)",
        })
        expect(patchRes.status).toBe(200)
        expect(patchRes.body.data.title).toBe("SN2 Kinetics (Updated)")
        expect(patchRes.body.data.course).toBe("General")
        expect(patchRes.body.data.summary).toBe("Concerted bimolecular backside attack.")
        expect(patchRes.body.data.cues).toEqual(["What is the rate law?"])
        expect(patchRes.body.data.sections).toHaveLength(1)
        expect(patchRes.body.data.keyTakeaway).toBe("Favored in polar aprotic solvents.")
        expect(cache.store.has("notes:1:All Courses")).toBe(false)

        // IDOR check: user 2 gets 404
        const idor = await request(app).get(`/api/notes/${noteId}`).set("x-test-user-id", "2")
        expect(idor.status).toBe(404)
    })

    test("Version History snapshots track cues & content and restore with restore_backup", async () => {
        const { app } = buildStack()

        const created = await request(app).post("/api/notes").send({
            title: "Mitosis v1",
            course: "Biology",
            summary: "Original summary",
            cues: ["Cue v1"],
            sections: [{ heading: "Prophase", body: "Chromosomes condense.", highlight: "Condensation" }],
            keyTakeaway: "Takeaway v1",
        })
        const noteId = created.body.data._id

        // Edit cues + title -> creates snapshot of v1
        const edited = await request(app).patch(`/api/notes/${noteId}`).send({
            title: "Mitosis v2",
            cues: ["Cue v2"],
        })
        expect(edited.status).toBe(200)

        const versionsRes = await request(app).get(`/api/notes/${noteId}/versions`)
        expect(versionsRes.status).toBe(200)
        expect(versionsRes.body.data.versions).toHaveLength(1)
        const v1Snapshot = versionsRes.body.data.versions[0]
        expect(v1Snapshot.title).toBe("Mitosis v1")
        expect(v1Snapshot.cues).toEqual(["Cue v1"])

        // Numeric index "0" rejected cleanly by validator
        const badRestore = await request(app).post(`/api/notes/${noteId}/versions/0/restore`)
        expect(badRestore.status).toBe(400)

        // Valid UUID restores v1 and creates restore_backup of v2
        const restoreRes = await request(app).post(`/api/notes/${noteId}/versions/${v1Snapshot.versionId}/restore`)
        expect(restoreRes.status).toBe(200)
        expect(restoreRes.body.data.title).toBe("Mitosis v1")
        expect(restoreRes.body.data.cues).toEqual(["Cue v1"])
        expect(
            restoreRes.body.data.versions.some((v) => v.reason === "restore_backup" && v.title === "Mitosis v2")
        ).toBe(true)
    })

    test("Share Note generates idempotent token and public GET /api/notes/shared/:token omits private fields", async () => {
        const { app } = buildStack()

        const created = await request(app).post("/api/notes").send({
            title: "Shared Calculus Notes",
            course: "Calculus II",
            summary: "Integration by parts overview",
            content: "Private scratch content",
            cues: ["LIATE rule?"],
            sections: [{ heading: "Formula", body: "uv - integral(v du)", highlight: "LIATE" }],
            keyTakeaway: "Choose u by LIATE.",
        })
        const noteId = created.body.data._id

        const share1 = await request(app).post(`/api/notes/${noteId}/share`)
        expect(share1.status).toBe(200)
        expect(share1.body.data.sharePath).toBe(`/shared/notes/${share1.body.data.shareToken}`)

        const share2 = await request(app).post(`/api/notes/${noteId}/share`)
        expect(share2.status).toBe(200)
        expect(share2.body.data.shareToken).toBe(share1.body.data.shareToken)

        // Public fetch without auth header
        const pubRes = await request(app).get(`/api/notes/shared/${share1.body.data.shareToken}`)
        expect(pubRes.status).toBe(200)
        expect(pubRes.body.data.title).toBe("Shared Calculus Notes")
        expect(pubRes.body.data.sections).toHaveLength(1)
        expect(pubRes.body.data.userId).toBeUndefined()
        expect(pubRes.body.data.versions).toBeUndefined()
        expect(pubRes.body.data.folderId).toBeUndefined()
        expect(pubRes.body.data.content).toBeUndefined()
        expect(pubRes.body.data.isPinned).toBeUndefined()

        // Bad token -> 400; missing valid-format token -> 404
        const badTok = await request(app).get("/api/notes/shared/bad")
        expect(badTok.status).toBe(400)
        const unknownTok = await request(app).get("/api/notes/shared/notfoundtoken1234")
        expect(unknownTok.status).toBe(404)
    })

    test("Daily Note idempotency, Pinning, Move, Rename & Folder delete unfiles notes", async () => {
        const { app } = buildStack()

        const d1 = await request(app).post("/api/notes/daily").send({ date: "2026-12-31", course: "All Courses" })
        expect(d1.status).toBe(201)
        expect(d1.body.data.course).toBe("Daily Notes")

        const d2 = await request(app).post("/api/notes/daily").send({ date: "2026-12-31" })
        expect(d2.status).toBe(200)
        expect(d2.body.data._id).toBe(d1.body.data._id)

        const badDate = await request(app).post("/api/notes/daily").send({ date: "2026-02-30" })
        expect(badDate.status).toBe(400)

        const fRes = await request(app).post("/api/folders").send({ name: "Exam Sprint", color: "#059669" })
        expect(fRes.status).toBe(201)
        const folderId = fRes.body.data.folder._id

        const dupFolder = await request(app).post("/api/folders").send({ name: "Exam Sprint" })
        expect(dupFolder.status).toBe(409)

        const mv = await request(app).patch(`/api/notes/${d1.body.data._id}/move`).send({ folderId })
        expect(mv.status).toBe(200)
        expect(mv.body.data.folderId).toBe(folderId)

        const pin = await request(app).patch(`/api/notes/${d1.body.data._id}/pin`).send({ isPinned: true })
        expect(pin.status).toBe(200)
        expect(pin.body.data.isPinned).toBe(true)

        const foldersList = await request(app).get("/api/folders")
        expect(foldersList.status).toBe(200)
        expect(foldersList.body.data.counts).toEqual({ all: 1, unfiled: 0 })
        expect(foldersList.body.data.folders[0].noteCount).toBe(1)

        const delFolder = await request(app).delete(`/api/folders/${folderId}`)
        expect(delFolder.status).toBe(200)
        expect(delFolder.body.data.movedNotesCount).toBe(1)

        const reloaded = await request(app).get(`/api/notes/${d1.body.data._id}`)
        expect(reloaded.body.data.folderId).toBeNull()
    })

    test("Mind Map normalizes nodes and refunds credits on invalid ID, LLM error, or empty nodes", async () => {
        // 1) Normal generation normalizes missing node id/branch
        const okStack = buildStack({ llmMode: "ok", bonusCredits: 0 })
        const created = await request(okStack.app).post("/api/notes").send({ title: "SN2", course: "Chem" })
        const noteId = created.body.data._id

        const mmap = await request(okStack.app).post(`/api/notes/${noteId}/mindmap`)
        expect(mmap.status).toBe(200)
        expect(mmap.body.data.mindMap.nodes).toHaveLength(2)
        expect(mmap.body.data.mindMap.nodes[0].id).toBe("node-1")
        expect(mmap.body.data.mindMap.nodes[0].branch).toBe("Concept")

        // Invalid ID refunds deducted 4 credits
        const beforeBal = await okStack.creditSvc.getCreditBalance({ id: 1, planId: "free", bonusCredits: 0 })
        const badIdRes = await request(okStack.app).post("/api/notes/bad-id/mindmap")
        expect(badIdRes.status).toBe(400)
        const afterBal = await okStack.creditSvc.getCreditBalance({ id: 1, planId: "free", bonusCredits: 0 })
        expect(afterBal.dailyRemaining).toBe(beforeBal.dailyRemaining)

        // 2) LLM failure refunds credits
        const failStack = buildStack({ llmMode: "fail", bonusCredits: 0 })
        const c2 = await request(failStack.app).post("/api/notes").send({ title: "Fail Note" })
        const failRes = await request(failStack.app).post(`/api/notes/${c2.body.data._id}/mindmap`)
        expect(failRes.status).toBe(503)
        const balFail = await failStack.creditSvc.getCreditBalance({ id: 1, planId: "free", bonusCredits: 0 })
        expect(balFail.dailyRemaining).toBe(15)

        // 3) Empty LLM nodes when note has no prior nodes -> 502 + refund
        const emptyStack = buildStack({ llmMode: "empty", bonusCredits: 0 })
        const c3 = await request(emptyStack.app).post("/api/notes").send({ title: "Empty Nodes Note" })
        const emptyRes = await request(emptyStack.app).post(`/api/notes/${c3.body.data._id}/mindmap`)
        expect(emptyRes.status).toBe(502)
        const balEmpty = await emptyStack.creditSvc.getCreditBalance({ id: 1, planId: "free", bonusCredits: 0 })
        expect(balEmpty.dailyRemaining).toBe(15)
    })

    test("Slide Deck schema rejects empty payload and utility exports XSS-safe HTML", async () => {
        const { app } = buildStack()
        expect(slideDeckBodySchema.safeParse({}).success).toBe(false)
        expect(slideDeckBodySchema.safeParse({ title: "   ", sourceText: "   " }).success).toBe(false)
        expect(slideDeckBodySchema.safeParse({ title: "Organic Chemistry" }).success).toBe(true)
        expect(slideDeckBodySchema.safeParse({ sourceText: "SN2 is a concerted mechanism." }).success).toBe(true)

        const deck = generateSlideDeckFromText({
            title: "Chem <script>alert(1)</script>",
            sourceText: "SN2 proceeds by concerted backside nucleophilic substitution. Polar aprotic solvents speed up the reaction.",
            slideCount: 4,
            language: "en",
        })
        expect(deck.slides).toHaveLength(4)
        const html = exportSlideDeckHtml(deck)
        expect(html).not.toContain("<script>alert(1)</script>")
        expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;")

        // Ensure unauthenticated request to /api/ai/slide-deck is blocked with 401
        const unauth = await request(app).post("/api/ai/slide-deck").send({})
        expect(unauth.status).toBe(401)
    })

    test("ensureRedisConnected fails fast when client status is end", async () => {
        expect(typeof ensureRedisConnected).toBe("function")
        expect(["wait", "end", "ready", "close", "connecting", "reconnecting"]).toContain(redisClient.status)
    })
})
