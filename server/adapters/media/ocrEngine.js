import Tesseract from "tesseract.js"
import logger from "../../logger/index.js"

/**
 * Isolates OCR dependencies (tesseract.js / external vision) behind one clean function.
 */
export const extractTextFromImageBuffer = async (
    buffer,
    { language = "eng", tesseract = Tesseract } = {}
) => {
    if (!buffer) {
        throw new Error("ocrEngine: image buffer required")
    }

    try {
        const result = await tesseract.recognize(buffer, language)
        return String(result?.data?.text || "").trim()
    } catch (err) {
        logger.error("OCR extraction failed:", err.message)
        throw new Error(`OCR extraction failed: ${err.message}`)
    }
}
