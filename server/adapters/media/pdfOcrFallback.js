import fs from "fs"
import os from "os"
import path from "path"
import crypto from "crypto"
import { execFile } from "child_process"
import { promisify } from "util"
import { extractTextFromImageBuffer } from "./ocrEngine.js"
import logger from "../../logger/index.js"

const execFileAsync = promisify(execFile)

export const DEFAULT_PDF_OCR_MAX_PAGES = Number(process.env.PDF_OCR_MAX_PAGES || 10)

const renderPdfPagesWithBinary = async ({ pdfPath, pageLimit, outputDir, execFileFn = execFileAsync }) => {
    const outputPattern = path.join(outputDir, "page-%03d.png")

    // Prefer Ghostscript (gs) or ImageMagick (magick/convert) via safe execFile (no shell injection)
    const candidates = [
        {
            cmd: "gs",
            args: [
                "-dSAFER",
                "-dBATCH",
                "-dNOPAUSE",
                "-sDEVICE=png16m",
                "-r150",
                "-dFirstPage=1",
                `-dLastPage=${pageLimit}`,
                `-sOutputFile=${outputPattern}`,
                pdfPath,
            ],
        },
        {
            cmd: "magick",
            args: ["-density", "150", `${pdfPath}[0-${Math.max(0, pageLimit - 1)}]`, "-quality", "85", outputPattern],
        },
        {
            cmd: "convert",
            args: ["-density", "150", `${pdfPath}[0-${Math.max(0, pageLimit - 1)}]`, "-quality", "85", outputPattern],
        },
    ]

    let lastErr = null
    for (const candidate of candidates) {
        try {
            await execFileFn(candidate.cmd, candidate.args, { timeout: 60_000 })
            const files = (await fs.promises.readdir(outputDir))
                .filter((f) => f.endsWith(".png"))
                .sort()
                .map((f) => path.join(outputDir, f))
            if (files.length > 0) {
                return files
            }
        } catch (err) {
            lastErr = err
        }
    }

    throw new Error(`Scanned PDF renderer unavailable: ${lastErr?.message || "no renderer produced page images"}`)
}

/**
 * Renders up to `maxPages` (default 10) of a scanned PDF to images and runs OCR
 * via the isolated ocrEngine adapter. Cleans up all temporary files in finally.
 */
export const extractOcrPagesFromScannedPdf = async (
    buffer,
    {
        numPages = 1,
        maxPages = DEFAULT_PDF_OCR_MAX_PAGES,
        ocrExtractor = extractTextFromImageBuffer,
        renderPagesFn = renderPdfPagesWithBinary,
        onPageProgress = null,
    } = {}
) => {
    const pagesToProcess = Math.max(1, Math.min(Number(numPages) || 1, maxPages))
    const ocrTruncated = Number(numPages) > maxPages

    const workDir = path.join(os.tmpdir(), `studeq-pdf-ocr-${crypto.randomBytes(8).toString("hex")}`)
    const tempPdfPath = path.join(workDir, "source.pdf")

    await fs.promises.mkdir(workDir, { recursive: true })

    try {
        await fs.promises.writeFile(tempPdfPath, buffer)
        const imageFiles = await renderPagesFn({
            pdfPath: tempPdfPath,
            pageLimit: pagesToProcess,
            outputDir: workDir,
        })

        const pages = []
        for (let i = 0; i < imageFiles.length; i++) {
            const pageNumber = i + 1
            const imgBuffer = await fs.promises.readFile(imageFiles[i])
            const text = String((await ocrExtractor(imgBuffer)) || "")
                .replace(/\s+/g, " ")
                .trim()
            if (text) {
                pages.push({ pageNumber, text })
            }
            if (typeof onPageProgress === "function") {
                await onPageProgress({ pageNumber, totalOcrPages: imageFiles.length })
            }
        }

        return {
            pages,
            ocrApplied: true,
            ocrPagesProcessed: imageFiles.length,
            ocrTruncated,
            maxPages,
        }
    } catch (err) {
        logger.error("Scanned PDF OCR failed:", err.message)
        throw err
    } finally {
        await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {})
    }
}
