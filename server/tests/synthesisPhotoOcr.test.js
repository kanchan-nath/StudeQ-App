import { jest } from "@jest/globals"
import fs from "fs"
import os from "os"
import path from "path"

process.env.NODE_ENV = "test"

const {
    validateImageBuffer,
    extractTextFromImages,
} = await import("../adapters/media/ocrEngine.js")
const {
    createPhotoOcrPipeline,
    buildBalancedOcrContext,
} = await import("../services/pipelines/photoOcr.pipeline.js")

const makePngBuffer = (extra = 32) =>
    Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]), Buffer.alloc(extra)])

const makeJpegBuffer = (extra = 32) =>
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]), Buffer.alloc(extra)])

const makeWebpBuffer = (extra = 32) =>
    Buffer.concat([Buffer.from("RIFF\x24\x00\x00\x00WEBP", "latin1"), Buffer.alloc(extra)])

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

describe("1. ocrEngine adapter (magic bytes, limits, multi-image OCR)", () => {
    test("accepts valid JPEG, PNG, and WebP buffers", () => {
        expect(validateImageBuffer(makeJpegBuffer())).toMatchObject({ format: "jpeg" })
        expect(validateImageBuffer(makePngBuffer())).toMatchObject({ format: "png" })
        expect(validateImageBuffer(makeWebpBuffer())).toMatchObject({ format: "webp" })
    })

    test("rejects 0-byte image with 400 EMPTY_IMAGE_FILE", () => {
        expect(() => validateImageBuffer(Buffer.alloc(0), { filename: "blank.png" })).toThrow(/empty/i)
        try {
            validateImageBuffer(Buffer.alloc(0))
        } catch (err) {
            expect(err.statusCode).toBe(400)
            expect(err.code).toBe("EMPTY_IMAGE_FILE")
        }
    })

    test("rejects spoofed non-image file with 400 INVALID_IMAGE_MAGIC_BYTES", () => {
        try {
            validateImageBuffer(Buffer.from("not-an-image-payload-123456"), { filename: "fake.jpg" })
            throw new Error("Should have failed")
        } catch (err) {
            expect(err.statusCode).toBe(400)
            expect(err.code).toBe("INVALID_IMAGE_MAGIC_BYTES")
        }
    })

    test("rejects oversized image with 413 IMAGE_TOO_LARGE", () => {
        try {
            validateImageBuffer(makePngBuffer(100), { maxBytes: 20, filename: "huge.png" })
            throw new Error("Should have failed")
        } catch (err) {
            expect(err.statusCode).toBe(413)
            expect(err.code).toBe("IMAGE_TOO_LARGE")
        }
    })

    test("rejects more than 5 photos with 400 MAX_IMAGES_EXCEEDED", async () => {
        const sixPhotos = Array.from({ length: 6 }, (_, i) => ({
            buffer: makePngBuffer(),
            filename: `p${i + 1}.png`,
        }))
        await expect(extractTextFromImages(sixPhotos)).rejects.toMatchObject({
            statusCode: 400,
            code: "MAX_IMAGES_EXCEEDED",
        })
    })

    test("throws 422 OCR_EMPTY_TEXT when OCR detects no readable text", async () => {
        const mockTesseract = { recognize: jest.fn(async () => ({ data: { text: "   " } })) }
        await expect(
            extractTextFromImages([{ buffer: makePngBuffer(), filename: "blurry.png" }], {
                tesseract: mockTesseract,
            })
        ).rejects.toMatchObject({
            statusCode: 422,
            code: "OCR_EMPTY_TEXT",
        })
    })
})

describe("2. Dedicated Photo OCR Pipeline (multi-image, stages, temp cleanup)", () => {
    test("processes 2 disk-stored photos end-to-end, emits stages, saves note, and deletes temp files", async () => {
        const tmp1 = path.join(os.tmpdir(), `studeq-ocr-1-${Date.now()}.png`)
        const tmp2 = path.join(os.tmpdir(), `studeq-ocr-2-${Date.now()}.jpg`)
        await fs.promises.writeFile(tmp1, makePngBuffer())
        await fs.promises.writeFile(tmp2, makeJpegBuffer())

        const mockOcr = jest.fn(async (items, { onImageProgress }) => {
            await onImageProgress?.({ imageIndex: 1, totalImages: 2 })
            await onImageProgress?.({ imageIndex: 2, totalImages: 2 })
            return {
                images: [
                    { imageIndex: 1, filename: "board1.png", text: "Krebs Cycle takes place in mitochondrial matrix." },
                    { imageIndex: 2, filename: "board2.jpg", text: "Each turn produces 3 NADH, 1 FADH2, and 1 GTP." },
                ],
                imageCount: 2,
                totalChars: 96,
            }
        })

        const mockLlm = {
            complete: jest.fn(async ({ untrustedContext }) => {
                expect(untrustedContext).toContain("[Photo 1: board1.png]")
                expect(untrustedContext).toContain("[Photo 2: board2.jpg]")
                return {
                    model: "openai/gpt-oss-120b",
                    keySlot: 0,
                    latencyMs: 90,
                    data: {
                        title: "Krebs Cycle Whiteboard Notes",
                        summary: "Mitochondrial matrix reactions and ATP yield.",
                        cues: ["Where does the Krebs cycle occur?"],
                        sections: [
                            { heading: "Yield per Turn", body: "Produces 3 NADH, 1 FADH2, 1 GTP [Photo 2].", highlight: "3 NADH" },
                        ],
                        keyTakeaway: "Krebs cycle feeds high-energy electrons into the ETC.",
                        mindMap: { center: "Krebs Cycle", nodes: [] },
                    },
                }
            }),
        }

        const stages = []
        const noteRepo = makeFakeNoteRepo()
        const cache = { delByPrefix: jest.fn(async () => 1) }
        const xpGranter = jest.fn(async () => {})

        const pipeline = createPhotoOcrPipeline({
            llm: mockLlm,
            noteRepo,
            cache,
            ocrExtractor: mockOcr,
            xpGranter,
        })

        try {
            const out = await pipeline.run({
                userId: 12,
                title: "Bio Lecture Board",
                course: "Biology",
                files: [
                    { filePath: tmp1, originalFilename: "board1.png" },
                    { filePath: tmp2, originalFilename: "board2.jpg" },
                ],
                onProgress: ({ stage, progress }) => stages.push({ stage, progress }),
            })

            expect(out.note.sourceType).toBe("Photo OCR")
            expect(out.note.title).toBe("Krebs Cycle Whiteboard Notes")
            expect(out.stats).toMatchObject({ imageCount: 2, imagesProcessed: 2 })
            expect(stages.map((s) => s.stage)).toContain("validating_images")
            expect(stages.map((s) => s.stage)).toContain("extracting_ocr")
            expect(stages.map((s) => s.stage)).toContain("synthesizing_notes")
            expect(stages.map((s) => s.stage)).toContain("completed")
            expect(xpGranter).toHaveBeenCalledWith(12, "CHAT_SESSION")
            expect(fs.existsSync(tmp1)).toBe(false)
            expect(fs.existsSync(tmp2)).toBe(false)
        } finally {
            for (const p of [tmp1, tmp2]) {
                if (fs.existsSync(p)) await fs.promises.unlink(p).catch(() => {})
            }
        }
    })

    test("buildBalancedOcrContext distributes budget across all 5 photos", () => {
        const imgs = Array.from({ length: 5 }, (_, i) => ({
            imageIndex: i + 1,
            filename: `p${i + 1}.jpg`,
            text: `PHOTO_${i + 1}_HEADER ` + "a".repeat(4000),
        }))
        const ctx = buildBalancedOcrContext(imgs, 3000)
        expect(ctx.length).toBeLessThanOrEqual(3000)
        expect(ctx).toContain("[Photo 1: p1.jpg]")
        expect(ctx).toContain("[Photo 5: p5.jpg]")
    })
})
