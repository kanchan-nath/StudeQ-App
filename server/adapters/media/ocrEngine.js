import Tesseract from "tesseract.js"
import { ApiError } from "../../utils/Async.js"
import logger from "../../logger/index.js"

export const DEFAULT_MAX_IMAGE_BYTES = Number(process.env.MAX_IMAGE_OCR_BYTES || 10 * 1024 * 1024)
export const DEFAULT_MAX_OCR_IMAGES = Number(process.env.MAX_OCR_IMAGES || 5)
export const MIN_OCR_MEANINGFUL_CHARS = 15

const createCodedError = (statusCode, message, code) => {
    const err = new ApiError(statusCode, message)
    err.code = code
    return err
}

/**
 * Inspects real magic bytes for JPEG, PNG, and WebP containers.
 * Rejects spoofed file extensions and empty/oversized uploads fail-fast.
 */
export const detectImageFormat = (buf) => {
    if (!buf || buf.length < 12) return null
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg"
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
    ) {
        return "png"
    }
    // WebP: RIFF....WEBP
    if (
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "webp"
    }
    return null
}

export const validateImageBuffer = (
    buffer,
    { maxBytes = DEFAULT_MAX_IMAGE_BYTES, filename = "photo" } = {}
) => {
    if (!buffer || !(Buffer.isBuffer(buffer) || buffer instanceof Uint8Array)) {
        throw createCodedError(400, `Image "${filename}" is missing or unreadable.`, "MISSING_IMAGE_BUFFER")
    }
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
    if (buf.length === 0) {
        throw createCodedError(400, `Image "${filename}" is empty (0 bytes).`, "EMPTY_IMAGE_FILE")
    }
    if (buf.length > maxBytes) {
        const mb = Math.round(maxBytes / (1024 * 1024))
        throw createCodedError(
            413,
            `Image "${filename}" exceeds the ${mb} MB per-photo limit.`,
            "IMAGE_TOO_LARGE"
        )
    }
    const format = detectImageFormat(buf)
    if (!format) {
        throw createCodedError(
            400,
            `File "${filename}" is not a valid JPEG, PNG, or WebP image.`,
            "INVALID_IMAGE_MAGIC_BYTES"
        )
    }
    return { format, byteLength: buf.length }
}

/**
 * Isolates OCR dependencies (tesseract.js) behind one clean function.
 */
export const extractTextFromImageBuffer = async (
    buffer,
    { language = "eng", tesseract = Tesseract, filename = "photo" } = {}
) => {
    validateImageBuffer(buffer, { filename })

    try {
        const result = await tesseract.recognize(buffer, language)
        return String(result?.data?.text || "").trim()
    } catch (err) {
        logger.error("OCR extraction failed:", err.message)
        throw createCodedError(502, `OCR extraction failed for "${filename}": ${err.message}`, "OCR_ENGINE_FAILED")
    }
}

/**
 * Multi-image OCR extraction (up to 5 photos per study suite).
 * Validates all images fail-fast before running OCR; throws 422 if unreadable.
 */
export const extractTextFromImages = async (
    items = [],
    {
        language = "eng",
        tesseract = Tesseract,
        maxImages = DEFAULT_MAX_OCR_IMAGES,
        maxBytes = DEFAULT_MAX_IMAGE_BYTES,
        onImageProgress = null,
    } = {}
) => {
    if (!Array.isArray(items) || items.length === 0) {
        throw createCodedError(400, "Please upload at least one photo for OCR synthesis.", "MISSING_IMAGE_FILES")
    }
    if (items.length > maxImages) {
        throw createCodedError(
            400,
            `You can upload up to ${maxImages} photos per synthesis session (received ${items.length}).`,
            "MAX_IMAGES_EXCEEDED"
        )
    }

    // Fail-fast validate every image before spending OCR CPU time
    const validated = items.map((item, idx) => {
        const filename = String(item?.filename || item?.originalname || `photo-${idx + 1}`)
        const meta = validateImageBuffer(item?.buffer, { maxBytes, filename })
        return { buffer: item.buffer, filename, format: meta.format }
    })

    const results = []
    let totalChars = 0

    for (let i = 0; i < validated.length; i++) {
        const { buffer, filename, format } = validated[i]
        const text = await extractTextFromImageBuffer(buffer, { language, tesseract, filename })
        const cleanText = text.replace(/\s+/g, " ").trim()
        totalChars += cleanText.length
        results.push({
            imageIndex: i + 1,
            filename,
            format,
            text: cleanText,
            charCount: cleanText.length,
        })
        if (typeof onImageProgress === "function") {
            await onImageProgress({ imageIndex: i + 1, totalImages: validated.length, filename })
        }
    }

    if (totalChars < MIN_OCR_MEANINGFUL_CHARS) {
        throw createCodedError(
            422,
            "Could not detect readable text in the uploaded photo(s). Please upload clearer, well-lit notes or whiteboard images.",
            "OCR_EMPTY_TEXT"
        )
    }

    return {
        images: results,
        imageCount: validated.length,
        totalChars,
    }
}
