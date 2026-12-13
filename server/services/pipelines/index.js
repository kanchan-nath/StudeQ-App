import defaultPdfSynthesisPipeline from "./pdf.pipeline.js"
import defaultPhotoOcrPipeline from "./photoOcr.pipeline.js"
import defaultYouTubePipeline from "./youtube.pipeline.js"
import defaultAudioPipeline from "./audio.pipeline.js"
import defaultPastePipeline from "./paste.pipeline.js"
import defaultTopicPipeline from "./topic.pipeline.js"

/**
 * Per-source dedicated pipeline registry.
 * Heavy media sources run asynchronously via BullMQ (202 Accepted);
 * fast text sources run synchronously (201 Created).
 */
export const PIPELINE_MODES = Object.freeze({
    PDF: "queued_pdf_pipeline",
    "Photo OCR": "queued_photo_ocr_pipeline",
    YouTube: "queued_youtube_pipeline",
    "Audio Rec": "queued_audio_pipeline",
    Paste: "sync_paste_pipeline",
    Topic: "sync_topic_pipeline",
})

export const QUEUED_SOURCE_TYPES = new Set(["PDF", "Photo OCR", "YouTube", "Audio Rec"])

export const getPipelineMode = (sourceType) => PIPELINE_MODES[sourceType] || "sync_topic_pipeline"

export const isQueuedSourceType = (sourceType) => QUEUED_SOURCE_TYPES.has(sourceType)

export const getPdfPipeline = () => defaultPdfSynthesisPipeline
export const getPhotoOcrPipeline = () => defaultPhotoOcrPipeline
export const getYouTubePipeline = () => defaultYouTubePipeline
export const getAudioPipeline = () => defaultAudioPipeline
export const getPastePipeline = () => defaultPastePipeline
export const getTopicPipeline = () => defaultTopicPipeline
