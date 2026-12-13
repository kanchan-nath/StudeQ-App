import { jest } from "@jest/globals"
import {
    MIN_PASTE_CHARS,
    MAX_PASTE_CHARS,
    sanitizePastedText,
    buildBalancedPasteContext,
    createPastePipeline,
} from "../services/pipelines/paste.pipeline.js"

describe("1. Paste pipeline sanitization & validation", () => {
    test("sanitizePastedText strips HTML tags, scripts, and control characters", () => {
        const dirty = "<p>Newton's <b>Second Law</b>: F = ma\u0000\u0007</p><style>body{}</style>"
        const clean = sanitizePastedText(dirty)
        expect(clean).toBe("Newton's Second Law : F = ma")
    })

    test("rejects empty, too-short, and too-long paste inputs with strict error codes", async () => {
        const pipeline = createPastePipeline({
            llm: { complete: jest.fn() },
            noteRepo: { create: jest.fn() },
            cache: { delByPrefix: jest.fn() },
            xpGranter: jest.fn(),
        })

        await expect(pipeline.run({ userId: 1, rawText: "   " })).rejects.toMatchObject({
            statusCode: 400,
            code: "PASTE_TEXT_EMPTY",
        })

        await expect(
            pipeline.run({ userId: 1, rawText: "a".repeat(MIN_PASTE_CHARS - 1) })
        ).rejects.toMatchObject({
            statusCode: 400,
            code: "PASTE_TEXT_TOO_SHORT",
        })

        await expect(
            pipeline.run({ userId: 1, rawText: "a".repeat(MAX_PASTE_CHARS + 1) })
        ).rejects.toMatchObject({
            statusCode: 413,
            code: "PASTE_TEXT_TOO_LONG",
        })
    })

    test("buildBalancedPasteContext preserves head, middle, and tail on long notes", () => {
        const longText = "START_BLOCK " + "x".repeat(5000) + " END_BLOCK"
        const ctx = buildBalancedPasteContext(longText, 1200)
        expect(ctx.length).toBeLessThanOrEqual(1200)
        expect(ctx).toContain("START_BLOCK")
        expect(ctx).toContain("[...middle section omitted...]")
        expect(ctx).toContain("END_BLOCK")
    })
})

describe("2. Dedicated Paste Synthesis Pipeline", () => {
    test("synthesizes pasted text synchronously, saves Paste note, and tolerates cache/XP errors", async () => {
        const mockLlm = {
            complete: jest.fn().mockResolvedValue({
                data: {
                    title: "CAP Theorem",
                    summary: "Trade-off between consistency, availability, and partition tolerance.",
                    cues: ["What does P stand for in CAP?"],
                    sections: [
                        { heading: "Partition Tolerance", body: "Networks can drop packets.", highlight: "CP vs AP" },
                    ],
                    keyTakeaway: "Under a network partition, choose consistency or availability.",
                    mindMap: { center: "CAP Theorem", nodes: [] },
                },
                model: "openai/gpt-oss-120b",
                keySlot: 0,
                latencyMs: 190,
            }),
        }
        const mockNoteRepo = {
            create: jest.fn().mockImplementation(async (doc) => ({ id: "note-paste-1", ...doc })),
        }
        const mockCache = { delByPrefix: jest.fn().mockRejectedValue(new Error("cache offline")) }
        const mockXp = jest.fn().mockRejectedValue(new Error("xp offline"))

        const pipeline = createPastePipeline({
            llm: mockLlm,
            noteRepo: mockNoteRepo,
            cache: mockCache,
            xpGranter: mockXp,
        })

        const result = await pipeline.run({
            userId: 4,
            course: "Distributed Systems",
            rawText: "In distributed data stores, the CAP theorem states that a system can guarantee at most two of Consistency, Availability, and Partition tolerance.",
        })

        expect(result.note.sourceType).toBe("Paste")
        expect(result.note.title).toBe("CAP Theorem")
        expect(result.stats.wordCount).toBeGreaterThan(15)
        expect(mockLlm.complete).toHaveBeenCalledTimes(1)
    })
})
