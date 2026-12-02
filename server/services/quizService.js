import crypto from "crypto"
import defaultLlmRouter from "../adapters/llm/llmRouter.js"
import defaultRedisAdapter from "../adapters/cache/redisAdapter.js"
import { quizRepository } from "../repositories/batch3.repository.js"
import defaultFsrsService from "./fsrsService.js"
import { ApiError } from "../utils/Async.js"

/**
 * Pure quiz grading & weakness remediation calculator matching Batch 5 Diagnostics UI.
 */
export const gradeQuizSubmission = (questions = [], answers = {}) => {
    if (!questions.length) {
        return {
            totalQuestions: 0,
            correctCount: 0,
            percentage: 0,
            passed: false,
            topicBreakdown: [],
            weakTopics: [],
            missedQuestionIds: [],
            results: [],
        }
    }

    let correctCount = 0
    const topicStats = new Map()
    const missedQuestionIds = []
    const results = []

    for (const q of questions) {
        const picked = answers[q.id]
        const isCorrect =
            picked !== undefined &&
            picked !== null &&
            String(picked) === String(q.correctOption)

        if (isCorrect) correctCount += 1
        else missedQuestionIds.push(q.id)

        const topic = q.topic || "General"
        const stats = topicStats.get(topic) || { topic, total: 0, correct: 0 }
        stats.total += 1
        if (isCorrect) stats.correct += 1
        topicStats.set(topic, stats)

        results.push({
            questionId: q.id,
            topic,
            bloomLevel: q.bloomLevel || "Apply",
            selectedOption: picked ?? null,
            correctOption: q.correctOption,
            isCorrect,
            explanation: q.explanation || "",
            citation: q.citation || "",
        })
    }

    const percentage = Math.round((correctCount / questions.length) * 100)
    const topicBreakdown = Array.from(topicStats.values()).map((t) => ({
        ...t,
        accuracy: Math.round((t.correct / t.total) * 100),
    }))
    const weakTopics = topicBreakdown
        .filter((t) => t.accuracy < 70)
        .sort((a, b) => a.accuracy - b.accuracy)

    return {
        totalQuestions: questions.length,
        correctCount,
        percentage,
        passed: percentage >= 70,
        topicBreakdown,
        weakTopics,
        missedQuestionIds,
        results,
    }
}

export const createQuizService = ({
    repo = quizRepository,
    llm = defaultLlmRouter,
    fsrsSvc = defaultFsrsService,
    cache = defaultRedisAdapter,
} = {}) => {
    const listQuizzes = ({ userId, course = "All Courses" }) =>
        repo.findByUser({ userId, course })

    const getQuiz = async ({ id, userId }) => {
        const quiz = await repo.findOneOwned({ id, userId })
        if (!quiz) throw new ApiError(404, "Quiz not found")
        return quiz
    }

    const generateQuiz = async ({
        userId,
        title,
        topic,
        course = "Organic Chemistry II",
        bloomLevel = "Apply",
        questionCount = 5,
    }) => {
        const aiRes = await llm.complete({
            systemPrompt: `Generate ${questionCount} multiple-choice academic exam questions at Bloom's Taxonomy level "${bloomLevel}".
Return ONLY valid JSON:
{
  "title": "Quiz Title",
  "questions": [
    {
      "topic": "Specific subtopic",
      "bloomLevel": "${bloomLevel}",
      "prompt": "Question stem",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctOption": 0,
      "explanation": "Concise grounded rationale",
      "citation": "Source ref [p. 1]"
    }
  ]
}`,
            untrustedContext: topic,
            userPrompt: `Build ${questionCount} rigorous questions for course "${course}".`,
            expectJson: true,
        })

        const payload = aiRes?.data || {}
        const rawQuestions = Array.isArray(payload.questions) ? payload.questions : []
        if (!rawQuestions.length) {
            throw new ApiError(502, "Quiz generation returned empty questions")
        }

        const questions = rawQuestions.map((q) => ({
            id: `q-${crypto.randomUUID().slice(0, 8)}`,
            topic: q.topic || topic.slice(0, 40),
            bloomLevel: ["Remember", "Understand", "Apply", "Analyze"].includes(q.bloomLevel)
                ? q.bloomLevel
                : bloomLevel,
            prompt: q.prompt,
            options: Array.isArray(q.options) && q.options.length >= 2 ? q.options : ["True", "False"],
            correctOption: Number(q.correctOption || 0),
            explanation: q.explanation || "",
            citation: q.citation || "",
        }))

        const saved = await repo.create({
            userId: Number(userId),
            course: course && course !== "All Courses" ? course : "Organic Chemistry II",
            title: title || payload.title || `${topic.slice(0, 40)} Assessment`,
            durationMinutes: Math.max(5, questions.length * 2),
            questions,
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return saved
    }

    const submitQuiz = async ({ id, userId, answers }) => {
        const quiz = await getQuiz({ id, userId })
        const graded = gradeQuizSubmission(quiz.questions, answers)
        const updated = await repo.saveAttempt({
            id,
            userId,
            lastScore: graded.percentage,
            lastAttempt: {
                ...graded,
                submittedAt: new Date(),
            },
        })
        await cache.delByPrefix(`dash:${userId}:`)
        return { quiz: updated, diagnostics: graded }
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

    return { listQuizzes, getQuiz, generateQuiz, submitQuiz, createRemediationDeck }
}

const defaultQuizService = createQuizService()
export default defaultQuizService
