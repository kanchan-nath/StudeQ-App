import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
    gradeQuizSubmission,
    buildDeterministicCoaching,
    createQuizService,
} from "../services/quizService.js"
import { generateQuizSchema, submitQuizSchema } from "../validators/batch3.validator.js"

const SAMPLE_QUESTIONS = [
    {
        id: "q-1",
        topic: "SN2 Kinetics",
        bloomLevel: "Apply",
        prompt: "Rate law of SN2?",
        options: ["First order", "Second order", "Zero order", "Third order"],
        correctOption: 1,
        explanation: "SN2 is bimolecular.",
        citation: "[p. 2]",
    },
    {
        id: "q-2",
        topic: "Solvents",
        bloomLevel: "Analyze",
        prompt: "Best SN2 solvent?",
        options: ["Water", "DMSO", "Ethanol", "Acetic acid"],
        correctOption: 1,
        explanation: "DMSO is polar aprotic.",
        citation: "[p. 4]",
    },
    {
        id: "q-3",
        topic: "Stereochemistry",
        bloomLevel: "Understand",
        prompt: "SN2 stereochemical outcome?",
        options: ["Retention", "Racemization", "Walden inversion", "No change"],
        correctOption: 2,
        explanation: "Backside attack inverts stereocenter.",
        citation: "[p. 5]",
    },
]

describe("Backend quizService: grading, coaching fallback & validators", () => {
    it("grades +4/-1 negative marking with unattempted = 0 marks", () => {
        const res = gradeQuizSubmission(
            SAMPLE_QUESTIONS,
            { "q-1": 1, "q-2": 0, "q-3": null },
            { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 }
        )
        assert.equal(res.correctCount, 1)
        assert.equal(res.wrongCount, 1)
        assert.equal(res.unattemptedCount, 1)
        assert.equal(res.rawMarks, 3)
        assert.equal(res.maxMarks, 12)
        assert.equal(res.negativeMarksDeducted, 1)
        assert.equal(res.percentage, 25)
        assert.equal(res.accuracyOnAttempted, 50)
        assert.deepEqual(res.unattemptedQuestionIds, ["q-3"])
    })

    it("falls back to deterministic coaching when LLM throws during submitQuiz", async () => {
        const storedQuiz = {
            _id: "quiz-1",
            userId: 42,
            title: "Orgo Quiz",
            course: "Organic Chemistry",
            sourceType: "Topic",
            markingScheme: { positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 },
            attemptCount: 0,
            bestScore: null,
            lastScore: null,
            questions: SAMPLE_QUESTIONS,
            lastAttempt: null,
            attempts: [],
        }

        const mockRepo = {
            findOneOwned: async () => storedQuiz,
            saveAttempt: async ({ lastScore, bestScore, attemptCount, attemptStatus, lastAttempt }) => ({
                ...storedQuiz,
                lastScore,
                bestScore,
                attemptCount,
                attemptStatus,
                lastAttempt,
                attempts: [lastAttempt],
            }),
            resetAttempts: async () => ({
                ...storedQuiz,
                attemptStatus: "unattempted",
                attemptCount: 0,
                lastScore: null,
                bestScore: null,
                lastAttempt: null,
                attempts: [],
            }),
            deleteOneOwned: async () => storedQuiz,
        }

        const failingLlm = {
            complete: async () => {
                throw new Error("Simulated LLM outage")
            },
        }
        const noopCache = { delByPrefix: async () => {} }

        const svc = createQuizService({ repo: mockRepo, llm: failingLlm, cache: noopCache })
        const { quiz, diagnostics } = await svc.submitQuiz({
            id: "quiz-1",
            userId: 42,
            answers: { "q-1": 1, "q-2": 0 },
            timeSpentSec: 120,
            timedOut: true,
            mode: "full",
        })

        assert.equal(quiz.attemptStatus, "attempted")
        assert.equal(quiz.attemptCount, 1)
        assert.equal(diagnostics.rawMarks, 3)
        assert.equal(diagnostics.aiAdvice.source, "rule_fallback")
        assert.ok(diagnostics.aiAdvice.dos.length > 0)
        assert.ok(diagnostics.aiAdvice.donts.length > 0)

        const reset = await svc.resetQuizAttempts({ id: "quiz-1", userId: 42 })
        assert.equal(reset.attemptStatus, "unattempted")
        assert.equal(reset.attemptCount, 0)
        assert.equal(reset.lastAttempt, null)
    })

    it("coerces multipart FormData string fields in generateQuizSchema", () => {
        const parsed = generateQuizSchema.safeParse({
            sourceType: "PDF",
            questionCount: "10",
            timerMode: "per_question",
            secondsPerQuestion: "45",
            positiveMarks: "4",
            negativeMarkingEnabled: "true",
            negativeMarks: "1",
        })
        assert.equal(parsed.success, true)
        assert.equal(parsed.data.questionCount, 10)
        assert.equal(parsed.data.negativeMarkingEnabled, true)
        assert.equal(parsed.data.negativeMarks, 1)
        assert.equal(parsed.data.secondsPerQuestion, 45)
    })

    it("accepts null (unattempted) answers and timing metadata in submitQuizSchema", () => {
        const parsed = submitQuizSchema.safeParse({
            answers: { "q-1": 1, "q-2": null },
            timeSpentSec: 84,
            timedOut: true,
            mode: "missed_only",
        })
        assert.equal(parsed.success, true)
        assert.equal(parsed.data.timedOut, true)
        assert.equal(parsed.data.mode, "missed_only")
    })

    it("buildDeterministicCoaching never returns empty dos or donts", () => {
        const graded = gradeQuizSubmission(SAMPLE_QUESTIONS, { "q-1": 1, "q-2": 1, "q-3": 2 })
        const advice = buildDeterministicCoaching({ graded, markingScheme: { negativeMarkingEnabled: false } })
        assert.ok(advice.dos.length >= 1)
        assert.ok(advice.donts.length >= 1)
        assert.ok(advice.focusPlan.length > 0)
    })

    it("accepts Untimed mode with durationMinutes=0 (number and FormData string) in generateQuizSchema", () => {
        const numParsed = generateQuizSchema.safeParse({
            sourceType: "Topic",
            topic: "JavaScript Closures",
            timerMode: "untimed",
            durationMinutes: 0,
        })
        assert.equal(numParsed.success, true)
        assert.equal(numParsed.data.durationMinutes, 0)

        const strParsed = generateQuizSchema.safeParse({
            sourceType: "YouTube",
            sourceUrl: "https://www.youtube.com/watch?v=XFGGxO34Ka4",
            timerMode: "untimed",
            durationMinutes: "0",
        })
        assert.equal(strParsed.success, true)
        assert.equal(strParsed.data.durationMinutes, 0)
    })

    it("auto-shrinks context and max_completion_tokens on Groq 413 TPM overflow and succeeds on retry", async () => {
        const { createLlmRouter } = await import("../adapters/llm/llmRouter.js")
        const calls = []
        const noopCache = { get: async () => null, set: async () => {}, incr: async () => 0 }

        const router = createLlmRouter({
            keys: ["gsk_test_key_1"],
            models: ["openai/gpt-oss-120b"],
            cache: noopCache,
            clientFactory: () => ({
                chat: {
                    completions: {
                        create: async (payload) => {
                            calls.push(payload)
                            if (calls.length === 1) {
                                const err = new Error(
                                    '413 {"error":{"message":"Request too large for model `openai/gpt-oss-120b` in organization `org_01kqytr6jkfh4bgm782t15s036` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Requested 9798","type":"tokens","code":"rate_limit_exceeded"}}'
                                )
                                err.status = 413
                                throw err
                            }
                            return {
                                choices: [{ message: { content: JSON.stringify({ ok: true }) } }],
                                usage: { total_tokens: 3200 },
                            }
                        },
                    },
                },
            }),
        })

        const hugeContext = "A".repeat(18_000)
        const result = await router.complete({
            systemPrompt: "Return JSON",
            untrustedContext: hugeContext,
            userPrompt: "Build 3 questions",
            maxTokens: 2048,
            expectJson: true,
        })

        assert.equal(calls.length, 2)
        assert.equal(result.data.ok, true)
        assert.ok(
            calls[1].messages[1].content.length < calls[0].messages[1].content.length,
            "Retry prompt must shrink untrusted context"
        )
        assert.ok(
            calls[1].max_completion_tokens < calls[0].max_completion_tokens,
            "Retry must shrink max_completion_tokens"
        )
    })

    it("sanitizes exhausted 413 TPM errors so raw org IDs and key slots never leak to clients", async () => {
        const { createLlmRouter } = await import("../adapters/llm/llmRouter.js")
        const noopCache = { get: async () => null, set: async () => {}, incr: async () => 0 }

        const router = createLlmRouter({
            keys: ["gsk_test_key_1"],
            models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
            cache: noopCache,
            clientFactory: () => ({
                chat: {
                    completions: {
                        create: async () => {
                            const err = new Error(
                                '413 {"error":{"message":"Request too large in organization `org_01kqytr6jkfh4bgm782t15s036` on tokens per minute (TPM): Limit 8000","type":"tokens","code":"rate_limit_exceeded"}}'
                            )
                            err.status = 413
                            throw err
                        },
                    },
                },
            }),
        })

        await assert.rejects(
            () =>
                router.complete({
                    systemPrompt: "Return JSON",
                    untrustedContext: "B".repeat(15_000),
                    userPrompt: "Build quiz",
                    maxTokens: 2048,
                    expectJson: true,
                }),
            (err) => {
                assert.equal(err.statusCode, 413)
                assert.equal(err.code, "LLM_CONTEXT_TOO_LARGE")
                assert.ok(!err.message.includes("org_01kqytr6jkfh4bgm782t15s036"))
                assert.ok(!err.message.includes("key[0]"))
                assert.ok(!err.message.includes("console.groq.com"))
                return true
            }
        )
    })

    it("caps long YouTube transcript context to <= 12,000 chars and scales maxTokens for small quizzes", async () => {
        let capturedLlmArgs = null
        const longSegments = Array.from({ length: 400 }, (_, i) => ({
            startSec: i * 10,
            text: `Lecture segment ${i} discussing JavaScript closures, event loop microtasks, and async await error handling patterns in detail.`,
        }))

        const mockRepo = {
            create: async (doc) => ({ _id: "quiz-yt-1", ...doc }),
        }
        const mockLlm = {
            complete: async (args) => {
                capturedLlmArgs = args
                return {
                    data: {
                        title: "YouTube JS Quiz",
                        questions: SAMPLE_QUESTIONS,
                    },
                }
            },
        }
        const noopCache = { delByPrefix: async () => {} }

        const svc = createQuizService({
            repo: mockRepo,
            llm: mockLlm,
            cache: noopCache,
            youtubeExtractor: async () => ({ title: "JS Deep Dive", segments: longSegments }),
        })

        const saved = await svc.generateQuiz({
            userId: 7,
            sourceType: "YouTube",
            sourceUrl: "https://www.youtube.com/watch?v=XFGGxO34Ka4",
            questionCount: 3,
            timerMode: "per_question",
            secondsPerQuestion: 15,
        })

        assert.equal(saved.sourceType, "YouTube")
        assert.ok(capturedLlmArgs.untrustedContext.length <= 12_000)
        assert.equal(capturedLlmArgs.maxTokens, 1200)
    })
})
