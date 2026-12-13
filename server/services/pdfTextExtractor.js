import { extractPdfDocument } from "../adapters/media/pdfParser.js"

/**
 * Single source of truth for PDF text extraction.
 * Delegates to server/adapters/media/pdfParser.js so DOMMatrix/Node.js
 * compatibility and validation are consistent everywhere.
 * @param {Uint8Array|Buffer} input
 * @returns {Promise<{ text: string, numpages: number, isScanned: boolean }>}
 */
export const extractPdfText = async (input) => {
    const doc = await extractPdfDocument(input)
    const text = doc.pages.map((p) => p.text).join("\n").trim()
    return { text, numpages: doc.numPages, isScanned: doc.isScanned }
}
