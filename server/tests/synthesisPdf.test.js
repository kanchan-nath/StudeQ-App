import { jest } from "@jest/globals"
import fs from "fs"
import os from "os"
import path from "path"

process.env.NODE_ENV = "test"

const { createSynthesisService } = await import("../services/synthesisService.js")
const { createWorkspaceCoreController } = await import("../controllers/workspaceCore.controller.js")
const { createCreditService } = await import("../services/creditService.js")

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

describe("PDF Capture Synthesis (disk-backed multer upload & buffer extraction)", () => {
    test("synthesisService extracts text from disk-stored PDF (file.path without file.buffer) and cleans up temp file", async () => {
        const tmpFile = path.join(os.tmpdir(), `studeq-test-${Date.now()}.pdf`)
        const fakePdfBytes = Buffer.from("%PDF-1.4\nSample Organic Chemistry Lecture Content")
        await fs.promises.writeFile(tmpFile, fakePdfBytes)

        const pdfExtractor = jest.fn(async (buf) => {
            expect(Buffer.isBuffer(buf)).toBe(true)
            expect(buf.equals(fakePdfBytes)).toBe(true)
            return [{ pageNumber: 1, text: "E1 vs E2 elimination kinetics and Zaitsev product" }]
        })

        const mockLlm = {
            complete: jest.fn(async ({ untrustedContext }) => {
                expect(untrustedContext).toContain("E1 vs E2 elimination kinetics")
                return {
                    model: "llama-3.3-70b-versatile",
                    keySlot: 0,
                    latencyMs: 80,
                    data: {
                        title: "E1 vs E2 Elimination",
                        summary: "Comparison of unimolecular and bimolecular elimination.",
                        cues: ["What favors E2?"],
                        sections: [
                            { heading: "Elimination", body: "Strong bases drive E2.", highlight: "Zaitsev product" },
                        ],
                        keyTakeaway: "E2 requires anti-periplanar geometry.",
                        mindMap: { center: "Elimination", nodes: [] },
                    },
                }
            }),
        }

        const cache = makeMemoryCache()
        const noteRepo = makeFakeNoteRepo()
        const synthesisSvc = createSynthesisService({
            llm: mockLlm,
            noteRepo,
            cache,
            pdfExtractor,
        })

        try {
            const result = await synthesisSvc.synthesizeToNote({
                userId: 1,
                sourceType: "PDF",
                title: "E1 vs E2 Elimination",
                rawText: "",
                course: "Organic Chemistry II",
                file: {
                    path: tmpFile,
                    originalname: "Elimination_Notes.pdf",
                    mimetype: "application/pdf",
                },
            })

            expect(pdfExtractor).toHaveBeenCalledTimes(1)
            expect(result.note.title).toBe("E1 vs E2 Elimination")
            expect(result.note.content).toContain("[Page 1] E1 vs E2 elimination kinetics")
            expect(fs.existsSync(tmpFile)).toBe(false)
        } finally {
            if (fs.existsSync(tmpFile)) {
                await fs.promises.unlink(tmpFile).catch(() => {})
            }
        }
    })

    test("synthesizeCapture controller forwards disk-backed req.file to synthesisService and returns 201", async () => {
        const tmpFile = path.join(os.tmpdir(), `studeq-ctrl-${Date.now()}.pdf`)
        await fs.promises.writeFile(tmpFile, Buffer.from("%PDF-1.4\nThermodynamics"))

        const pdfExtractor = jest.fn(async () => [
            { pageNumber: 1, text: "Thermodynamics first law and enthalpy change" },
        ])
        const mockLlm = {
            complete: jest.fn(async ({ untrustedContext }) => {
                expect(untrustedContext).toContain("Thermodynamics first law")
                return {
                    model: "llama-3.3-70b-versatile",
                    keySlot: 0,
                    latencyMs: 95,
                    data: {
                        title: "Thermodynamics Ch. 3",
                        summary: "First law of thermodynamics overview.",
                        cues: ["Define enthalpy"],
                        sections: [
                            { heading: "First Law", body: "Energy is conserved.", highlight: "enthalpy change" },
                        ],
                        keyTakeaway: "Delta U = q + w.",
                        mindMap: { center: "Thermodynamics", nodes: [] },
                    },
                }
            }),
        }

        const cache = makeMemoryCache()
        const noteRepo = makeFakeNoteRepo()
        const creditSvc = createCreditService({ cache, db: null })
        const synthesisSvc = createSynthesisService({ llm: mockLlm, noteRepo, cache, pdfExtractor })
        const coreCtrl = createWorkspaceCoreController({ synthesisSvc, creditSvc, cache })

        const req = {
            user: { id: 1, name: "Kanchan", email: "kanchan@studeq.app", planId: "free", bonusCredits: 0 },
            body: {
                sourceType: "PDF",
                title: "Thermodynamics Ch. 3",
                course: "Chemistry",
            },
            file: {
                path: tmpFile,
                originalname: "thermo_ch3.pdf",
                mimetype: "application/pdf",
            },
            creditReceipt: { dailyRemaining: 13 },
        }

        let statusCode = null
        let jsonBody = null
        let resolveDone
        const done = new Promise((resolve) => {
            resolveDone = resolve
        })
        const res = {
            status(code) {
                statusCode = code
                return this
            },
            json(payload) {
                jsonBody = payload
                resolveDone()
                return this
            },
        }
        const next = jest.fn(() => resolveDone())

        try {
            coreCtrl.synthesizeCapture(req, res, next)
            await done
            expect(next).not.toHaveBeenCalled()
            expect(statusCode).toBe(201)
            expect(pdfExtractor).toHaveBeenCalledTimes(1)
            expect(jsonBody.data.note.title).toBe("Thermodynamics Ch. 3")
            expect(fs.existsSync(tmpFile)).toBe(false)
        } finally {
            if (fs.existsSync(tmpFile)) {
                await fs.promises.unlink(tmpFile).catch(() => {})
            }
        }
    })
})
