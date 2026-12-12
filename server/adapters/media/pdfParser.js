import { ApiError } from "../../utils/Async.js"

const DEFAULT_MAX_PDF_BYTES = Number(process.env.MAX_UPLOAD_SIZE_MB || 20) * 1024 * 1024
const DEFAULT_MAX_PDF_PAGES = Number(process.env.PDF_MAX_PAGES || 150)
const SPARSE_CHARS_PER_PAGE = Number(process.env.PDF_SPARSE_CHARS_PER_PAGE || 25)
const SPARSE_MIN_TOTAL_CHARS = Number(process.env.PDF_SPARSE_MIN_TOTAL_CHARS || 40)

const createCodedError = (statusCode, message, code) => {
    const err = new ApiError(statusCode, message)
    err.code = code
    return err
}

/**
 * Pure-JS minimal DOMMatrix polyfill for headless Node.js runtimes where
 * pdfjs-dist v5/v6 evaluates DOMMatrix at module import time without @napi-rs/canvas.
 */
class NodeDOMMatrix {
    constructor(init) {
        this.a = 1
        this.b = 0
        this.c = 0
        this.d = 1
        this.e = 0
        this.f = 0

        if (Array.isArray(init) || ArrayBuffer.isView(init)) {
            const vals = Array.from(init)
            if (vals.length === 6) {
                ;[this.a, this.b, this.c, this.d, this.e, this.f] = vals.map(Number)
            } else if (vals.length === 16) {
                this.a = Number(vals[0])
                this.b = Number(vals[1])
                this.c = Number(vals[4])
                this.d = Number(vals[5])
                this.e = Number(vals[12])
                this.f = Number(vals[13])
            }
        } else if (init && typeof init === "object") {
            this.a = Number(init.a ?? init.m11 ?? 1)
            this.b = Number(init.b ?? init.m12 ?? 0)
            this.c = Number(init.c ?? init.m21 ?? 0)
            this.d = Number(init.d ?? init.m22 ?? 1)
            this.e = Number(init.e ?? init.m41 ?? 0)
            this.f = Number(init.f ?? init.m42 ?? 0)
        }
    }

    get m11() { return this.a }
    set m11(v) { this.a = v }
    get m12() { return this.b }
    set m12(v) { this.b = v }
    get m21() { return this.c }
    set m21(v) { this.c = v }
    get m22() { return this.d }
    set m22(v) { this.d = v }
    get m41() { return this.e }
    set m41(v) { this.e = v }
    get m42() { return this.f }
    set m42(v) { this.f = v }
    get is2D() { return true }
    get isIdentity() {
        return this.a === 1 && this.b === 0 && this.c === 0 && this.d === 1 && this.e === 0 && this.f === 0
    }

    multiplySelf(other) {
        const m = other instanceof NodeDOMMatrix ? other : new NodeDOMMatrix(other)
        const a = this.a * m.a + this.c * m.b
        const b = this.b * m.a + this.d * m.b
        const c = this.a * m.c + this.c * m.d
        const d = this.b * m.c + this.d * m.d
        const e = this.a * m.e + this.c * m.f + this.e
        const f = this.b * m.e + this.d * m.f + this.f
        this.a = a
        this.b = b
        this.c = c
        this.d = d
        this.e = e
        this.f = f
        return this
    }

    preMultiplySelf(other) {
        const m = other instanceof NodeDOMMatrix ? new NodeDOMMatrix(other) : new NodeDOMMatrix(other)
        m.multiplySelf(this)
        this.a = m.a
        this.b = m.b
        this.c = m.c
        this.d = m.d
        this.e = m.e
        this.f = m.f
        return this
    }

    multiply(other) {
        return new NodeDOMMatrix(this).multiplySelf(other)
    }

    translateSelf(tx = 0, ty = 0) {
        return this.multiplySelf([1, 0, 0, 1, tx, ty])
    }

    translate(tx = 0, ty = 0) {
        return new NodeDOMMatrix(this).translateSelf(tx, ty)
    }

    scaleSelf(scaleX = 1, scaleY = scaleX) {
        return this.multiplySelf([scaleX, 0, 0, scaleY, 0, 0])
    }

    scale(scaleX = 1, scaleY = scaleX) {
        return new NodeDOMMatrix(this).scaleSelf(scaleX, scaleY)
    }

    invertSelf() {
        const det = this.a * this.d - this.b * this.c
        if (!det) {
            this.a = this.b = this.c = this.d = this.e = this.f = NaN
            return this
        }
        const a = this.d / det
        const b = -this.b / det
        const c = -this.c / det
        const d = this.a / det
        const e = (this.c * this.f - this.d * this.e) / det
        const f = (this.b * this.e - this.a * this.f) / det
        this.a = a
        this.b = b
        this.c = c
        this.d = d
        this.e = e
        this.f = f
        return this
    }

    inverse() {
        return new NodeDOMMatrix(this).invertSelf()
    }

    transformPoint(point = { x: 0, y: 0 }) {
        const x = Number(point.x || 0)
        const y = Number(point.y || 0)
        return {
            x: this.a * x + this.c * y + this.e,
            y: this.b * x + this.d * y + this.f,
            z: 0,
            w: 1,
        }
    }

    static fromMatrix(other) {
        return new NodeDOMMatrix(other)
    }
}

export const ensurePdfJsNodeGlobals = () => {
    if (typeof globalThis.DOMMatrix === "undefined") {
        globalThis.DOMMatrix = NodeDOMMatrix
    }
    if (typeof globalThis.Path2D === "undefined") {
        globalThis.Path2D = class NodePath2D {
            addPath() {}
            closePath() {}
            moveTo() {}
            lineTo() {}
            bezierCurveTo() {}
            quadraticCurveTo() {}
            arc() {}
            rect() {}
        }
    }
    if (typeof globalThis.ImageData === "undefined") {
        globalThis.ImageData = class NodeImageData {
            constructor(data, width, height) {
                this.data = data
                this.width = width
                this.height = height
            }
        }
    }
}

/**
 * Validates raw PDF bytes before invoking pdfjs-dist so empty, oversized,
 * or spoofed non-PDF files fail fast with structured ApiError codes.
 */
export const validatePdfBuffer = (buffer, { maxBytes = DEFAULT_MAX_PDF_BYTES } = {}) => {
    if (!buffer || !(buffer instanceof Uint8Array || Buffer.isBuffer(buffer))) {
        throw createCodedError(400, "A valid PDF file buffer is required.", "MISSING_PDF_BUFFER")
    }

    if (buffer.byteLength === 0) {
        throw createCodedError(400, "The uploaded PDF file is empty (0 bytes).", "EMPTY_PDF_FILE")
    }

    if (buffer.byteLength > maxBytes) {
        const maxMb = Math.round(maxBytes / (1024 * 1024))
        throw createCodedError(413, `PDF exceeds maximum allowed size of ${maxMb} MB.`, "PDF_TOO_LARGE")
    }

    const headSlice = Buffer.from(buffer.subarray(0, Math.min(1024, buffer.byteLength))).toString("latin1")
    if (!headSlice.includes("%PDF-")) {
        throw createCodedError(
            400,
            "Invalid PDF file. The uploaded file does not have a valid PDF signature.",
            "INVALID_PDF_MAGIC_BYTES"
        )
    }

    return true
}

const classifyPdfLoadError = (err) => {
    const name = String(err?.name || "")
    const msg = String(err?.message || "")

    if (name === "PasswordException" || /password/i.test(msg) || /encrypted/i.test(msg)) {
        return createCodedError(
            422,
            "This PDF is password-protected. Please unlock it and upload again.",
            "PASSWORD_PROTECTED_PDF"
        )
    }

    if (
        name === "InvalidPDFException" ||
        name === "FormatError" ||
        name === "MissingPDFException" ||
        /invalid pdf|corrupt|xref|trailer|startxref/i.test(msg)
    ) {
        return createCodedError(
            422,
            "The uploaded PDF appears to be corrupted or unreadable.",
            "CORRUPTED_PDF"
        )
    }

    return createCodedError(422, `Could not parse PDF document: ${msg || "unknown error"}`, "PDF_PARSE_FAILED")
}

/**
 * Extracts text pages and metadata from a validated PDF buffer.
 * Detects sparse/scanned PDFs so the PDF pipeline can trigger auto-OCR cleanly.
 */
export const extractPdfDocument = async (
    buffer,
    { pdfjs = null, maxBytes = DEFAULT_MAX_PDF_BYTES, maxPages = DEFAULT_MAX_PDF_PAGES } = {}
) => {
    validatePdfBuffer(buffer, { maxBytes })
    ensurePdfJsNodeGlobals()

    const pdfjsLib = pdfjs || (await import("pdfjs-dist/legacy/build/pdf.mjs"))
    const data =
        buffer instanceof Uint8Array && !Buffer.isBuffer(buffer)
            ? new Uint8Array(buffer)
            : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)

    let pdfDoc
    try {
        const loadingTask = pdfjsLib.getDocument({
            data,
            verbosity: 0,
            useSystemFonts: true,
            disableFontFace: true,
            isEvalSupported: false,
        })
        pdfDoc = await loadingTask.promise
    } catch (err) {
        throw classifyPdfLoadError(err)
    }

    const numPages = Number(pdfDoc?.numPages || 0)
    if (numPages <= 0) {
        await pdfDoc.destroy?.()
        throw createCodedError(422, "This PDF contains no readable pages.", "EMPTY_PDF_PAGES")
    }

    if (numPages > maxPages) {
        await pdfDoc.destroy?.()
        throw createCodedError(
            422,
            `This PDF has ${numPages} pages, which exceeds the ${maxPages}-page limit.`,
            "PDF_PAGE_LIMIT_EXCEEDED"
        )
    }

    const pages = []
    let totalChars = 0

    try {
        for (let pageNumber = 1; pageNumber <= numPages; pageNumber++) {
            const page = await pdfDoc.getPage(pageNumber)
            const content = await page.getTextContent()
            const text = (content?.items || [])
                .map((item) => item?.str || "")
                .join(" ")
                .replace(/\s+/g, " ")
                .trim()
            page.cleanup?.()
            if (text) {
                totalChars += text.length
                pages.push({ pageNumber, text })
            }
        }
    } finally {
        await pdfDoc.destroy?.()
    }

    const avgCharsPerPage = numPages > 0 ? totalChars / numPages : 0
    const isScanned = totalChars < SPARSE_MIN_TOTAL_CHARS || avgCharsPerPage < SPARSE_CHARS_PER_PAGE

    return {
        pages,
        numPages,
        totalChars,
        isScanned,
    }
}

/**
 * Backwards-compatible helper returning extracted page array.
 */
export const extractPagesFromPdfBuffer = async (buffer, opts = {}) => {
    const doc = await extractPdfDocument(buffer, opts)
    return doc.pages
}
