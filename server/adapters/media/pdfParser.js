/**
 * Lazy-loads pdfjs-dist inside the adapter call so missing native canvas/DOMMatrix
 * globals in headless containers or unit test environments never break app boot.
 */
export const extractPagesFromPdfBuffer = async (buffer, { pdfjs = null } = {}) => {
    if (!buffer || !(buffer instanceof Uint8Array || Buffer.isBuffer(buffer))) {
        throw new Error("pdfParser: Valid PDF Buffer or Uint8Array required")
    }

    const pdfjsLib = pdfjs || (await import("pdfjs-dist/legacy/build/pdf.mjs"))
    const data =
        buffer instanceof Uint8Array && !Buffer.isBuffer(buffer)
            ? buffer
            : new Uint8Array(buffer)

    const loadingTask = pdfjsLib.getDocument({ data, verbosity: 0 })
    const pdfDoc = await loadingTask.promise
    const pages = []

    try {
        for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
            const page = await pdfDoc.getPage(pageNumber)
            const content = await page.getTextContent()
            const text = content.items
                .map((item) => item?.str || "")
                .join(" ")
                .replace(/\s+/g, " ")
                .trim()
            if (text) {
                pages.push({ pageNumber, text })
            }
        }
    } finally {
        await pdfDoc.destroy?.()
    }

    return pages
}
