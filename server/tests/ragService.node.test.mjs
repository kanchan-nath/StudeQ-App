import test from "node:test"
import assert from "node:assert/strict"
import mongoose from "mongoose"
import {
    createRagService,
    packContextChunks,
    sanitizeCitations,
    buildExtractiveFallback,
    estimateTokens,
} from "../services/ragService.js"
import { createRagController } from "../controllers/rag.controller.js"

const createMemoryRagRepo = () => {
    const docs = new Map()
    const chunks = []
    return {
        docs,
        chunks,
        createDocument: async (payload) => {
            const _id = new mongoose.Types.ObjectId().toString()
            const doc = {
                _id,
                ...payload,
                messages: (payload.messages || []).map((m, idx) => ({
                    _id: `msg-${idx}-${Date.now()}`,
                    ...m,
                })),
            }
            docs.set(_id, doc)
            return doc
        },
        insertChunks: async (rows) => {
            chunks.push(...rows)
            return rows
        },
        findDocsByUser: async ({ userId, course }) =>
            Array.from(docs.values()).filter(
                (d) => Number(d.userId) === Number(userId) && (course === "All Courses" || d.course === course)
            ),
        findDocOwned: async ({ docId, userId }) => {
            const d = docs.get(String(docId))
            return d && Number(d.userId) === Number(userId) ? d : null
        },
        findChunksByDoc: async ({ docId, userId, sourceIds = null }) =>
            chunks.filter(
                (c) =>
                    String(c.docId) === String(docId) &&
                    Number(c.userId) === Number(userId) &&
                    (!Array.isArray(sourceIds) || sourceIds.includes(c.sourceId))
            ),
        deleteChunksBySource: async ({ docId, sourceId, userId }) => {
            for (let i = chunks.length - 1; i >= 0; i--) {
                if (
                    String(chunks[i].docId) === String(docId) &&
                    chunks[i].sourceId === sourceId &&
                    Number(chunks[i].userId) === Number(userId)
                ) {
                    chunks.splice(i, 1)
                }
            }
        },
        updateDocumentOwned: async ({ docId, userId, patch }) => {
            const d = docs.get(String(docId))
            if (!d || Number(d.userId) !== Number(userId)) return null
            const updated = { ...d, ...patch }
            docs.set(String(docId), updated)
            return updated
        },
        appendMessages: async ({ docId, userId, newMessages }) => {
            const d = docs.get(String(docId))
            if (!d || Number(d.userId) !== Number(userId)) return null
            const withIds = newMessages.map((m, idx) => ({ _id: `msg-${Date.now()}-${idx}`, ...m }))
            const updated = { ...d, messages: [...(d.messages || []), ...withIds] }
            docs.set(String(docId), updated)
            return updated
        },
        clearMessages: async ({ docId, userId, welcomeMessage }) => {
            const d = docs.get(String(docId))
            if (!d || Number(d.userId) !== Number(userId)) return null
            const updated = { ...d, messages: welcomeMessage ? [{ _id: "msg-welcome", ...welcomeMessage }] : [] }
            docs.set(String(docId), updated)
            return updated
        },
        appendStudioArtifact: async ({ docId, userId, artifact }) => {
            const d = docs.get(String(docId))
            if (!d || Number(d.userId) !== Number(userId)) return null
            const updated = { ...d, studioArtifacts: [artifact, ...(d.studioArtifacts || [])] }
            docs.set(String(docId), updated)
            return updated
        },
        deleteDocOwned: async ({ docId, userId }) => {
            const d = docs.get(String(docId))
            if (!d || Number(d.userId) !== Number(userId)) return null
            docs.delete(String(docId))
            return d
        },
    }
}

const createNoopCache = () => {
    const store = new Map()
    return {
        getJson: async (k) => store.get(k) || null,
        setJson: async (k, v) => store.set(k, v),
        delByPrefix: async (prefix) => {
            for (const k of store.keys()) {
                if (k.startsWith(prefix)) store.delete(k)
            }
        },
    }
}

const mockVectorStore = {
    upsertChunks: async () => ({ upserted: 1 }),
    hybridQuery: async ({ fallbackChunks, topK }) => fallbackChunks.slice(0, topK),
}

test("packContextChunks enforces Groq TPM budget and per-source diversity cap", () => {
    const bigText = "word ".repeat(300) // ~1500 chars (~429 tokens)
    const chunks = Array.from({ length: 12 }, (_, i) => ({
        sourceId: i < 6 ? "src-a" : "src-b",
        pageNumber: i + 1,
        text: bigText,
    }))

    const packed = packContextChunks(chunks, { maxTokens: 2000, maxPerSource: 2 })
    const countA = packed.filter((c) => c.sourceId === "src-a").length
    const countB = packed.filter((c) => c.sourceId === "src-b").length
    const totalTokens = packed.reduce((s, c) => s + estimateTokens(c.text) + 30, 0)

    assert.ok(countA <= 2, "Should cap chunks per source to 2")
    assert.ok(countB <= 2, "Should cap chunks per source to 2")
    assert.ok(totalTokens <= 2000, `Total tokens ${totalTokens} must stay <= 2000`)
})

test("sanitizeCitations expands [1, 99] and strips out-of-bounds indices while building immutable snapshots", () => {
    const chunks = [
        { sourceId: "s1", sourceTitle: "Chem.pdf", pageNumber: 14, text: "SN2 proceeds via backside attack." },
        { sourceId: "s2", sourceTitle: "Bio.pdf", pageNumber: 3, text: "ATP powers cellular reactions." },
    ]
    const out = sanitizeCitations("Backside attack [1, 99] and invalid [0] plus ATP [2].", chunks)
    assert.equal(out.text, "Backside attack [1] and invalid plus ATP [2].")
    assert.deepEqual(out.citations, [3, 14])
    assert.equal(out.citationDetails.length, 2)
    assert.equal(out.citationDetails[0].sourceTitle, "Chem.pdf")
    assert.equal(out.citationDetails[1].pageNumber, 3)
})

test("buildExtractiveFallback produces grounded verbatim excerpts without AI slop", () => {
    const fb = buildExtractiveFallback([
        { sourceId: "s1", sourceTitle: "Notes.pdf", pageNumber: 2, text: "Walden inversion flips stereochemistry." },
    ])
    assert.equal(fb.extractiveFallback, true)
    assert.equal(fb.grounded, true)
    assert.match(fb.text, /Walden inversion flips stereochemistry/)
    assert.equal(fb.citationDetails.length, 1)
    assert.equal(fb.citationDetails[0].index, 1)
})

test("Strict Grounded-Only refuses unrelated queries without calling LLM and rejects zero selected sources", async () => {
    const repo = createMemoryRagRepo()
    let llmCalls = 0
    const svc = createRagService({
        ragRepo: repo,
        vectorStore: mockVectorStore,
        cache: createNoopCache(),
        llm: {
            complete: async () => {
                llmCalls += 1
                return { rawText: "Should not be called" }
            },
        },
    })

    const doc = await svc.uploadAndIndexDocument({
        userId: 42,
        title: "Organic Chem Notes",
        sourceType: "Paste",
        rawText: "SN2 nucleophilic substitution proceeds through a concerted backside attack with 100% Walden inversion in DMSO.",
    })

    // 1. Zero selected sources -> 400 error, 0 LLM calls
    await assert.rejects(
        () => svc.askQuestion({ docId: doc._id, userId: 42, query: "What is SN2?", selectedSourceIds: [] }),
        (err) => err.statusCode === 400 && /Select at least one source/i.test(err.message)
    )
    assert.equal(llmCalls, 0)

    // 2. Unrelated query -> anti-hallucination refusal, 0 LLM calls
    const res = await svc.askQuestion({
        docId: doc._id,
        userId: 42,
        query: "Explain quantum chromodynamics quark confinement",
    })
    assert.equal(llmCalls, 0)
    assert.match(res.answer.text, /Not found in your selected sources/i)
    assert.ok(Array.isArray(res.answer.suggestedQuestions) && res.answer.suggestedQuestions.length > 0)
})

test("askQuestion falls back to deterministic extractive answer when all LLM keys fail (429/413)", async () => {
    const repo = createMemoryRagRepo()
    const svc = createRagService({
        ragRepo: repo,
        vectorStore: mockVectorStore,
        cache: createNoopCache(),
        llm: {
            complete: async () => {
                throw new Error("All configured LLM keys/models exhausted: 413 Request too large")
            },
        },
    })

    const doc = await svc.uploadAndIndexDocument({
        userId: 7,
        title: "Solvent Notes",
        sourceType: "Paste",
        rawText: "Polar aprotic solvents like DMSO and acetone leave halide nucleophiles unsolvated and fast in SN2 reactions.",
    })

    const res = await svc.askQuestion({
        docId: doc._id,
        userId: 7,
        query: "How do polar aprotic solvents affect SN2 reactions?",
    })

    assert.equal(res.answer.extractiveFallback, true)
    assert.match(res.answer.text, /Polar aprotic solvents like DMSO/i)
    assert.ok(res.answer.citationDetails.length >= 1)
})

test("rejects scanned/empty PDFs (422) and duplicate sources in same notebook (409)", async () => {
    const repo = createMemoryRagRepo()
    const svc = createRagService({
        ragRepo: repo,
        vectorStore: mockVectorStore,
        cache: createNoopCache(),
        pdfExtractor: async () => [{ pageNumber: 1, text: "   " }],
    })

    const fakePdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF")
    await assert.rejects(
        () =>
            svc.uploadAndIndexDocument({
                userId: 10,
                title: "Scanned.pdf",
                sourceType: "PDF",
                file: { originalname: "Scanned.pdf", mimetype: "application/pdf", buffer: fakePdfBuffer },
            }),
        (err) => err.statusCode === 422 && /scanned/i.test(err.message)
    )

    const doc = await svc.uploadAndIndexDocument({
        userId: 10,
        title: "Multi-Source Notebook",
        sourceType: "Paste",
        rawText: "First unique study source about photosynthesis light reactions and ATP synthase.",
    })

    // Adding the exact same text again -> 409 Conflict
    await assert.rejects(
        () =>
            svc.addSourceToDocument({
                docId: doc._id,
                userId: 10,
                sourceType: "Paste",
                rawText: "First unique study source about photosynthesis light reactions and ATP synthase.",
            }),
        (err) => err.statusCode === 409 && /already indexed/i.test(err.message)
    )
})

test("Studio artifacts save inside notebook first and manually promote to Notes / Flashcards / Quiz", async () => {
    const repo = createMemoryRagRepo()
    const createdNotes = []
    const createdDecks = []
    const createdQuizzes = []

    const svc = createRagService({
        ragRepo: repo,
        vectorStore: mockVectorStore,
        cache: createNoopCache(),
        noteRepo: {
            create: async (payload) => {
                const n = { _id: `note-${createdNotes.length + 1}`, ...payload }
                createdNotes.push(n)
                return n
            },
        },
        fsrsSvc: {
            createManualDeck: async (payload) => {
                const d = { _id: `deck-${createdDecks.length + 1}`, ...payload }
                createdDecks.push(d)
                return d
            },
        },
        quizRepo: {
            create: async (payload) => {
                const q = { _id: `quiz-${createdQuizzes.length + 1}`, ...payload }
                createdQuizzes.push(q)
                return q
            },
        },
        llm: {
            complete: async ({ expectJson, userPrompt }) => {
                if (expectJson && /Flashcards/i.test(userPrompt)) {
                    return {
                        data: {
                            title: "Mitosis Cards",
                            cards: [{ front: "What cleaves cohesin?", back: "Separase", topic: "Mitosis" }],
                        },
                    }
                }
                return { rawText: "## Study Guide\n- Cohesin holds sister chromatids together." }
            },
        },
    })

    const doc = await svc.uploadAndIndexDocument({
        userId: 5,
        title: "Cell Cycle",
        sourceType: "Paste",
        rawText: "APC/C activates separase by degrading securin, cleaving cohesin rings to trigger anaphase.",
    })

    // Generate Study Guide -> saved INSIDE notebook first, NOT yet in main Notes
    const sg = await svc.generateStudioArtifact({ docId: doc._id, userId: 5, type: "study_guide" })
    assert.equal(createdNotes.length, 0)
    assert.equal(sg.artifact.savedEntityId, null)

    // Manual Save to Workspace -> creates Note and links savedEntityId
    const promotedNote = await svc.saveStudioArtifactToWorkspace({
        docId: doc._id,
        artifactId: sg.artifact.id,
        userId: 5,
    })
    assert.equal(promotedNote.alreadySaved, false)
    assert.equal(promotedNote.savedEntityType, "note")
    assert.equal(createdNotes.length, 1)

    // Calling Save again is idempotent (no duplicate Note)
    const promotedAgain = await svc.saveStudioArtifactToWorkspace({
        docId: doc._id,
        artifactId: sg.artifact.id,
        userId: 5,
    })
    assert.equal(promotedAgain.alreadySaved, true)
    assert.equal(createdNotes.length, 1)

    // Generate Flashcards Studio preview -> promote to Flashcards Hub
    const fc = await svc.generateStudioArtifact({ docId: doc._id, userId: 5, type: "flashcards" })
    assert.equal(createdDecks.length, 0)
    const promotedDeck = await svc.saveStudioArtifactToWorkspace({
        docId: doc._id,
        artifactId: fc.artifact.id,
        userId: 5,
    })
    assert.equal(promotedDeck.savedEntityType, "flashcards")
    assert.equal(createdDecks.length, 1)
})

test("ragController returns 202 Accepted for heavy background sources and emits notification + push on completion", async () => {
    const jobs = new Map()
    const notifications = []
    const pushes = []
    const socketEvents = []

    const fakeRagSvc = {
        uploadAndIndexDocument: async ({ onProgress }) => {
            if (onProgress) await onProgress({ stage: "indexing", progress: 80, stageMeta: "Indexing..." })
            return { _id: new mongoose.Types.ObjectId().toString(), title: "Chem Lecture.pdf", vectors: 18 }
        },
    }

    const ctrl = createRagController({
        ragSvc: fakeRagSvc,
        creditSvc: { refund: async () => {} },
        jobRepo: {
            create: async (p) => {
                jobs.set(p.jobId, p)
                return p
            },
            updateByJobId: async (id, patch) => {
                const next = { ...(jobs.get(id) || {}), ...patch }
                jobs.set(id, next)
                return next
            },
            markCreditRefunded: async () => null,
        },
        notifRepo: {
            create: async (n) => {
                notifications.push(n)
                return { _id: "notif-1", ...n }
            },
        },
        webPush: async (p) => pushes.push(p),
        socketEmitter: (_map, _io, _uid, event, payload) => socketEvents.push({ event, payload }),
    })

    let statusCode = 0
    let jsonBody = null
    const req = {
        user: { id: 99 },
        body: { sourceType: "YouTube", sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", title: "Chem Lecture" },
        app: { get: () => ({}) },
    }
    const res = {
        status(code) {
            statusCode = code
            return this
        },
        json(body) {
            jsonBody = body
            return this
        },
    }

    await new Promise((resolve, reject) => {
        ctrl.uploadDocument(req, res, (err) => (err ? reject(err) : resolve()))
        setTimeout(resolve, 20)
    })

    assert.equal(statusCode, 202)
    assert.ok(jsonBody?.data?.jobId)

    // Wait for setImmediate background job to finish
    await new Promise((r) => setTimeout(r, 60))

    const finalJob = jobs.get(jsonBody.data.jobId)
    assert.equal(finalJob.status, "completed")
    assert.equal(notifications.length, 1)
    assert.equal(notifications[0].type, "rag_completed")
    assert.equal(pushes.length, 1)
    assert.ok(socketEvents.some((e) => e.event === "rag:completed"))
})

test("ragController rejects invalid MongoDB ObjectId with 400 Bad Request", async () => {
    const ctrl = createRagController({ ragSvc: {} })
    let caught = null
    await new Promise((resolve) => {
        ctrl.getDocumentDetail(
            { user: { id: 1 }, params: { docId: "not-a-valid-objectid" } },
            {},
            (err) => {
                caught = err
                resolve()
            }
        )
    })
    assert.equal(caught?.statusCode, 400)
    assert.match(caught?.message || "", /Invalid document ID/i)
})
