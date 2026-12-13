import { jest } from "@jest/globals"
import {
    MAX_TOPIC_CHARS,
    MAX_TOPIC_FOCUS_CHARS,
    createTopicPipeline,
} from "../services/pipelines/topic.pipeline.js"

describe("1. Topic pipeline validation", () => {
    const pipeline = createTopicPipeline({
        llm: { complete: jest.fn() },
        noteRepo: { create: jest.fn() },
        cache: { delByPrefix: jest.fn() },
        xpGranter: jest.fn(),
    })

    test("rejects empty, too-short, and too-long topics", async () => {
        await expect(pipeline.run({ userId: 1, topic: "   " })).rejects.toMatchObject({
            statusCode: 400,
            code: "TOPIC_EMPTY",
        })
        await expect(pipeline.run({ userId: 1, topic: "AI" })).rejects.toMatchObject({
            statusCode: 400,
            code: "TOPIC_TOO_SHORT",
        })
        await expect(
            pipeline.run({ userId: 1, topic: "T".repeat(MAX_TOPIC_CHARS + 1) })
        ).rejects.toMatchObject({
            statusCode: 400,
            code: "TOPIC_TOO_LONG",
        })
    })

    test("rejects invalid depth and overly long focus notes", async () => {
        await expect(
            pipeline.run({ userId: 1, topic: "Quantum Tunneling", depth: "phd-ultra" })
        ).rejects.toMatchObject({
            statusCode: 400,
            code: "INVALID_TOPIC_DEPTH",
        })

        await expect(
            pipeline.run({
                userId: 1,
                topic: "Quantum Tunneling",
                depth: "exam-deep",
                focusNotes: "f".repeat(MAX_TOPIC_FOCUS_CHARS + 1),
            })
        ).rejects.toMatchObject({
            statusCode: 400,
            code: "TOPIC_FOCUS_TOO_LONG",
        })
    })
})

describe("2. Dedicated Topic Synthesis Pipeline", () => {
    test("generates exam-deep topic notes synchronously and persists Topic sourceType", async () => {
        const mockLlm = {
            complete: jest.fn().mockResolvedValue({
                data: {
                    title: "Dijkstra's Shortest Path Algorithm",
                    summary: "Greedy graph algorithm for non-negative weighted shortest paths.",
                    cues: ["Why does Dijkstra fail with negative edge weights?"],
                    sections: [
                        {
                            heading: "Priority Queue Relaxation",
                            body: "Pop minimum distance vertex u and relax outgoing edges (u, v).",
                            highlight: "O((V + E) log V)",
                        },
                    ],
                    keyTakeaway: "Requires non-negative edge weights to guarantee greedy optimality.",
                    mindMap: { center: "Dijkstra", nodes: [] },
                },
                model: "openai/gpt-oss-120b",
                keySlot: 0,
                latencyMs: 210,
            }),
        }
        const mockNoteRepo = {
            create: jest.fn().mockImplementation(async (doc) => ({ id: "note-topic-1", ...doc })),
        }
        const mockCache = { delByPrefix: jest.fn().mockResolvedValue(true) }
        const mockXp = jest.fn().mockResolvedValue(true)

        const pipeline = createTopicPipeline({
            llm: mockLlm,
            noteRepo: mockNoteRepo,
            cache: mockCache,
            xpGranter: mockXp,
        })

        const result = await pipeline.run({
            userId: 12,
            course: "Algorithms",
            topic: "Dijkstra's Algorithm",
            depth: "exam-deep",
            focusNotes: "Include complexity analysis with binary heap vs Fibonacci heap",
        })

        expect(result.note.sourceType).toBe("Topic")
        expect(result.stats).toEqual({
            topic: "Dijkstra's Algorithm",
            depth: "exam-deep",
            hasFocusNotes: true,
        })
        expect(mockLlm.complete).toHaveBeenCalledWith(
            expect.objectContaining({
                userPrompt: expect.stringContaining("exam-deep"),
            })
        )
        expect(mockXp).toHaveBeenCalledWith(12, "CHAT_SESSION")
    })
})
