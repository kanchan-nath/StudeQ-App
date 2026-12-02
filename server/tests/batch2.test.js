import { jest } from "@jest/globals"
import express from "express"
import request from "supertest"
import mongoose from "mongoose"
import { MongoMemoryServer } from "mongodb-memory-server"

process.env.NODE_ENV = "test"

const { Note } = await import("../models/note.model.js")
const { RagDocument, DocumentChunk } = await import("../models/rag.model.js")
const { PodcastEpisode } = await import("../models/podcast.model.js")
const { createNoteRepository } = await import("../repositories/batch1.repository.js")
const { createRagRepository, createPodcastRepository } = await import("../repositories/batch2.repository.js")
const { createCreditService } = await import("../services/creditService.js")
const { createNoteService } = await import("../services/noteService.js")
const { createRagService, splitPagesIntoChunks, extractCitationPages } = await import("../services/ragService.js")
const { createPodcastService } = await import("../services/podcastService.js")
const { createNotesController } = await import("../controllers/notes.controller.js")
const { createRagController } = await import("../controllers/rag.controller.js")
const { createPodcastsController } = await import("../controllers/podcasts.controller.js")
const { createVectorStoreAdapter } = await import("../adapters/rag/vectorStore.js")
const { requireCredits } = await import("../middlewares/requireCredits.middleware.js")
const { createApp } = await import("../app.js")

function makeMemoryCache() {
    const store = new Map()
    return {
        store,
        get: async (k) => (store.has(k) ? String(store.get(k)) : null),
        set: async (k, v) => { store.set(k, String(v)); return true },
        getJson: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null),
        setJson: async (k, v) => { store.set(k, JSON.stringify(v)); return true },
        del: async (...keys) => keys.filter((k) => store.delete(k)).length,
        delByPrefix: async (prefix) => {
            let n = 0
            for (const k of Array.from(store.keys())) {
                if (k.startsWith(prefix)) { store.delete(k); n++ }
            }
            return n
        },
        consumeCreditsAtomic: async ({ dailyKey, dailyLimit, cost, bonusAvail }) => {
            const used = Number(store.get(dailyKey) || 0)
            const remDaily = Math.max(0, dailyLimit - used)
            if (remDaily + bonusAvail < cost) {
                return { ok: false, remainingDaily: remDaily, remainingBonus: bonusAvail, spentDaily: 0, spentBonus: 0 }
            }
            const spentDaily = Math.min(remDaily, cost)
            const spentBonus = cost - spentDaily
            if (spentDaily > 0) store.set(dailyKey, String(used + spentDaily))
            return { ok: true, remainingDaily: remDaily - spentDaily, remainingBonus: bonusAvail - spentBonus, spentDaily, spentBonus }
        },
    }
}

describe("Batch 2: Notes Studio, Mind Maps, Hybrid Cited RAG & Dual-Host Podcasts", () => {
    let mongoServer

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create()
        await mongoose.connect(mongoServer.getUri())
    })

    afterEach(async () => {
        await Promise.all([Note.deleteMany({}), RagDocument.deleteMany({}), DocumentChunk.deleteMany({}), PodcastEpisode.deleteMany({})])
    })

    afterAll(async () => {
        await mongoose.disconnect()
        if (mongoServer) await mongoServer.stop()
    })

    const buildTestApp = () => {
        const cache = makeMemoryCache()
        const creditSvc = createCreditService({ cache, db: null })
        const noteRepo = createNoteRepository(Note)
        const ragRepo = createRagRepository(RagDocument, DocumentChunk)
        const podRepo = createPodcastRepository(PodcastEpisode)
        const vectorStore = createVectorStoreAdapter()

        const llm = {
            complete: jest.fn(async ({ expectJson, systemPrompt }) => {
                if (systemPrompt.includes("mind map")) {
                    return {
                        data: {
                            center: "Nucleophilic Substitution",
                            nodes: [
                                { id: "node-1", label: "SN2", branch: "Kinetics", detail: "Concerted backside attack" },
                                { id: "node-2", label: "DMSO", branch: "Solvent", detail: "Polar aprotic accelerator" },
                            ],
                        },
                    }
                }
                if (expectJson) {
                    return {
                        data: {
                            title: "SN2 Deep Dive (Dual Host)",
                            durationSec: 210,
                            transcript: [
                                { timeSec: 12, speaker: "Maya", line: "DMSO boosts anion nucleophilicity.", citationPage: 14 },
                            ],
                        },
                    }
                }
                return {
                    rawText: "According to the text [p. 14], DMSO accelerates backside SN2 substitution.",
                }
            }),
        }

        const pdfExtractor = async () => [
            { pageNumber: 1, text: "Introduction to Organic Chemistry Ch 7." },
            { pageNumber: 14, text: "Rate law of SN2 reactions and DMSO solvation kinetics." },
        ]

        const tts = { synthesizeDialogueAudio: async () => ({ mode: "transcript-only", audioBase64: null }) }
        const noteSvc = createNoteService({ noteRepo, cache, llm })
        const ragSvc = createRagService({ ragRepo, vectorStore, llm, cache, pdfExtractor })
        const podSvc = createPodcastService({ podcastRepo: podRepo, ragRepo, noteRepo, llm, tts })

        const notesCtrl = createNotesController({ noteSvc, creditSvc })
        const ragCtrl = createRagController({ ragSvc, creditSvc })
        const podCtrl = createPodcastsController({ podcastSvc: podSvc, creditSvc })

        const authHeaderUser = (req, _res, next) => {
            const uid = Number(req.header("x-test-user-id") || 1)
            req.user = { id: uid, planId: "free", bonusCredits: 10 }
            next()
        }

        const app = createApp({
            mountDefaults: false,
            mountFeatureRoutes: (ex) => {
                const r = express.Router()
                r.use(authHeaderUser)
                r.get("/notes", notesCtrl.listNotes)
                r.post("/notes", notesCtrl.createNote)
                r.get("/notes/:id", notesCtrl.getNote)
                r.patch("/notes/:id", notesCtrl.updateNote)
                r.patch("/notes/:id/pin", notesCtrl.togglePin)
                r.delete("/notes/:id", notesCtrl.deleteNote)
                r.post("/notes/:id/mindmap", requireCredits(1, "mindmap", creditSvc), notesCtrl.generateMindMap)

                r.get("/rag", ragCtrl.listDocuments)
                r.post(
                    "/rag/upload",
                    (req, _res, next) => {
                        if (req.header("x-mock-pdf") === "1") {
                            req.file = { buffer: Buffer.from("%PDF-stub"), originalname: "Orgo_Ch7.pdf", mimetype: "application/pdf" }
                        }
                        next()
                    },
                    requireCredits(3, "rag_upload", creditSvc),
                    ragCtrl.uploadDocument
                )
                r.get("/rag/:docId", ragCtrl.getDocumentDetail)
                r.get("/rag/:docId/pages/:pageNumber", ragCtrl.getPageExcerpt)
                r.post("/rag/:docId/ask", requireCredits(1, "rag_ask", creditSvc), ragCtrl.askQuestion)
                r.delete("/rag/:docId", ragCtrl.deleteDocument)

                r.get("/podcasts", podCtrl.listEpisodes)
                r.post("/podcasts/generate", requireCredits(4, "podcast", creditSvc), podCtrl.generateEpisode)
                r.get("/podcasts/:id", podCtrl.getEpisode)
                r.post("/podcasts/:id/interrupt", requireCredits(1, "interrupt", creditSvc), podCtrl.interruptHost)

                ex.use("/api", r)
            },
        })

        return { app, cache, llm }
    }

    test("extractCitationPages & splitPagesIntoChunks preserve exact PDF page anchors", () => {
        const chunks = splitPagesIntoChunks([{ pageNumber: 14, text: "A".repeat(1200) }], 900, 150)
        expect(chunks).toHaveLength(2)
        expect(chunks.every((c) => c.pageNumber === 14)).toBe(true)
        expect(extractCitationPages("See [p. 14] and [Page 19] plus [p. 14].")).toEqual([14, 19])
    })

    test("2A/2B/2C Notes CRUD, Redis caching, IDOR ownership blocking & MindMap generation", async () => {
        const { app, cache } = buildTestApp()

        const created = await request(app).post("/api/notes").send({
            title: "SN2 Kinetics",
            course: "Organic Chemistry II",
            cues: ["Rate law?"],
            sections: [{ heading: "Kinetics", body: "Rate = k[Sub][Nuc]", highlight: "Walden" }],
        })
        expect(created.status).toBe(201)
        const noteId = created.body.data._id

        await request(app).get("/api/notes?course=Organic+Chemistry+II")
        expect(cache.store.has("notes:1:Organic Chemistry II")).toBe(true)

        // IDOR check: user #2 must receive 404 on user #1's note
        const idor = await request(app).get(`/api/notes/${noteId}`).set("x-test-user-id", "2")
        expect(idor.status).toBe(404)

        const pin = await request(app).patch(`/api/notes/${noteId}/pin`).send({ isPinned: true })
        expect(pin.status).toBe(200)
        expect(pin.body.data.isPinned).toBe(true)

        const mmap = await request(app).post(`/api/notes/${noteId}/mindmap`)
        expect(mmap.status).toBe(200)
        expect(mmap.body.data.mindMap.nodes).toHaveLength(2)

        const del = await request(app).delete(`/api/notes/${noteId}`)
        expect(del.status).toBe(200)
        expect(await Note.findById(noteId)).toBeNull()
    })

    test("3A/3B/3C Page-Anchored RAG Indexing, Citation Chips, Query Cache, Podcast & Interrupt", async () => {
        const { app, llm } = buildTestApp()

        // Upload & index multi-page PDF
        const up = await request(app)
            .post("/api/rag/upload")
            .set("x-mock-pdf", "1")
            .send({ course: "Organic Chemistry II" })
        expect(up.status).toBe(201)
        const docId = up.body.data._id
        expect(up.body.data.pages).toBe(2)

        // Page 14 excerpt lookup matches clickable [p. 14] UI button
        const pg = await request(app).get(`/api/rag/${docId}/pages/14`)
        expect(pg.status).toBe(200)
        expect(pg.body.data.excerpt).toContain("Page 14")

        // First RAG query hits Hybrid RRF + LLM and caches result
        const q1 = await request(app).post(`/api/rag/${docId}/ask`).send({
            query: "How does DMSO affect SN2?",
            mode: "strict",
        })
        expect(q1.status).toBe(200)
        expect(q1.body.data.answer.citations).toEqual([14])
        expect(q1.body.data.answer.cached).toBe(false)

        // Second identical query returns Redis cached answer without calling LLM again
        const llmCallsBefore = llm.complete.mock.calls.length
        const q2 = await request(app).post(`/api/rag/${docId}/ask`).send({
            query: "How does DMSO affect SN2?",
            mode: "strict",
        })
        expect(q2.status).toBe(200)
        expect(q2.body.data.answer.cached).toBe(true)
        expect(llm.complete.mock.calls.length).toBe(llmCallsBefore)

        // Generate 3C Podcast Episode from indexed RAG Doc & Interrupt Host
        const pod = await request(app).post("/api/podcasts/generate").send({
            docId,
            course: "Organic Chemistry II",
        })
        expect(pod.status).toBe(201)
        expect(pod.body.data.transcript[0].citationPage).toBe(14)

        const interrupt = await request(app)
            .post(`/api/podcasts/${pod.body.data._id}/interrupt`)
            .send({ question: "Why polar aprotic specifically?" })
        expect(interrupt.status).toBe(200)
        expect(interrupt.body.data.speaker).toBe("Maya")

        // Delete cascades chunks cleanly
        const delDoc = await request(app).delete(`/api/rag/${docId}`)
        expect(delDoc.status).toBe(200)
        expect(await DocumentChunk.countDocuments({ docId })).toBe(0)
    })
})
