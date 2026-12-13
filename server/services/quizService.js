import crypto from "crypto"
import fs from "fs"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { extractPagesFromPdfBuffer, validatePdfBuffer } from "../adapters/media/pdfParser.js"
import { fetchYouTubeTranscript, parseYouTubeVideoId } from "../adapters/media/youtubeTranscript.js"
import { transcribeAudioBuffer, validateAudioBuffer } from "../adapters/media/audioTranscriber.js"
import { quizRepository } from "../repositories/batch3.repository.js"
import { noteRepository } from "../repositories/batch1.repository.js"
import defaultFsrsService from "./fsrsService.js"
import { ApiError } from "../utils/Async.js"
import logger from "../logger/index.js"

const MAX_QUIZ_CONTEXT_CHARS = Number(process.env.QUIZ_SOURCE_MAX_CHARS || 12_000)

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

const safeUnlink = async (filePath) => {
    if (!filePath) return
    try {
        await fs.promises.unlink(filePath)
    } catch {
        // non-fatal temp file cleanup
    }
}

const truncateBalanced = (text = "", maxChars = MAX_QUIZ_CONTEXT_CHARS) => {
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
 * Pure quiz grading & weakness remediation calculator with optional negative marking.
 * Unattempted questions always score 0 (never penalized).
 */
export const gradeQuizSubmission = (
    questions = [],
    answers = {},
    markingScheme = { positiveMarks: 1, negativeMarkingEnabled: false, negativeMarks: 0 }
) => {
    const positiveMarks = Math.max(0.5, Number(markingScheme?.positiveMarks || 1))
    const negativeEnabled = Boolean(markingScheme?.negativeMarkingEnabled)
    const negativeMarks = negativeEnabled ? Math.max(0, Number(markingScheme?.negativeMarks || 0)) : 0

    if (!Array.isArray(questions) || !questions.length) {
        return {
            totalQuestions: 0,
            attemptedCount: 0,
            unattemptedCount: 0,
            correctCount: 0,
            wrongCount: 0,
            rawMarks: 0,
            maxMarks: 0,
            negativeMarksDeducted: 0,
            percentage: 0,
            accuracyOnAttempted: 0,
            passed: false,
            topicBreakdown: [],
            weakTopics: [],
            missedQuestionIds: [],
            unattemptedQuestionIds: [],
            results: [],
        }
    }

    let correctCount = 0
    let wrongCount = 0
    let unattemptedCount = 0
    const topicStats = new Map()
    const missedQuestionIds = []
    const unattemptedQuestionIds = []
    const results = []

    for (const q of questions) {
        const picked = answers?.[q.id]
        const isUnattempted = picked === undefined || picked === null || picked === ""
        const isCorrect = !isUnattempted && String(picked) === String(q.correctOption)

        let marksAwarded = 0
        if (isUnattempted) {
            unattemptedCount += 1
            unattemptedQuestionIds.push(q.id)
            missedQuestionIds.push(q.id)
            marksAwarded = 0
        } else if (isCorrect) {
            correctCount += 1
            marksAwarded = positiveMarks
        } else {
            wrongCount += 1
            missedQuestionIds.push(q.id)
            marksAwarded = negativeMarks > 0 ? -negativeMarks : 0
        }

        const topic = q.topic || "General"
        const stats = topicStats.get(topic) || {
            topic,
            total: 0,
            correct: 0,
            wrong: 0,
            unattempted: 0,
        }
        stats.total += 1
        if (isCorrect) stats.correct += 1
        else if (isUnattempted) stats.unattempted += 1
        else stats.wrong += 1
        topicStats.set(topic, stats)

        results.push({
            questionId: q.id,
            prompt: q.prompt || "",
            topic,
            bloomLevel: q.bloomLevel || "Apply",
            selectedOption: isUnattempted ? null : Number(picked),
            correctOption: Number(q.correctOption),
            isCorrect,
            isUnattempted,
            marksAwarded: round2(marksAwarded),
            explanation: q.explanation || "",
            citation: q.citation || "",
        })
    }

    const attemptedCount = correctCount + wrongCount
    const maxMarks = round2(questions.length * positiveMarks)
    const negativeMarksDeducted = round2(wrongCount * negativeMarks)
    const rawMarks = round2(correctCount * positiveMarks - negativeMarksDeducted)
    const percentage =
        maxMarks > 0 ? Math.max(0, Math.min(100, Math.round((rawMarks / maxMarks) * 100))) : 0
    const accuracyOnAttempted =
        attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0

    const topicBreakdown = Array.from(topicStats.values()).map((t) => ({
        ...t,
        accuracy: Math.round((t.correct / Math.max(1, t.total)) * 100),
    }))
    const weakTopics = topicBreakdown
        .filter((t) => t.accuracy < 70)
        .sort((a, b) => a.accuracy - b.accuracy)

    return {
        totalQuestions: questions.length,
        attemptedCount,
        unattemptedCount,
        correctCount,
        wrongCount,
        rawMarks,
        maxMarks,
        negativeMarksDeducted,
        percentage,
        accuracyOnAttempted,
        passed: percentage >= 70,
        topicBreakdown,
        weakTopics,
        missedQuestionIds,
        unattemptedQuestionIds,
        results,
    }
}

/**
 * Deterministic, data-backed performance coaching fallback (never generic AI slop).
 */
export const buildDeterministicCoaching = ({
    graded,
    markingScheme = {},
    timeSpentSec = 0,
    timedOut = false,
}) => {
    const dos = []
    const donts = []
    const weakNames = (graded.weakTopics || []).slice(0, 3).map((t) => `${t.topic} (${t.accuracy}%)`)

    if (weakNames.length > 0) {
        dos.push(`Prioritize revising ${weakNames.join(", ")} before reattempting this exam.`)
        dos.push("Convert your missed questions into an FSRS flashcard deck and drill them within 24 hours.")
    } else if (graded.percentage >= 85) {
        dos.push("Move up to Analyze-level questions or tighten the per-question timer to build exam speed.")
        dos.push("Reattempt this quiz in 3–5 days to lock in long-term retention.")
    } else {
        dos.push("Review every rationale for wrong and skipped items, then run a Missed-Only retake.")
    }

    if (timedOut) {
        dos.push("Practice with Per-Question Timer mode (45–60s/question) so time doesn't run out on later items.")
        donts.push("Don't spend over 2 minutes stuck on a single question — flag it, move on, and return at the end.")
    } else if (graded.totalQuestions > 0 && timeSpentSec > 0) {
        const avgSec = Math.round(timeSpentSec / graded.totalQuestions)
        if (avgSec < 12 && graded.wrongCount > 0) {
            donts.push(`Don't rush through stems (avg ${avgSec}s/Q) — slow down to read qualifiers and edge cases.`)
        }
    }

    if (markingScheme?.negativeMarkingEnabled && graded.negativeMarksDeducted > 0) {
        donts.push(
            `Don't guess blindly under negative marking — ${graded.wrongCount} wrong answer(s) cost you -${graded.negativeMarksDeducted} marks.`
        )
        dos.push("Use the Clear/Skip button whenever you can't eliminate at least two distractors.")
    } else if (graded.unattemptedCount > 0 && !markingScheme?.negativeMarkingEnabled) {
        donts.push(
            `Don't leave ${graded.unattemptedCount} question(s) blank when negative marking is OFF — always make an educated choice.`
        )
    }

    if (donts.length === 0) {
        donts.push("Don't skip reading rationales even on lucky guesses — verify the underlying mechanism.")
    }

    const summary =
        graded.percentage >= 80
            ? `Strong performance (${graded.rawMarks}/${graded.maxMarks} marks, ${graded.accuracyOnAttempted}% accuracy on attempted items).`
            : graded.percentage >= 50
            ? `Solid base (${graded.rawMarks}/${graded.maxMarks} marks), with clear gains available by fixing ${
                  weakNames[0] || "missed concepts"
              }.`
            : `Needs targeted review (${graded.rawMarks}/${graded.maxMarks} marks). Focus on core concepts before a timed retake.`

    const focusPlan =
        weakNames.length > 0
            ? `1) Study rationales for ${weakNames[0]} → 2) Drill remediation FSRS cards → 3) Reattempt missed questions.`
            : "1) Review any flagged items → 2) Take a higher Bloom-level or stricter timed quiz."

    return {
        summary,
        dos: dos.slice(0, 4),
        donts: donts.slice(0, 4),
        focusPlan,
        source: "rule_fallback",
    }
}

export const createQuizService = ({
    repo = quizRepository,
    noteRepo = noteRepository,
    llm = defaultLlmRouter,
    fsrsSvc = defaultFsrsService,
    cache = defaultRedisAdapter,
    pdfExtractor = extractPagesFromPdfBuffer,
    youtubeExtractor = fetchYouTubeTranscript,
    audioExtractor = transcribeAudioBuffer,
} = {}) => {
    const listQuizzes = ({ userId, course = "All Courses" }) =>
        repo.findByUser({ userId, course })

    const getQuiz = async ({ id, userId }) => {
        const quiz = await repo.findOneOwned({ id, userId })
        if (!quiz) throw new ApiError(404, "Quiz not found")
        return quiz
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
    }) => {
        if (sourceType === "PDF") {
            if (!file) throw new ApiError(400, "Please upload a PDF file to generate a quiz.")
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
                throw new ApiError(422, "Could not extract enough readable text from this PDF to build a quiz.")
            }
            const cleanName = String(file.originalname || "Document.pdf").replace(/\.pdf$/i, "").trim()
            return {
                contextText: truncateBalanced(text),
                sourceLabel: file.originalname || "Uploaded PDF",
                defaultTitle: title || `${cleanName} Quiz`,
            }
        }

        if (sourceType === "YouTube") {
            const videoId = parseYouTubeVideoId(sourceUrl)
            if (!videoId) {
                throw new ApiError(400, "Please enter a valid YouTube video URL.")
            }
            const transcript = await youtubeExtractor(sourceUrl)
            const text = transcript.segments
                .map((s) => `[${Math.floor(s.startSec / 60)}:${String(s.startSec % 60).padStart(2, "0")}] ${s.text}`)
                .join("\n")
            return {
                contextText: truncateBalanced(text),
                sourceLabel: transcript.title || `YouTube (${videoId})`,
                defaultTitle: title || (transcript.title ? `${transcript.title} Quiz` : `YouTube Lecture Quiz`),
            }
        }

        if (sourceType === "Audio Rec") {
            if (!file) throw new ApiError(400, "Please upload or record an audio file to generate a quiz.")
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
                throw new ApiError(422, "Audio transcription returned too little speech to build a quiz.")
            }
            const cleanName = filename.replace(/\.(mp3|wav|m4a|mp4|webm|ogg|flac)$/i, "").trim()
            return {
                contextText: truncateBalanced(text),
                sourceLabel: filename,
                defaultTitle: title || `${cleanName} Audio Quiz`,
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
                throw new ApiError(422, "Selected note does not have enough content to generate a quiz.")
            }
            return {
                contextText: truncateBalanced(combined),
                sourceLabel: note.title || "StudeQ Note",
                defaultTitle: title || `${note.title} Mastery Quiz`,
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
                defaultTitle: title || `${pasted.slice(0, 42)} Quiz`,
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
            defaultTitle: title || `${cleanTopic.slice(0, 48)} Assessment`,
        }
    }

    const generateQuiz = async ({
        userId,
        title = "",
        sourceType = "Topic",
        topic = "",
        rawText = "",
        sourceUrl = "",
        noteId = "",
        file = null,
        course = "General",
        bloomLevel = "Apply",
        questionCount = 5,
        timerMode = "total",
        durationMinutes = null,
        secondsPerQuestion = 60,
        positiveMarks = 1,
        negativeMarkingEnabled = false,
        negativeMarks = 0,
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
            })
        } finally {
            await safeUnlink(file?.path)
        }

        const safeCount = Math.max(1, Math.min(30, Number(questionCount) || 5))
        const estimatedMaxTokens = Math.min(3200, Math.max(1200, safeCount * 220))

        const aiRes = await llm.complete({
            systemPrompt: `You are StudeQ AI Exam Architect. Generate exactly ${safeCount} high-rigor multiple-choice questions at Bloom's Taxonomy level "${bloomLevel}" grounded strictly in the provided <document> source (${sourceType}).
Each question MUST have 4 distinct options (A-D), 1 unambiguously correct 0-based index (0..3), a specific subtopic label, and a concise grounded rationale.
Return ONLY valid JSON:
{
  "title": "Concise Exam Title",
  "questions": [
    {
      "topic": "Specific subtopic",
      "bloomLevel": "${bloomLevel}",
      "prompt": "Clear, rigorous exam question stem",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctOption": 0,
      "explanation": "Concise grounded rationale explaining why this option is correct",
      "citation": "Source ref (e.g. [p. 2] or [04:15])"
    }
  ]
}`,
            untrustedContext: extracted.contextText,
            userPrompt: `Build ${safeCount} exam questions for course "${course}" from this ${sourceType} source.`,
            maxTokens: estimatedMaxTokens,
            expectJson: true,
        })

        const payload = aiRes?.data || {}
        const rawQuestions = Array.isArray(payload.questions) ? payload.questions : []
        if (!rawQuestions.length) {
            throw new ApiError(502, "Quiz generation returned empty questions. Please try again.")
        }

        const questions = rawQuestions.slice(0, safeCount).map((q) => {
            const opts =
                Array.isArray(q.options) && q.options.length >= 2
                    ? q.options.map((o) => String(o || "").trim()).filter(Boolean)
                    : ["True", "False"]
            const rawCorrect = Number(q.correctOption ?? 0)
            const safeCorrect =
                Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect < opts.length
                    ? rawCorrect
                    : 0
            return {
                id: `q-${crypto.randomUUID().slice(0, 8)}`,
                topic: String(q.topic || extracted.sourceLabel || "General").slice(0, 80),
                bloomLevel: ["Remember", "Understand", "Apply", "Analyze"].includes(q.bloomLevel)
                    ? q.bloomLevel
                    : bloomLevel,
                prompt: String(q.prompt || "").trim() || "Identify the correct concept from the study material.",
                options: opts,
                correctOption: safeCorrect,
                explanation: String(q.explanation || "").trim(),
                citation: String(q.citation || "").trim(),
            }
        })

        const resolvedDuration =
            timerMode === "untimed"
                ? 0
                : timerMode === "per_question"
                ? Math.max(1, Math.ceil((questions.length * Number(secondsPerQuestion || 60)) / 60))
                : Math.max(1, Number(durationMinutes || Math.max(5, questions.length * 2)))

        const saved = await repo.create({
            userId: Number(userId),
            course: course && course !== "All Courses" ? course : "General",
            title: title.trim() || payload.title || extracted.defaultTitle,
            sourceType,
            sourceLabel: extracted.sourceLabel,
            sourceUrl: sourceType === "YouTube" ? sourceUrl : "",
            timerMode,
            durationMinutes: resolvedDuration,
            secondsPerQuestion: Math.max(15, Math.min(300, Number(secondsPerQuestion || 60))),
            markingScheme: {
                positiveMarks: round2(Math.max(0.5, Number(positiveMarks || 1))),
                negativeMarkingEnabled: Boolean(negativeMarkingEnabled),
                negativeMarks: negativeMarkingEnabled
                    ? round2(Math.max(0, Number(negativeMarks || 0)))
                    : 0,
            },
            attemptStatus: "unattempted",
            attemptCount: 0,
            lastScore: null,
            bestScore: null,
            questions,
            lastAttempt: null,
            attempts: [],
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return saved
    }

    const generateResultCoaching = async ({
        quiz,
        graded,
        timeSpentSec = 0,
        timedOut = false,
    }) => {
        const fallback = buildDeterministicCoaching({
            graded,
            markingScheme: quiz.markingScheme,
            timeSpentSec,
            timedOut,
        })

        try {
            const metricsSummary = JSON.stringify({
                quizTitle: quiz.title,
                course: quiz.course,
                sourceType: quiz.sourceType,
                totalQuestions: graded.totalQuestions,
                attemptedCount: graded.attemptedCount,
                unattemptedCount: graded.unattemptedCount,
                correctCount: graded.correctCount,
                wrongCount: graded.wrongCount,
                rawMarks: graded.rawMarks,
                maxMarks: graded.maxMarks,
                percentage: graded.percentage,
                accuracyOnAttempted: graded.accuracyOnAttempted,
                negativeMarkingEnabled: Boolean(quiz.markingScheme?.negativeMarkingEnabled),
                negativeMarksDeducted: graded.negativeMarksDeducted,
                timeSpentSec,
                timedOut,
                weakTopics: graded.weakTopics,
                topicBreakdown: graded.topicBreakdown,
            })

            const aiRes = await llm.complete({
                systemPrompt: `You are StudeQ Academic Performance Coach. Analyze the student's exact quiz metrics and give concise, concrete, non-generic study coaching.
Return ONLY valid JSON:
{
  "summary": "1-2 sentence direct assessment referencing their actual score/topics",
  "dos": ["Concrete action 1 to do next", "Concrete action 2", "Concrete action 3"],
  "donts": ["Specific exam habit/mistake 1 to avoid", "Specific mistake 2"],
  "focusPlan": "Short 3-step next study plan"
}`,
                untrustedContext: metricsSummary,
                userPrompt: "Produce grounded Do's, Don'ts, and a Focus Plan from these exact quiz diagnostics.",
                expectJson: true,
            })

            const data = aiRes?.data || {}
            const dos = Array.isArray(data.dos)
                ? data.dos.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 4)
                : []
            const donts = Array.isArray(data.donts)
                ? data.donts.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 4)
                : []

            if (dos.length > 0 && donts.length > 0 && data.summary) {
                return {
                    summary: String(data.summary).trim(),
                    dos,
                    donts,
                    focusPlan: String(data.focusPlan || fallback.focusPlan).trim(),
                    source: "llm",
                }
            }
            return fallback
        } catch (err) {
            logger.warn("Quiz AI coaching failed, using deterministic fallback:", err.message)
            return fallback
        }
    }

    const submitQuiz = async ({
        id,
        userId,
        answers = {},
        timeSpentSec = 0,
        timedOut = false,
        mode = "full",
    }) => {
        const quiz = await getQuiz({ id, userId })
        const targetQuestions =
            mode === "missed_only" && quiz.lastAttempt?.missedQuestionIds?.length
                ? quiz.questions.filter((q) => quiz.lastAttempt.missedQuestionIds.includes(q.id))
                : quiz.questions

        const graded = gradeQuizSubmission(
            targetQuestions.length ? targetQuestions : quiz.questions,
            answers,
            quiz.markingScheme
        )

        const aiAdvice = await generateResultCoaching({
            quiz,
            graded,
            timeSpentSec,
            timedOut,
        })

        const nextAttemptCount = Number(quiz.attemptCount || 0) + 1
        const prevBest = typeof quiz.bestScore === "number" ? quiz.bestScore : -1
        const nextBest = Math.max(prevBest, graded.percentage)

        const attemptRecord = {
            attemptId: `att-${crypto.randomUUID().slice(0, 8)}`,
            attemptNumber: nextAttemptCount,
            mode,
            ...graded,
            timeSpentSec: Math.max(0, Number(timeSpentSec || 0)),
            timedOut: Boolean(timedOut),
            aiAdvice,
            submittedAt: new Date(),
        }

        const updated = await repo.saveAttempt({
            id,
            userId,
            lastScore: graded.percentage,
            bestScore: nextBest,
            attemptCount: nextAttemptCount,
            attemptStatus: "attempted",
            lastAttempt: attemptRecord,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return { quiz: updated, diagnostics: attemptRecord }
    }

    const resetQuizAttempts = async ({ id, userId }) => {
        await getQuiz({ id, userId })
        const updated = await repo.resetAttempts({ id, userId })
        await cache.delByPrefix(`dash:${userId}:`)
        return updated
    }

    const deleteQuiz = async ({ id, userId }) => {
        const deleted = await repo.deleteOneOwned({ id, userId })
        if (!deleted) throw new ApiError(404, "Quiz not found")
        await cache.delByPrefix(`dash:${userId}:`)
        return deleted
    }

    const createRemediationDeck = async ({ id, userId }) => {
        const quiz = await getQuiz({ id, userId })
        const missedIds = new Set(quiz.lastAttempt?.missedQuestionIds || [])
        const missed = missedIds.size
            ? quiz.questions.filter((q) => missedIds.has(q.id))
            : quiz.questions.slice(0, 3)

        const cards = missed.map((q) => ({
            front: q.prompt,
            back: `${q.options?.[q.correctOption] || ""} — ${q.explanation}`,
            topic: q.topic || "Remediation",
        }))

        return fsrsSvc.createManualDeck({
            userId,
            title: `Remediation: ${quiz.title}`,
            course: quiz.course,
            cards,
        })
    }

    return {
        listQuizzes,
        getQuiz,
        generateQuiz,
        submitQuiz,
        resetQuizAttempts,
        deleteQuiz,
        createRemediationDeck,
    }
}

const defaultQuizService = createQuizService()
export default defaultQuizService
