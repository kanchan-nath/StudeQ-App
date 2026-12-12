import defaultPdfSynthesisPipeline from "./pdf.pipeline.js"

/**
 * Per-source pipeline registry.
 * Each source type owns its own isolated ingestion/synthesis architecture.
 * Currently PDF has its dedicated BullMQ-backed pipeline; Photo OCR, YouTube,
 * Audio Rec, Paste, and Topic will each plug in their own dedicated modules here.
 */
export const PIPELINE_MODES = Object.freeze({
    PDF: "queued_pdf_pipeline",
    "Photo OCR": "sync_legacy",
    YouTube: "sync_legacy",
    "Audio Rec": "sync_legacy",
    Paste: "sync_legacy",
    Topic: "sync_legacy",
})

export const getPipelineMode = (sourceType) => PIPELINE_MODES[sourceType] || "sync_legacy"

export const getPdfPipeline = () => defaultPdfSynthesisPipeline
