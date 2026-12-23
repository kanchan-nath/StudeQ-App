import crypto from "crypto"
import fs from "fs"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { extractPagesFromPdfBuffer, validatePdfBuffer } from "../adapters/media/pdfParser.js"
import { extractTextFromImages } from "../adapters/media/ocrEngine.js"
import { fetchYouTubeTranscript, parseYouTubeVideoId } from "../adapters/media/youtubeTranscript.js"
import { transcribeAudioBuffer, validateAudioBuffer } from "../adapters/media/audioTranscriber.js"
import { flashcardRepository } from "../repositories/batch3.repository.js"
import { noteRepository } from "../repositories/batch1.repository.js"
import { ApiError } from "../utils/Async.js"

const MAX_FLASHCARD_CONTEXT_CHARS = Number(process.env.FLASHCARD_SOURCE_MAX_CHARS || 12_000)

const safeUnlink = async (filePath) => {
    if (!filePath) return
    try {
        await fs.promises.unlink(filePath)
    } catch {
        // non-fatal temp file cleanup
    }
}

const truncateBalanced = (text = "", maxChars = MAX_FLASHCARD_CONTEXT_CHARS) => {
    const clean = String(text || "").replace(/\s+/g, " ").trim()
    if (clean.length <= maxChars) return clean
    const headLen = Math.floor(maxChars * 0.45)
    const midLen = Math.floor(maxChars * 0.25)
    const tailLen = Math.max(200, maxChars - headLen - midLen - 60)
    const midStart = Math.max(headLen, Math.floor((clean.length - midLen) / 2))
    return `${clean.slice(0, headLen)}\n[...middle excerpt...]\n${clean.slice(
        midStart,
        midStart + midLen
    )}\n[...final excerpt...]\n${clean.slice(clean.length - tailLen)}`
}

/**
 * Parses [[cloze]] brackets server-side cleanly matching UI 4B builder.
 */
export const parseClozeBrackets = (template = "") => {
    const clozes = []
    const maskedText = String(template).replace(/\[\[(.*?)\]\]/g, (_, inner) => {
        const clean = inner.trim()
        if (clean) clozes.push(clean)
        return "[...]"
    })
    return { maskedText, clozes }
}

/**
 * Pure FSRS / SM-2 interval, easeFactor, stability, retrievability, and dueAt calculation.
 */
export const scheduleFsrsCard = (card, rating, now = new Date()) => {
    const base = now instanceof Date ? now : new Date(now)
    const interval = Number(card?.intervalDays || 0)
    const ease = Number(card?.easeFactor || 2.5)
    const reps = Number(card?.reps || 0)
    const lapses = Number(card?.lapses || 0)

    let nextIntervalDays
    let nextEase = ease
    let nextReps = reps
    let nextLapses = lapses

    switch (rating) {
        case "again":
            nextIntervalDays = 0
            nextEase = Math.max(1.3, Number((ease - 0.2).toFixed(2)))
            nextReps = 0
            nextLapses = lapses + 1
            break
        case "hard":
            nextIntervalDays = reps === 0 ? 1 : Math.max(1, Math.round(interval * 1.2))
            nextEase = Math.max(1.3, Number((ease - 0.15).toFixed(2)))
            nextReps = reps + 1
            break
        case "good":
            nextIntervalDays = reps === 0 ? 1 : reps === 1 ? 4 : Math.max(2, Math.round(interval * ease))
            nextReps = reps + 1
            break
        case "easy":
            nextIntervalDays = reps === 0 ? 4 : Math.max(5, Math.round(interval * ease * 1.3))
            nextEase = Math.min(3.5, Number((ease + 0.15).toFixed(2)))
            nextReps = reps + 1
            break
        default:
            throw new ApiError(400, `Unsupported FSRS rating: ${String(rating)}`)
    }

    const dueMs =
        nextIntervalDays === 0
            ? base.getTime() + 10 * 60 * 1000
            : base.getTime() + nextIntervalDays * 24 * 60 * 60 * 1000

    const retrievability =
        nextIntervalDays === 0
            ? 0.52
            : Number(Math.min(0.99, Math.max(0.7, 0.9 + (nextEase - 2.5) * 0.05)).toFixed(2))

    return {
        ...card,
        intervalDays: nextIntervalDays,
        easeFactor: nextEase,
        stability: Math.max(1, Number((nextIntervalDays || 0.5).toFixed(2))),
        reps: nextReps,
        lapses: nextLapses,
        retrievability,
        lastRating: rating,
        lastReviewedAt: base,
        dueAt: new Date(dueMs),
        dueNow: rating === "again",
    }
}

export const formatDeckCsv = (deck) => {
    const escapeCsv = (val = "") => `"${String(val).replace(/"/g, '""')}"`
    const rows = ["Front,Back,Topic,Type,Hint"]
    for (const c of deck.cards || []) {
        rows.push(
            [
                escapeCsv(c.front),
                escapeCsv(c.back),
                escapeCsv(c.topic || "General"),
                escapeCsv(c.cardType || "standard"),
                escapeCsv(c.hint || ""),
            ].join(",")
        )
    }
    return rows.join("\n")
}

/**
 * Parses standard 2-5 column CSV or Anki TSV/CSV text into normalized flashcard objects.
 * Supports quoted fields with commas and escaped "" quotes.
 */
export const parseDeckCsv = (csvText = "") => {
    const lines = String(csvText || "")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)

    if (!lines.length) return []

    const parseCsvLine = (line) => {
        // Support Anki tab-separated exports as well as standard CSV
        if (line.includes("\t") && !line.includes(",")) {
            return line.split("\t").map((v) => v.trim())
        }
        const cells = []
        let current = ""
        let inQuotes = false
        for (let i = 0; i < line.length; i++) {
            const ch = line[i]
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    current += '"'
                    i++
                } else {
                    inQuotes = !inQuotes
                }
            } else if (ch === "," && !inQuotes) {
                cells.push(current.trim())
                current = ""
            } else {
                current += ch
            }
        }
        cells.push(current.trim())
        return cells
    }

    const parsedRows = lines.map(parseCsvLine)
    const first = parsedRows[0].map((c) => c.toLowerCase())
    const hasHeader =
        first.length >= 2 &&
        (first[0] === "front" || first[0] === "question") &&
        (first[1] === "back" || first[1] === "answer")

    const dataRows = hasHeader ? parsedRows.slice(1) : parsedRows
    const cards = []

    for (const row of dataRows) {
        const front = String(row[0] || "").trim()
        const back = String(row[1] || "").trim()
        if (!front || !back) continue
        const topic = String(row[2] || "Imported").trim() || "Imported"
        const rawType = String(row[3] || "").trim().toLowerCase()
        const hint = String(row[4] || "").trim()
        const isCloze = rawType === "cloze" || /\[\[.+?\]\]/.test(front)
        cards.push({
            front,
            back,
            topic,
            cardType: isCloze ? "cloze" : "standard",
            clozeTemplate: isCloze && /\[\[.+?\]\]/.test(front) ? front : "",
            hint,
        })
    }
    return cards
}

export const parseAnkiTsv = (tsvText = "") => {
    const lines = String(tsvText || "")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"))
    const cards = []
    for (const line of lines) {
        const parts = line.split("\t").map((v) => v.trim())
        if (parts.length < 2) continue
        const front = parts[0]
        const back = parts[1]
        if (!front || !back) continue
        if (cards.length === 0 && /^(front|question)$/i.test(front) && /^(back|answer)$/i.test(back)) continue
        const rawTags = parts[2] ? parts[2].split(/[,\s]+/).map((t) => t.trim()).filter(Boolean) : []
        cards.push({
            front,
            back,
            topic: rawTags[0] || "Anki Import",
            tags: rawTags,
            cardType: /\[\[.+?\]\]/.test(front) ? "cloze" : "standard",
            clozeTemplate: /\[\[.+?\]\]/.test(front) ? front : "",
            hint: parts[3] || "",
        })
    }
    return cards
}

export const parseQuizletDeck = (rawText = "", termDelimiter = "\t", cardDelimiter = "\n") => {
    const tDelim = termDelimiter === "\\t" ? "\t" : termDelimiter || "\t"
    const cDelim = cardDelimiter === "\\n" ? "\n" : cardDelimiter || "\n"
    const entries = String(rawText || "")
        .replace(/\r\n/g, "\n")
        .split(cDelim)
        .map((e) => e.trim())
        .filter(Boolean)
    const cards = []
    for (const entry of entries) {
        let usedDelim = tDelim
        let idx = entry.indexOf(usedDelim)
        if (idx === -1 && tDelim === "\t") {
            for (const fallback of [" - ", " — ", ","]) {
                const fIdx = entry.indexOf(fallback)
                if (fIdx !== -1) {
                    usedDelim = fallback
                    idx = fIdx
                    break
                }
            }
        }
        if (idx === -1) continue
        const front = entry.slice(0, idx).trim()
        const back = entry.slice(idx + usedDelim.length).trim()
        if (!front || !back) continue
        cards.push({
            front,
            back,
            topic: "Quizlet Import",
            tags: ["quizlet"],
            cardType: "standard",
            clozeTemplate: "",
            hint: "",
        })
    }
    return cards
}

const normalizeSingleCard = (c) => {
    const cleanTags = Array.isArray(c.tags)
        ? c.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
        : []
    const rawCloze = String(c.clozeTemplate || "").trim()
    if (rawCloze || (c.cardType === "cloze" && /\[\[.+?\]\]/.test(String(c.front || "")))) {
        const template = rawCloze || String(c.front || "")
        const { maskedText, clozes } = parseClozeBrackets(template)
        return {
            id: c.id || `fc-${crypto.randomUUID().slice(0, 8)}`,
            front: (c.front && !/\[\[.+?\]\]/.test(c.front) ? c.front : maskedText) || "Complete the blank",
            back: c.back || clozes.join(" · ") || template,
            hint: String(c.hint || "").trim().slice(0, 500),
            clozeTemplate: template,
            cardType: "cloze",
            topic: String(c.topic || "Cloze Recall").slice(0, 100),
            citation: String(c.citation || "").trim().slice(0, 160),
            starred: Boolean(c.starred),
            disabled: Boolean(c.disabled),
            editLater: Boolean(c.editLater),
            tags: cleanTags,
            intervalDays: Number(c.intervalDays || 0),
            easeFactor: Number(c.easeFactor || 2.5),
            stability: Number(c.stability || 1.0),
            reps: Number(c.reps || 0),
            lapses: Number(c.lapses || 0),
            retrievability: Number(c.retrievability || 0.9),
            lastRating: c.lastRating || null,
            lastReviewedAt: c.lastReviewedAt ? new Date(c.lastReviewedAt) : null,
            createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
            dueAt: c.dueAt ? new Date(c.dueAt) : new Date(),
            dueNow: c.dueNow !== false,
        }
    }

    return {
        id: c.id || `fc-${crypto.randomUUID().slice(0, 8)}`,
        front: String(c.front || "Untitled prompt").trim(),
        back: String(c.back || "Untitled answer").trim(),
        hint: String(c.hint || "").trim().slice(0, 500),
        clozeTemplate: "",
        cardType: c.cardType === "typed" ? "typed" : "standard",
        topic: String(c.topic || "General").slice(0, 100),
        citation: String(c.citation || "").trim().slice(0, 160),
        starred: Boolean(c.starred),
        disabled: Boolean(c.disabled),
        editLater: Boolean(c.editLater),
        tags: cleanTags,
        intervalDays: Number(c.intervalDays || 0),
        easeFactor: Number(c.easeFactor || 2.5),
        stability: Number(c.stability || 1.0),
        reps: Number(c.reps || 0),
        lapses: Number(c.lapses || 0),
        retrievability: Number(c.retrievability || 0.9),
        lastRating: c.lastRating || null,
        lastReviewedAt: c.lastReviewedAt ? new Date(c.lastReviewedAt) : null,
        createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
        dueAt: c.dueAt ? new Date(c.dueAt) : new Date(),
        dueNow: c.dueNow !== false,
    }
}

export const createFsrsService = ({
    repo = flashcardRepository,
    noteRepo = noteRepository,
    llm = defaultLlmRouter,
    cache = defaultRedisAdapter,
    pdfExtractor = extractPagesFromPdfBuffer,
    ocrExtractor = extractTextFromImages,
    youtubeExtractor = fetchYouTubeTranscript,
    audioExtractor = transcribeAudioBuffer,
} = {}) => {
    const listDecks = async ({ userId, course = "All Courses" }) => {
        const decks = await repo.findDecksByUser({ userId, course })
        const totalDueCards = decks.reduce((s, d) => s + Number(d.dueCount || 0), 0)
        return { decks, totalDueCards }
    }

    const getDeck = async ({ id, userId }) => {
        const deck = await repo.findDeckOwned({ id, userId })
        if (!deck) throw new ApiError(404, "Flashcard deck not found")
        return deck
    }

    const createManualDeck = async ({
        userId,
        title,
        course = "General",
        sourceType = "Manual",
        sourceLabel = "",
        cardStyle = "mixed",
        cards = [],
    }) => {
        const normalized = cards.map(normalizeSingleCard)
        const created = await repo.createDeck({
            userId: Number(userId),
            title,
            course: course && course !== "All Courses" ? course : "General",
            sourceType,
            sourceLabel,
            cardStyle,
            dueCount: normalized.length,
            retention: 95,
            cards: normalized,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return created
    }

    const extractSourceMaterial = async ({
        userId,
        sourceType = "Topic",
        title = "",
        topic = "",
        rawText = "",
        sourceUrl = "",
        noteId = "",
        file = null,
        files = [],
        onProgress = null,
    }) => {
        if (sourceType === "PDF") {
            if (!file) throw new ApiError(400, "Please upload a PDF file to generate flashcards.")
            if (onProgress) await onProgress({ stage: "extracting", progress: 25, stageMeta: "Extracting PDF pages..." })
            const buffer =
                file.buffer && Buffer.isBuffer(file.buffer)
                    ? file.buffer
                    : file.path
                    ? await fs.promises.readFile(file.path)
                    : null
            validatePdfBuffer(buffer)
            const pages = await pdfExtractor(buffer)
            const text = pages.map((p) => `[Page ${p.pageNumber}] ${p.text}`).join("\n\n").trim()
            if (text.length < 30) {
                throw new ApiError(422, "Could not extract enough readable text from this PDF to build flashcards.")
            }
            const cleanName = String(file.originalname || "Document.pdf").replace(/\.pdf$/i, "").trim()
            return {
                contextText: truncateBalanced(text),
                sourceLabel: file.originalname || "Uploaded PDF",
                defaultTitle: title || `${cleanName} Flashcards`,
            }
        }

        if (sourceType === "Photo OCR") {
            const imageFiles = Array.isArray(files) && files.length ? files : file ? [file] : []
            if (!imageFiles.length) {
                throw new ApiError(400, "Please upload at least one photo for OCR flashcards.")
            }
            if (onProgress) {
                await onProgress({
                    stage: "extracting",
                    progress: 25,
                    stageMeta: `Running OCR on ${imageFiles.length} photo(s)...`,
                })
            }
            const prepared = await Promise.all(
                imageFiles.map(async (f, idx) => ({
                    filename: f.originalname || `photo-${idx + 1}.png`,
                    buffer:
                        f.buffer && Buffer.isBuffer(f.buffer)
                            ? f.buffer
                            : f.path
                            ? await fs.promises.readFile(f.path)
                            : null,
                }))
            )
            const ocrRes = await ocrExtractor(prepared)
            const text = (ocrRes.images || [])
                .map((img) => `[Photo ${img.imageIndex}: ${img.filename}] ${img.text}`)
                .join("\n\n")
                .trim()
            return {
                contextText: truncateBalanced(text),
                sourceLabel: `${imageFiles.length} Photo(s) OCR`,
                defaultTitle: title || `Photo Notes Flashcards`,
            }
        }

        if (sourceType === "YouTube") {
            const videoId = parseYouTubeVideoId(sourceUrl)
            if (!videoId) {
                throw new ApiError(400, "Please enter a valid YouTube video URL.")
            }
            if (onProgress) {
                await onProgress({
                    stage: "extracting",
                    progress: 25,
                    stageMeta: "Fetching YouTube lecture transcript...",
                })
            }
            const transcript = await youtubeExtractor(sourceUrl)
            const text = transcript.segments
                .map((s) => `[${Math.floor(s.startSec / 60)}:${String(s.startSec % 60).padStart(2, "0")}] ${s.text}`)
                .join("\n")
            return {
                contextText: truncateBalanced(text),
                sourceLabel: transcript.title || `YouTube (${videoId})`,
                defaultTitle: title || (transcript.title ? `${transcript.title} Flashcards` : "YouTube Lecture Flashcards"),
            }
        }

        if (sourceType === "Audio Rec") {
            if (!file) throw new ApiError(400, "Please record or upload an audio file to generate flashcards.")
            if (onProgress) {
                await onProgress({
                    stage: "extracting",
                    progress: 25,
                    stageMeta: "Transcribing lecture audio with Whisper...",
                })
            }
            const buffer =
                file.buffer && Buffer.isBuffer(file.buffer)
                    ? file.buffer
                    : file.path
                    ? await fs.promises.readFile(file.path)
                    : null
            const filename = String(file.originalname || "recording.webm")
            validateAudioBuffer(buffer, { filename })
            const transcribed = await audioExtractor(buffer, { filename })
            const text = String(transcribed?.fullText || "").trim()
            if (text.length < 20) {
                throw new ApiError(422, "Audio transcription returned too little speech to build flashcards.")
            }
            const cleanName = filename.replace(/\.(mp3|wav|m4a|mp4|webm|ogg|flac)$/i, "").trim()
            return {
                contextText: truncateBalanced(text),
                sourceLabel: filename,
                defaultTitle: title || `${cleanName} Audio Flashcards`,
            }
        }

        if (sourceType === "Note") {
            if (!noteId) throw new ApiError(400, "Please select an existing StudeQ Note.")
            const note = await noteRepo.findOneOwned({ id: noteId, userId })
            if (!note) throw new ApiError(404, "Selected note not found.")
            const sectionText = (note.sections || [])
                .map((s) => `${s.heading}: ${s.body} ${s.highlight ? `(${s.highlight})` : ""}`)
                .join("\n")
            const combined = `${note.title}\n${note.summary || ""}\n${sectionText}\n${note.content || ""}`.trim()
            if (combined.length < 20) {
                throw new ApiError(422, "Selected note does not have enough content to generate flashcards.")
            }
            return {
                contextText: truncateBalanced(combined),
                sourceLabel: note.title || "StudeQ Note",
                defaultTitle: title || `${note.title} Flashcards`,
            }
        }

        if (sourceType === "Paste") {
            const pasted = String(rawText || topic || "").trim()
            if (pasted.length < 20) {
                throw new ApiError(400, "Please paste at least 20 characters of study material.")
            }
            return {
                contextText: truncateBalanced(pasted),
                sourceLabel: "Pasted Notes",
                defaultTitle: title || `${pasted.slice(0, 42)} Flashcards`,
            }
        }

        // Default: Topic
        const cleanTopic = String(topic || title || "").trim()
        if (cleanTopic.length < 2) {
            throw new ApiError(400, "Please enter a topic (at least 2 characters).")
        }
        return {
            contextText: truncateBalanced(cleanTopic),
            sourceLabel: cleanTopic.slice(0, 80),
            defaultTitle: title || `${cleanTopic.slice(0, 48)} Flashcards`,
        }
    }

    const generateAiDeck = async ({
        userId,
        title = "",
        sourceType = "Topic",
        topic = "",
        rawText = "",
        sourceUrl = "",
        noteId = "",
        file = null,
        files = [],
        course = "General",
        cardStyle = "mixed",
        count = 10,
        onProgress = null,
    }) => {
        let extracted
        try {
            extracted = await extractSourceMaterial({
                userId,
                sourceType,
                title,
                topic,
                rawText,
                sourceUrl,
                noteId,
                file,
                files,
                onProgress,
            })
        } finally {
            await safeUnlink(file?.path)
            if (Array.isArray(files)) {
                await Promise.all(files.map((f) => safeUnlink(f?.path)))
            }
        }

        const safeCount = Math.max(3, Math.min(40, Number(count) || 10))
        const estimatedMaxTokens = Math.min(3400, Math.max(1200, safeCount * 165))

        if (onProgress) {
            await onProgress({
                stage: "generating",
                progress: 60,
                stageMeta: `Generating ${safeCount} ${cardStyle} FSRS flashcards...`,
            })
        }

        const styleRule =
            cardStyle === "cloze"
                ? 'Every card MUST be cardType "cloze" with a clozeTemplate using [[double brackets]] around the key term(s) to recall, front = masked text with [...], back = the exact hidden term(s) + concise explanation.'
                : cardStyle === "basic"
                ? 'Every card MUST be cardType "standard" with a crisp active-recall question on front and concise, accurate answer on back.'
                : 'Mix roughly 60% "standard" Q&A cards and 40% "cloze" cards (using [[double brackets]] in clozeTemplate).'

        const aiRes = await llm.complete({
            systemPrompt: `You are StudeQ FSRS Flashcard Architect. Generate exactly ${safeCount} high-yield active-recall flashcards grounded strictly in the provided <document> (${sourceType}).
${styleRule}
Include a short non-spoiling "hint" and optional source "citation" (e.g. [p. 2] or [03:15]) for each card.
Return ONLY valid JSON:
{
  "title": "Concise Deck Title",
  "cards": [
    {
      "cardType": "standard" | "cloze",
      "front": "Crisp recall prompt or masked cloze sentence",
      "back": "Direct, accurate answer",
      "clozeTemplate": "Optional sentence with [[hidden term]] if cloze",
      "hint": "Short memory cue without giving away the answer",
      "topic": "Specific subtopic",
      "citation": "Source ref if available"
    }
  ]
}`,
            untrustedContext: extracted.contextText,
            userPrompt: `Create ${safeCount} ${cardStyle} flashcards for course "${course}" from this ${sourceType} source.`,
            maxTokens: estimatedMaxTokens,
            expectJson: true,
        })

        const payload = aiRes?.data || {}
        const rawCards = Array.isArray(payload.cards) ? payload.cards : []
        if (!rawCards.length) {
            throw new ApiError(502, "Flashcard generation returned empty cards. Please try again.")
        }

        if (onProgress) {
            await onProgress({
                stage: "saving",
                progress: 90,
                stageMeta: "Saving FSRS deck to your workspace...",
            })
        }

        return createManualDeck({
            userId,
            title: title.trim() || payload.title || extracted.defaultTitle,
            course,
            sourceType,
            sourceLabel: extracted.sourceLabel,
            cardStyle,
            cards: rawCards.slice(0, safeCount),
        })
    }

    const reviewCard = async ({ deckId, cardId, userId, rating, now = new Date() }) => {
        const deck = await getDeck({ id: deckId, userId })
        let updatedCard = null
        const nextCards = (deck.cards || []).map((c) => {
            if (c.id !== cardId) return c
            updatedCard = scheduleFsrsCard(c, rating, now)
            return updatedCard
        })

        if (!updatedCard) {
            throw new ApiError(404, "Flashcard not found in deck")
        }

        const dueCount = nextCards.filter((c) => c.dueNow !== false).length
        const avgRet = Math.round(
            (nextCards.reduce((s, c) => s + Number(c.retrievability || 0.9), 0) / nextCards.length) * 100
        )

        const saved = await repo.saveDeckCards({
            id: deckId,
            userId,
            cards: nextCards,
            dueCount,
            retention: avgRet,
        })

        await cache.delByPrefix(`dash:${userId}:`)
        return { deck: saved, card: updatedCard }
    }

    const addCard = async ({ deckId, userId, card }) => {
        const deck = await getDeck({ id: deckId, userId })
        const newCard = normalizeSingleCard(card)
        const nextCards = [...(deck.cards || []), newCard]
        const dueCount = nextCards.filter((c) => c.dueNow !== false).length
        const saved = await repo.saveDeckCards({
            id: deckId,
            userId,
            cards: nextCards,
            dueCount,
            retention: deck.retention ?? 92,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return { deck: saved, card: newCard }
    }

    const updateCard = async ({ deckId, cardId, userId, patch }) => {
        const deck = await getDeck({ id: deckId, userId })
        let found = null
        const nextCards = (deck.cards || []).map((c) => {
            if (c.id !== cardId) return c
            const merged = { ...c, ...patch }
            if (patch.clozeTemplate) {
                const { maskedText, clozes } = parseClozeBrackets(patch.clozeTemplate)
                merged.front = patch.front || maskedText
                merged.back = patch.back || clozes.join(" · ") || merged.back
                merged.cardType = "cloze"
            }
            found = merged
            return merged
        })
        if (!found) throw new ApiError(404, "Flashcard not found in deck")

        const dueCount = nextCards.filter((c) => c.dueNow !== false).length
        const saved = await repo.saveDeckCards({
            id: deckId,
            userId,
            cards: nextCards,
            dueCount,
            retention: deck.retention ?? 92,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return { deck: saved, card: found }
    }

    const deleteCard = async ({ deckId, cardId, userId }) => {
        const deck = await getDeck({ id: deckId, userId })
        const nextCards = (deck.cards || []).filter((c) => c.id !== cardId)
        if (nextCards.length === (deck.cards || []).length) {
            throw new ApiError(404, "Flashcard not found in deck")
        }
        const dueCount = nextCards.filter((c) => c.dueNow !== false).length
        const saved = await repo.saveDeckCards({
            id: deckId,
            userId,
            cards: nextCards,
            dueCount,
            retention: deck.retention ?? 92,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return saved
    }

    const importCsvDeck = async ({ userId, title, course = "General", csvText }) => {
        const cards = parseDeckCsv(csvText)
        if (!cards.length) {
            throw new ApiError(400, "No valid flashcard rows found in CSV. Use Front,Back columns.")
        }
        return createManualDeck({
            userId,
            title,
            course,
            sourceType: "CSV",
            sourceLabel: "CSV Import",
            cardStyle: "mixed",
            cards: cards.slice(0, 200),
        })
    }

    const importFormattedDeck = async ({
        userId,
        title,
        course = "General",
        format = "anki_tsv",
        content,
        termDelimiter = "\t",
        cardDelimiter = "\n",
    }) => {
        let cards = []
        let sourceType = "CSV"
        let sourceLabel = "CSV Import"
        if (format === "anki_tsv") {
            cards = parseAnkiTsv(content)
            sourceType = "Anki"
            sourceLabel = "Anki TSV Import"
        } else if (format === "quizlet") {
            cards = parseQuizletDeck(content, termDelimiter, cardDelimiter)
            sourceType = "Quizlet"
            sourceLabel = "Quizlet Import"
        } else {
            cards = parseDeckCsv(content)
        }
        if (!cards.length) {
            throw new ApiError(400, `No valid flashcards found in ${format} input.`)
        }
        return createManualDeck({
            userId,
            title,
            course,
            sourceType,
            sourceLabel,
            cardStyle: "mixed",
            cards: cards.slice(0, 300),
        })
    }

    const bulkUpdateCards = async ({ deckId, userId, cardIds = [], action, tag = "" }) => {
        const deck = await getDeck({ id: deckId, userId })
        const idSet = new Set(cardIds.map(String))
        if (!idSet.size) throw new ApiError(400, "Select at least one flashcard.")

        let affectedCount = 0
        let nextCards
        if (action === "delete") {
            nextCards = (deck.cards || []).filter((c) => {
                const hit = idSet.has(String(c.id))
                if (hit) affectedCount += 1
                return !hit
            })
        } else {
            nextCards = (deck.cards || []).map((c) => {
                if (!idSet.has(String(c.id))) return c
                affectedCount += 1
                switch (action) {
                    case "disable":
                        return { ...c, disabled: true }
                    case "enable":
                        return { ...c, disabled: false }
                    case "set_edit_later":
                    case "mark_edit_later":
                        return { ...c, editLater: true }
                    case "clear_edit_later":
                        return { ...c, editLater: false }
                    case "tag_add":
                    case "add_tag": {
                        const cleanTag = String(tag || "").trim()
                        if (!cleanTag) return c
                        const existing = Array.isArray(c.tags) ? c.tags : []
                        return {
                            ...c,
                            tags: existing.includes(cleanTag) ? existing : [...existing, cleanTag].slice(0, 12),
                        }
                    }
                    case "reset_progress":
                        return {
                            ...c,
                            intervalDays: 0,
                            easeFactor: 2.5,
                            stability: 1.0,
                            reps: 0,
                            lapses: 0,
                            retrievability: 0.9,
                            lastRating: null,
                            lastReviewedAt: null,
                            dueAt: new Date(),
                            dueNow: true,
                        }
                    default:
                        throw new ApiError(400, `Unsupported bulk action: ${String(action)}`)
                }
            })
        }

        const dueCount = nextCards.filter((c) => !c.disabled && c.dueNow !== false).length
        const saved = await repo.saveDeckCards({
            id: deckId,
            userId,
            cards: nextCards,
            dueCount,
            retention: deck.retention ?? 92,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return { deck: saved, affected: affectedCount, affectedCount }
    }

    const deleteDeck = async ({ id, userId }) => {
        const deleted = await repo.deleteDeckOwned({ id, userId })
        if (!deleted) throw new ApiError(404, "Flashcard deck not found")
        await cache.delByPrefix(`dash:${userId}:`)
        return deleted
    }

    const listOcclusion = ({ userId }) => repo.findOcclusionByUser({ userId })

    const saveOcclusionDiagram = async ({ userId, occId = null, title, course = "General", imageUrl = "" }) => {
        const saved = await repo.saveOcclusionDiagram({
            userId,
            occId,
            title,
            course: course && course !== "All Courses" ? course : "General",
            imageUrl,
        })
        if (!saved) throw new ApiError(404, "Occlusion diagram not found")
        return saved
    }

    const addOcclusionMask = async ({ userId, occId = null, title, course, imageUrl, mask }) => {
        const cleanMask = {
            id: `m-${crypto.randomUUID().slice(0, 8)}`,
            ...mask,
        }
        const saved = await repo.createOrAppendOcclusionMask({
            userId,
            occId,
            title,
            course: course && course !== "All Courses" ? course : "General",
            imageUrl,
            mask: cleanMask,
        })
        if (!saved) throw new ApiError(404, "Occlusion diagram not found")
        return saved
    }

    const removeOcclusionMask = async ({ userId, occId, maskId }) => {
        const saved = await repo.removeOcclusionMask({ occId, maskId, userId })
        if (!saved) throw new ApiError(404, "Occlusion diagram not found")
        return saved
    }

    return {
        listDecks,
        getDeck,
        createManualDeck,
        generateAiDeck,
        reviewCard,
        addCard,
        updateCard,
        deleteCard,
        importCsvDeck,
        importFormattedDeck,
        bulkUpdateCards,
        deleteDeck,
        listOcclusion,
        saveOcclusionDiagram,
        addOcclusionMask,
        removeOcclusionMask,
    }
}

const defaultFsrsService = createFsrsService()
export default defaultFsrsService
