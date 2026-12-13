import fs from "fs"
import os from "os"
import path from "path"
import { jest } from "@jest/globals"
import {
    detectAudioFormat,
    validateAudioBuffer,
    transcribeAudioBuffer,
} from "../adapters/media/audioTranscriber.js"
import { createAudioPipeline } from "../services/pipelines/audio.pipeline.js"

const makeWavBuffer = () => {
    const b = Buffer.alloc(64)
    b.write("RIFF", 0)
    b.write("WAVE", 8)
    return b
}
const makeMp3Buffer = () => Buffer.concat([Buffer.from("ID3"), Buffer.alloc(32)])
const makeOggBuffer = () => Buffer.concat([Buffer.from("OggS"), Buffer.alloc(32)])
const makeWebmBuffer = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(32)])
const makeM4aBuffer = () => {
    const b = Buffer.alloc(32)
    b.write("ftyp", 4)
    return b
}
const makeFlacBuffer = () => Buffer.concat([Buffer.from("fLaC"), Buffer.alloc(32)])

describe("1. audioTranscriber adapter (magic bytes, limits, Whisper transcription)", () => {
    test("detects WAV, MP3, OGG, WebM, M4A, and FLAC magic bytes", () => {
        expect(detectAudioFormat(makeWavBuffer())?.format).toBe("wav")
        expect(detectAudioFormat(makeMp3Buffer())?.format).toBe("mp3")
        expect(detectAudioFormat(makeOggBuffer())?.format).toBe("ogg")
        expect(detectAudioFormat(makeWebmBuffer())?.format).toBe("webm")
        expect(detectAudioFormat(makeM4aBuffer())?.format).toBe("m4a")
        expect(detectAudioFormat(makeFlacBuffer())?.format).toBe("flac")
    })

    test("rejects 0-byte, oversized, and spoofed audio files with strict error codes", () => {
        expect(() => validateAudioBuffer(Buffer.alloc(0), { filename: "empty.wav" })).toThrow(
            expect.objectContaining({ statusCode: 400, code: "EMPTY_AUDIO_FILE" })
        )
        expect(() =>
            validateAudioBuffer(makeWavBuffer(), { filename: "huge.wav", maxBytes: 16 })
        ).toThrow(expect.objectContaining({ statusCode: 413, code: "AUDIO_TOO_LARGE" }))
        expect(() =>
            validateAudioBuffer(Buffer.from("NOT_AUDIO_DATA_12345"), { filename: "fake.mp3" })
        ).toThrow(expect.objectContaining({ statusCode: 400, code: "INVALID_AUDIO_FORMAT" }))
    })

    test("throws 503 AUDIO_TRANSCRIPTION_UNAVAILABLE when no Groq keys exist", async () => {
        await expect(
            transcribeAudioBuffer(makeWebmBuffer(), { filename: "rec.webm", apiKeys: [] })
        ).rejects.toMatchObject({ statusCode: 503, code: "AUDIO_TRANSCRIPTION_UNAVAILABLE" })
    })

    test("rotates Groq keys on failure and returns structured Whisper transcript", async () => {
        const failClient = {
            audio: { transcriptions: { create: jest.fn().mockRejectedValue(new Error("rate_limit")) } },
        }
        const okClient = {
            audio: {
                transcriptions: {
                    create: jest.fn().mockResolvedValue({
                        text: "Thermodynamics first law states that energy is conserved in an isolated system.",
                        duration: 42.4,
                        language: "english",
                        segments: [
                            { start: 0, text: "Thermodynamics first law states that energy is conserved." },
                            { start: 21, text: "Delta U equals Q minus W for closed systems." },
                        ],
                    }),
                },
            },
        }

        const factory = jest
            .fn()
            .mockReturnValueOnce(failClient)
            .mockReturnValueOnce(okClient)

        const res = await transcribeAudioBuffer(makeWebmBuffer(), {
            filename: "lecture.webm",
            apiKeys: ["k1", "k2"],
            clientFactory: factory,
        })

        expect(factory).toHaveBeenCalledTimes(2)
        expect(res.keySlot).toBe(1)
        expect(res.durationSec).toBe(42)
        expect(res.segments).toHaveLength(2)
        expect(res.format).toBe("webm")
    })

    test("throws 422 AUDIO_TRANSCRIPT_EMPTY when Whisper returns silence", async () => {
        const silentClient = {
            audio: { transcriptions: { create: jest.fn().mockResolvedValue({ text: "uh" }) } },
        }
        await expect(
            transcribeAudioBuffer(makeWavBuffer(), {
                filename: "silent.wav",
                apiKeys: ["k1"],
                clientFactory: () => silentClient,
            })
        ).rejects.toMatchObject({ statusCode: 422, code: "AUDIO_TRANSCRIPT_EMPTY" })
    })
})

describe("2. Dedicated Audio Rec Synthesis Pipeline", () => {
    test("transcribes disk-stored audio, emits stages, saves note, and deletes temp file", async () => {
        const tmpFile = path.join(os.tmpdir(), `studeq-audio-${Date.now()}.webm`)
        await fs.promises.writeFile(tmpFile, makeWebmBuffer())

        const stages = []
        const mockTranscriber = jest.fn().mockResolvedValue({
            text: "Mitochondria generate ATP via oxidative phosphorylation across the inner membrane.",
            segments: [
                { startSec: 0, text: "Mitochondria generate ATP via oxidative phosphorylation." },
            ],
            durationSec: 30,
            language: "en",
            format: "webm",
            model: "whisper-large-v3-turbo",
        })
        const mockLlm = {
            complete: jest.fn().mockResolvedValue({
                data: {
                    title: "Cellular Respiration",
                    summary: "How mitochondria synthesize ATP.",
                    cues: ["Where does oxidative phosphorylation happen?"],
                    sections: [{ heading: "ATP Synthase", body: "At [00:00], proton gradient drives ATP.", highlight: "ATP" }],
                    keyTakeaway: "Proton gradients power ATP synthesis.",
                    mindMap: { center: "ATP", nodes: [] },
                },
                model: "openai/gpt-oss-120b",
                keySlot: 0,
                latencyMs: 250,
            }),
        }
        const mockNoteRepo = { create: jest.fn().mockImplementation(async (doc) => ({ id: "note-aud-1", ...doc })) }
        const mockCache = { delByPrefix: jest.fn().mockResolvedValue(true) }
        const mockXp = jest.fn().mockResolvedValue(true)

        const pipeline = createAudioPipeline({
            llm: mockLlm,
            noteRepo: mockNoteRepo,
            cache: mockCache,
            transcriber: mockTranscriber,
            xpGranter: mockXp,
        })

        const result = await pipeline.run({
            userId: 9,
            course: "Biology",
            filePath: tmpFile,
            originalFilename: "bio-lecture.webm",
            onProgress: (p) => stages.push(p.stage),
        })

        expect(stages).toEqual([
            "validating_audio",
            "transcribing_audio",
            "synthesizing_notes",
            "saving_note",
            "completed",
        ])
        expect(result.note.sourceType).toBe("Audio Rec")
        expect(result.stats.format).toBe("webm")
        expect(fs.existsSync(tmpFile)).toBe(false)
    })
})
