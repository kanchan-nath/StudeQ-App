import { jest } from "@jest/globals"
import fs from "fs"
import os from "os"
import path from "path"
import { UnrecoverableError } from "bullmq"

process.env.NODE_ENV = "test"

const { extractPdfDocument, validatePdfBuffer } = await import("../adapters/media/pdfParser.js")
const {
    createPdfSynthesisPipeline,
    buildBalancedPdfContext,
} = await import("../services/pipelines/pdf.pipeline.js")
const { createPdfSynthesisProcessor, shouldStartEmbeddedWorkers } = await import("../worker/pdfSynthesis.worker.js")
const { createWorkspaceCoreController } = await import("../controllers/workspaceCore.controller.js")
const { createCreditService } = await import("../services/creditService.js")

/**
 * Builds a minimal, spec-valid PDF buffer containing real text objects
 * so tests execute pdfjs-dist for real (catching DOMMatrix / Node regressions).
 */
function buildRealPdfBuffer(pageTexts = ["Organic Chemistry E1 vs E2 Elimination Kinetics"]) {
    const parts = ["%PDF-1.4\n"]
    const offsets = []
    const addObj = (body) => {
        offsets.push(Buffer.byteLength(parts.join(""), "latin1"))
        parts.push(body)
    }

    const pageCount = pageTexts.length
    // 1: Catalog, 2: Pages, 3: Font
    const firstPageObjNum = 4
    const kidRefs = []
    for (let i = 0; i < pageCount; i++) {
        kidRefs.push(`${firstPageObjNum + i * 2} 0 R`)
    }

    addObj(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`)
    addObj(`2 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(" ")}] /Count ${pageCount} >>\nendobj\n`)
    addObj(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`)

    for (let i = 0; i < pageCount; i++) {
        const pageObj = firstPageObjNum + i * 2
        const contentObj = pageObj + 1
        const safeText = String(pageTexts[i]).replace(/[()\\]/g, "")
        const stream = `BT /F1 14 Tf 72 720 Td (${safeText}) Tj ET`

        addObj(
            `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentObj} 0 R /Resources << /Font << /F1 3 0 R >> >> >>\nendobj\n`
        )
        addObj(
            `${contentObj} 0 obj\n<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream\nendobj\n`
        )
    }

    const xrefPos = Buffer.byteLength(parts.join(""), "latin1")
    let xref = `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`
    for (const off of offsets) {
        xref += `${String(off).padStart(10, "0")} 00000 n \n`
    }
    parts.push(xref)
    parts.push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`)

    return Buffer.from(parts.join(""), "latin1")
}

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
            let deleted = 0
            for (const key of Array.from(store.keys())) {
                if (key.startsWith(prefix)) {
                    store.delete(key)
                    deleted += 1
                }
            }
            return deleted
        },
    }
}

function makeFakeNoteRepo() {
    const notes = []
    return {
        notes,
        create: async (payload) => {
            const saved = { _id: `note-${notes.length + 1}`, ...payload }
            notes.push(saved)
            return saved
        },
    }
}

function makeFakeJobRepo() {
    const jobs = new Map()
    return {
        jobs,
        create: async (payload) => {
            const doc = { creditRefunded: false, ...payload }
            jobs.set(doc.jobId, doc)
            return doc
        },
        findByJobIdForUser: async (jobId, userId) => {
            const doc = jobs.get(jobId)
            return doc && Number(doc.userId) === Number(userId) ? doc : null
        },
        findByJobId: async (jobId) => jobs.get(jobId) || null,
        listRecentForUser: async (userId) =>
            Array.from(jobs.values()).filter((j) => Number(j.userId) === Number(userId)),
        updateByJobId: async (jobId, patch) => {
            const existing = jobs.get(jobId)
            if (!existing) return null
            const updated = { ...existing, ...patch }
            jobs.set(jobId, updated)
            return updated
        },
        markCreditRefunded: async (jobId) => {
            const existing = jobs.get(jobId)
            if (!existing || existing.creditRefunded) return null
            const updated = { ...existing, creditRefunded: true }
            jobs.set(jobId, updated)
            return updated
        },
    }
}

function makeFakeNotifRepo() {
    const items = []
    return {
        items,
        create: async (payload) => {
            const doc = { _id: `notif-${items.length + 1}`, read: false, ...payload }
            items.unshift(doc)
            return doc
        },
        listForUser: async (userId) => items.filter((n) => Number(n.userId) === Number(userId)),
        markRead: async (id, userId) => {
            const found = items.find((n) => n._id === id && Number(n.userId) === Number(userId))
            if (!found) return null
            found.read = true
            return found
        },
        markAllRead: async (userId) => {
            let count = 0
            for (const n of items) {
                if (Number(n.userId) === Number(userId) && !n.read) {
                    n.read = true
                    count += 1
                }
            }
            return count
        },
    }
}

describe("1. pdfParser adapter (real pdfjs-dist + DOMMatrix regression & edge cases)", () => {
    test("parses a real multi-page PDF buffer on Node.js without DOMMatrix ReferenceError", async () => {
        const pdfBuf = buildRealPdfBuffer([
            "Page one covers Organic Chemistry E1 vs E2 elimination kinetics and Zaitsev product rules.",
            "Page two covers Thermodynamics first law, enthalpy changes, and Gibbs free energy.",
        ])

        const doc = await extractPdfDocument(pdfBuf)

        expect(doc.numPages).toBe(2)
        expect(doc.isScanned).toBe(false)
        expect(doc.pages).toHaveLength(2)
        expect(doc.pages[0].text).toContain("E1 vs E2 elimination kinetics")
        expect(doc.pages[1].text).toContain("Thermodynamics first law")
    })

    test("rejects 0-byte PDF with 400 EMPTY_PDF_FILE", () => {
        expect(() => validatePdfBuffer(Buffer.alloc(0))).toThrow(/empty/i)
        try {
            validatePdfBuffer(Buffer.alloc(0))
        } catch (err) {
            expect(err.statusCode).toBe(400)
            expect(err.code).toBe("EMPTY_PDF_FILE")
        }
    })

    test("rejects spoofed non-PDF file (missing %PDF- magic bytes) with 400 INVALID_PDF_MAGIC_BYTES", () => {
        const fakePdf = Buffer.from("<html><body>Not actually a PDF</body></html>")
        try {
            validatePdfBuffer(fakePdf)
            throw new Error("Should have failed")
        } catch (err) {
            expect(err.statusCode).toBe(400)
            expect(err.code).toBe("INVALID_PDF_MAGIC_BYTES")
        }
    })

    test("rejects oversized PDF buffer with 413 PDF_TOO_LARGE", () => {
        const smallPdf = Buffer.from("%PDF-1.4\n1234567890")
        try {
            validatePdfBuffer(smallPdf, { maxBytes: 10 })
            throw new Error("Should have failed")
        } catch (err) {
            expect(err.statusCode).toBe(413)
            expect(err.code).toBe("PDF_TOO_LARGE")
        }
    })

    test("classifies corrupted PDF bytes as 422 CORRUPTED_PDF", async () => {
        const corrupted = Buffer.from("%PDF-1.4\nCORRUPTED_GARBAGE_NO_XREF_TRAILER")
        await expect(extractPdfDocument(corrupted)).rejects.toMatchObject({
            statusCode: 422,
            code: "CORRUPTED_PDF",
        })
    })

    test("classifies password-protected PDF as 422 PASSWORD_PROTECTED_PDF", async () => {
        const fakePdfjs = {
            getDocument: () => ({
                promise: Promise.reject(Object.assign(new Error("No password given"), { name: "PasswordException" })),
            }),
        }
        await expect(
            extractPdfDocument(Buffer.from("%PDF-1.4\n%%EOF"), { pdfjs: fakePdfjs })
        ).rejects.toMatchObject({
            statusCode: 422,
            code: "PASSWORD_PROTECTED_PDF",
        })
    })

    test("rejects PDFs exceeding page limit with 422 PDF_PAGE_LIMIT_EXCEEDED", async () => {
        const fakePdfjs = {
            getDocument: () => ({
                promise: Promise.resolve({
                    numPages: 250,
                    destroy: jest.fn(),
                }),
            }),
        }
        await expect(
            extractPdfDocument(Buffer.from("%PDF-1.4\n%%EOF"), { pdfjs: fakePdfjs, maxPages: 150 })
        ).rejects.toMatchObject({
            statusCode: 422,
            code: "PDF_PAGE_LIMIT_EXCEEDED",
        })
    })
})

describe("2. Dedicated PDF Synthesis Pipeline (text, scanned OCR 10-page cap, balanced chunking)", () => {
    test("runs end-to-end on a real disk-stored PDF, emits stages, saves note, and deletes temp file", async () => {
        const tmpFile = path.join(os.tmpdir(), `studeq-real-pdf-${Date.now()}.pdf`)
        await fs.promises.writeFile(
            tmpFile,
            buildRealPdfBuffer(["Quantum Mechanics wave-particle duality and Heisenberg uncertainty principle."])
        )

        const mockLlm = {
            complete: jest.fn(async ({ untrustedContext }) => {
                expect(untrustedContext).toContain("Heisenberg uncertainty principle")
                return {
                    model: "llama-3.3-70b-versatile",
                    keySlot: 0,
                    latencyMs: 65,
                    data: {
                        title: "Quantum Mechanics Fundamentals",
                        summary: "Wave-particle duality and uncertainty relations.",
                        cues: ["State the Heisenberg uncertainty principle."],
                        sections: [
                            {
                                heading: "Uncertainty Principle",
                                body: "Position and momentum cannot both be measured with arbitrary precision [Page 1].",
                                highlight: "Heisenberg uncertainty principle",
                            },
                        ],
                        keyTakeaway: "Delta x * Delta p >= hbar / 2.",
                        mindMap: { center: "Quantum Mechanics", nodes: [] },
                    },
                }
            }),
        }

        const cache = makeMemoryCache()
        const noteRepo = makeFakeNoteRepo()
        const xpGranter = jest.fn(async () => {})
        const stages = []

        const pipeline = createPdfSynthesisPipeline({
            llm: mockLlm,
            noteRepo,
            cache,
            xpGranter,
        })

        try {
            const out = await pipeline.run({
                userId: 7,
                title: "Quantum Mechanics",
                course: "Physics",
                originalFilename: "quantum.pdf",
                filePath: tmpFile,
                onProgress: ({ stage, progress }) => stages.push({ stage, progress }),
            })

            expect(out.note.title).toBe("Quantum Mechanics Fundamentals")
            expect(out.stats.numPages).toBe(1)
            expect(out.stats.ocrApplied).toBe(false)
            expect(stages.map((s) => s.stage)).toEqual([
                "validating_pdf",
                "extracting_text",
                "synthesizing_notes",
                "saving_note",
                "completed",
            ])
            expect(xpGranter).toHaveBeenCalledWith(7, "CHAT_SESSION")
            expect(fs.existsSync(tmpFile)).toBe(false)
        } finally {
            if (fs.existsSync(tmpFile)) await fs.promises.unlink(tmpFile).catch(() => {})
        }
    })

    test("auto-OCRs scanned PDFs up to 10-page cap and sets ocrTruncated=true when >10 pages", async () => {
        const scannedPdfExtractor = jest.fn(async () => ({
            pages: [],
            numPages: 14,
            totalChars: 0,
            isScanned: true,
        }))

        const scannedPdfOcr = jest.fn(async (_buf, { numPages, maxPages }) => {
            expect(numPages).toBe(14)
            expect(maxPages).toBe(10)
            return {
                pages: [{ pageNumber: 1, text: "Scanned handwritten lecture on cell mitosis phases." }],
                ocrApplied: true,
                ocrPagesProcessed: 10,
                ocrTruncated: true,
                maxPages: 10,
            }
        })

        const mockLlm = {
            complete: jest.fn(async ({ untrustedContext }) => {
                expect(untrustedContext).toContain("cell mitosis phases")
                return {
                    model: "llama-3.3-70b-versatile",
                    keySlot: 0,
                    latencyMs: 50,
                    data: {
                        title: "Cell Mitosis",
                        summary: "Mitosis phases from scanned lecture.",
                        cues: ["List the 4 phases of mitosis"],
                        sections: [{ heading: "Mitosis", body: "Prophase to Telophase.", highlight: "Mitosis" }],
                        keyTakeaway: "Mitosis yields two identical daughter cells.",
                        mindMap: { center: "Mitosis", nodes: [] },
                    },
                }
            }),
        }

        const pipeline = createPdfSynthesisPipeline({
            llm: mockLlm,
            noteRepo: makeFakeNoteRepo(),
            cache: makeMemoryCache(),
            pdfDocExtractor: scannedPdfExtractor,
            scannedPdfOcr,
            xpGranter: jest.fn(),
        })

        const out = await pipeline.run({
            userId: 7,
            title: "Bio Scan",
            course: "Biology",
            fileBuffer: Buffer.from("%PDF-1.4\n%%EOF"),
        })

        expect(scannedPdfOcr).toHaveBeenCalledTimes(1)
        expect(out.stats).toMatchObject({
            numPages: 14,
            ocrApplied: true,
            ocrPagesProcessed: 10,
            ocrTruncated: true,
        })
    })

    test("throws 422 SCANNED_PDF_OCR_EMPTY when OCR yields no readable text", async () => {
        const pipeline = createPdfSynthesisPipeline({
            llm: { complete: jest.fn() },
            noteRepo: makeFakeNoteRepo(),
            cache: makeMemoryCache(),
            pdfDocExtractor: jest.fn(async () => ({ pages: [], numPages: 2, totalChars: 0, isScanned: true })),
            scannedPdfOcr: jest.fn(async () => ({
                pages: [],
                ocrApplied: true,
                ocrPagesProcessed: 2,
                ocrTruncated: false,
            })),
        })

        await expect(
            pipeline.run({
                userId: 7,
                title: "Blank Scan",
                fileBuffer: Buffer.from("%PDF-1.4\n%%EOF"),
            })
        ).rejects.toMatchObject({
            statusCode: 422,
            code: "SCANNED_PDF_OCR_EMPTY",
        })
    })

    test("buildBalancedPdfContext preserves coverage across all pages for large PDFs", () => {
        const pages = Array.from({ length: 20 }, (_, i) => ({
            pageNumber: i + 1,
            text: `CHAPTER_${i + 1}_START ` + "x".repeat(5000),
        }))
        const context = buildBalancedPdfContext(pages, 6000)
        expect(context.length).toBeLessThanOrEqual(6000)
        expect(context).toContain("[Page 1] CHAPTER_1_START")
        expect(context).toContain("[Page 10] CHAPTER_10_START")
        expect(context).toContain("[Page 20] CHAPTER_20_START")
    })
})

describe("3. BullMQ PDF Worker (notifications, Socket.IO, idempotent credit refunds)", () => {
    test("persists completion notification and emits socket events on success", async () => {
        const jobRepo = makeFakeJobRepo()
        const notifRepo = makeFakeNotifRepo()
        const emitted = []
        const io = {
            to: (socketId) => ({
                emit: (event, payload) => emitted.push({ socketId, event, payload }),
            }),
        }
        const userSocketMap = new Map([[9, new Set(["sock-1"])]])

        await jobRepo.create({
            jobId: "job-ok-1",
            userId: 9,
            sourceType: "PDF",
            title: "Thermo Notes",
            course: "Chemistry",
            status: "queued",
        })

        const processor = createPdfSynthesisProcessor({
            pdfPipeline: {
                run: jest.fn(async ({ onProgress }) => {
                    await onProgress({ stage: "extracting_text", progress: 35, stageMeta: "Extracting" })
                    return {
                        note: { _id: "note-99", title: "Thermo Notes" },
                        stats: { numPages: 3, ocrApplied: false, ocrPagesProcessed: 0, ocrTruncated: false },
                        meta: { model: "llama-3.3-70b-versatile" },
                    }
                }),
            },
            jobRepo,
            notifRepo,
            creditSvc: { refund: jest.fn() },
            userSocketMap,
            io,
        })

        await processor({
            data: { jobId: "job-ok-1", userId: 9, title: "Thermo Notes", course: "Chemistry" },
            opts: { attempts: 3 },
            attemptsMade: 0,
            updateProgress: jest.fn(),
        })

        const finalJob = await jobRepo.findByJobId("job-ok-1")
        expect(finalJob.status).toBe("completed")
        expect(finalJob.noteId).toBe("note-99")

        const notifs = await notifRepo.listForUser(9)
        expect(notifs).toHaveLength(1)
        expect(notifs[0].type).toBe("synthesis_completed")
        expect(notifs[0].link).toBe("/notes/note-99")

        expect(emitted.map((e) => e.event)).toEqual([
            "synthesis:progress",
            "synthesis:completed",
            "notification:new",
        ])
    })

    test("marks non-retryable 4xx PDF error as UnrecoverableError, refunds credits once, and notifies user", async () => {
        const jobRepo = makeFakeJobRepo()
        const notifRepo = makeFakeNotifRepo()
        const creditSvc = { refund: jest.fn(async () => {}) }
        const emitted = []
        const io = {
            to: (socketId) => ({
                emit: (event, payload) => emitted.push({ socketId, event, payload }),
            }),
        }
        const userSocketMap = new Map([[9, new Set(["sock-2"])]])

        await jobRepo.create({
            jobId: "job-fail-1",
            userId: 9,
            sourceType: "PDF",
            title: "Locked.pdf",
            course: "Chemistry",
            status: "queued",
        })

        const lockedErr = Object.assign(new Error("This PDF is password-protected."), {
            statusCode: 422,
            code: "PASSWORD_PROTECTED_PDF",
        })

        const processor = createPdfSynthesisProcessor({
            pdfPipeline: { run: jest.fn(async () => { throw lockedErr }) },
            jobRepo,
            notifRepo,
            creditSvc,
            userSocketMap,
            io,
        })

        await expect(
            processor({
                data: {
                    jobId: "job-fail-1",
                    userId: 9,
                    title: "Locked.pdf",
                    creditReceipt: { dailyRemaining: 10 },
                },
                opts: { attempts: 3 },
                attemptsMade: 0,
            })
        ).rejects.toBeInstanceOf(UnrecoverableError)

        const finalJob = await jobRepo.findByJobId("job-fail-1")
        expect(finalJob.status).toBe("failed")
        expect(finalJob.errorCode).toBe("PASSWORD_PROTECTED_PDF")
        expect(finalJob.creditRefunded).toBe(true)
        expect(creditSvc.refund).toHaveBeenCalledTimes(1)

        const notifs = await notifRepo.listForUser(9)
        expect(notifs).toHaveLength(1)
        expect(notifs[0].type).toBe("synthesis_failed")
        expect(emitted.map((e) => e.event)).toEqual(["synthesis:failed", "notification:new"])
    })

    test("shouldStartEmbeddedWorkers defaults to true in dev/prod and respects explicit false or test env", () => {
        expect(shouldStartEmbeddedWorkers({ NODE_ENV: "development" })).toBe(true)
        expect(shouldStartEmbeddedWorkers({ NODE_ENV: "production" })).toBe(true)
        expect(shouldStartEmbeddedWorkers({ NODE_ENV: "production", RUN_EMBEDDED_WORKER: "true" })).toBe(true)
        expect(shouldStartEmbeddedWorkers({ NODE_ENV: "production", RUN_EMBEDDED_WORKER: "false" })).toBe(false)
        expect(shouldStartEmbeddedWorkers({ NODE_ENV: "test" })).toBe(false)
    })
})

describe("4. Controller: POST /api/capture/synthesize (PDF 202 Queue, Fail-Fast, IDOR guard)", () => {
    const runHandler = async (handler, req) => {
        let statusCode = null
        let jsonBody = null
        let nextErr = null
        await new Promise((resolve) => {
            const res = {
                status(code) {
                    statusCode = code
                    return this
                },
                json(payload) {
                    jsonBody = payload
                    resolve()
                    return this
                },
            }
            const next = (err) => {
                nextErr = err
                resolve()
            }
            handler(req, res, next)
        })
        return { statusCode, jsonBody, nextErr }
    }

    test("queues valid PDF upload on BullMQ and returns 202 Accepted with jobId", async () => {
        const tmpFile = path.join(os.tmpdir(), `studeq-ctrl-ok-${Date.now()}.pdf`)
        await fs.promises.writeFile(tmpFile, buildRealPdfBuffer(["Thermodynamics Lecture"]))

        const jobRepo = makeFakeJobRepo()
        const enqueuePdfJob = jest.fn(async ({ jobId }) => ({ jobId }))
        const creditSvc = createCreditService({ cache: makeMemoryCache(), db: null })
        const ctrl = createWorkspaceCoreController({
            jobRepo,
            enqueuePdfJob,
            creditSvc,
            cache: makeMemoryCache(),
        })

        try {
            const { statusCode, jsonBody, nextErr } = await runHandler(ctrl.synthesizeCapture, {
                user: { id: 1, name: "Kanchan", email: "kanchan@studeq.app" },
                body: { sourceType: "PDF", title: "Thermodynamics", course: "Chemistry" },
                file: { path: tmpFile, originalname: "thermo.pdf", mimetype: "application/pdf" },
                creditReceipt: { dailyRemaining: 13 },
            })

            expect(nextErr).toBeNull()
            expect(statusCode).toBe(202)
            expect(jsonBody.data.status).toBe("queued")
            expect(jsonBody.data.jobId).toBeTruthy()
            expect(enqueuePdfJob).toHaveBeenCalledTimes(1)
            expect(await jobRepo.findByJobIdForUser(jsonBody.data.jobId, 1)).toMatchObject({
                status: "queued",
                title: "Thermodynamics",
            })
        } finally {
            if (fs.existsSync(tmpFile)) await fs.promises.unlink(tmpFile).catch(() => {})
        }
    })

    test("rejects spoofed non-PDF before queuing, refunds credits, and deletes temp file", async () => {
        const tmpFile = path.join(os.tmpdir(), `studeq-ctrl-fake-${Date.now()}.pdf`)
        await fs.promises.writeFile(tmpFile, Buffer.from("plain text pretending to be pdf"))

        const enqueuePdfJob = jest.fn()
        const creditSvc = { refund: jest.fn(async () => {}) }
        const ctrl = createWorkspaceCoreController({
            jobRepo: makeFakeJobRepo(),
            enqueuePdfJob,
            creditSvc,
            cache: makeMemoryCache(),
        })

        const { nextErr } = await runHandler(ctrl.synthesizeCapture, {
            user: { id: 1 },
            body: { sourceType: "PDF", title: "Fake", course: "Chemistry" },
            file: { path: tmpFile, originalname: "fake.pdf", mimetype: "application/pdf" },
            creditReceipt: { dailyRemaining: 13 },
        })

        expect(nextErr).toMatchObject({ statusCode: 400, code: "INVALID_PDF_MAGIC_BYTES" })
        expect(enqueuePdfJob).not.toHaveBeenCalled()
        expect(creditSvc.refund).toHaveBeenCalledTimes(1)
        expect(fs.existsSync(tmpFile)).toBe(false)
    })

    test("getSynthesisJobStatus prevents IDOR across users (returns 404 for another user)", async () => {
        const jobRepo = makeFakeJobRepo()
        await jobRepo.create({ jobId: "job-secret", userId: 42, sourceType: "PDF", title: "Private" })
        const ctrl = createWorkspaceCoreController({ jobRepo, cache: makeMemoryCache() })

        const { nextErr } = await runHandler(ctrl.getSynthesisJobStatus, {
            user: { id: 99 },
            params: { jobId: "job-secret" },
        })
        expect(nextErr).toMatchObject({ statusCode: 404 })
    })
})
