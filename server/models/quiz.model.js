import mongoose from "mongoose"

const quizQuestionSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        topic: { type: String, default: "General" },
        bloomLevel: {
            type: String,
            enum: ["Remember", "Understand", "Apply", "Analyze"],
            default: "Apply",
        },
        prompt: { type: String, required: true },
        options: { type: [String], required: true },
        correctOption: { type: Number, required: true },
        explanation: { type: String, default: "" },
        citation: { type: String, default: "" },
    },
    { _id: false }
)

const aiAdviceSchema = new mongoose.Schema(
    {
        summary: { type: String, default: "" },
        dos: { type: [String], default: [] },
        donts: { type: [String], default: [] },
        focusPlan: { type: String, default: "" },
        source: { type: String, enum: ["llm", "rule_fallback"], default: "rule_fallback" },
    },
    { _id: false }
)

const quizAttemptSchema = new mongoose.Schema(
    {
        attemptId: { type: String, default: "" },
        attemptNumber: { type: Number, default: 1 },
        mode: { type: String, enum: ["full", "missed_only"], default: "full" },
        totalQuestions: { type: Number, default: 0 },
        attemptedCount: { type: Number, default: 0 },
        unattemptedCount: { type: Number, default: 0 },
        correctCount: { type: Number, default: 0 },
        wrongCount: { type: Number, default: 0 },
        rawMarks: { type: Number, default: 0 },
        maxMarks: { type: Number, default: 0 },
        negativeMarksDeducted: { type: Number, default: 0 },
        percentage: { type: Number, default: 0 },
        accuracyOnAttempted: { type: Number, default: 0 },
        passed: { type: Boolean, default: false },
        timeSpentSec: { type: Number, default: 0 },
        timedOut: { type: Boolean, default: false },
        topicBreakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
        weakTopics: { type: [mongoose.Schema.Types.Mixed], default: [] },
        missedQuestionIds: { type: [String], default: [] },
        unattemptedQuestionIds: { type: [String], default: [] },
        results: { type: [mongoose.Schema.Types.Mixed], default: [] },
        aiAdvice: { type: aiAdviceSchema, default: null },
        submittedAt: { type: Date, default: null },
    },
    { _id: false }
)

const quizSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "General", index: true },
        title: { type: String, required: true, trim: true },
        sourceType: {
            type: String,
            enum: ["Topic", "PDF", "YouTube", "Audio Rec", "Paste", "Note"],
            default: "Topic",
        },
        sourceLabel: { type: String, default: "" },
        sourceUrl: { type: String, default: "" },
        timerMode: {
            type: String,
            enum: ["total", "per_question", "untimed"],
            default: "total",
        },
        durationMinutes: { type: Number, default: 15 },
        secondsPerQuestion: { type: Number, default: 60 },
        markingScheme: {
            positiveMarks: { type: Number, default: 1 },
            negativeMarkingEnabled: { type: Boolean, default: false },
            negativeMarks: { type: Number, default: 0 },
        },
        attemptStatus: {
            type: String,
            enum: ["unattempted", "attempted"],
            default: "unattempted",
            index: true,
        },
        attemptCount: { type: Number, default: 0 },
        lastScore: { type: Number, default: null },
        bestScore: { type: Number, default: null },
        questions: { type: [quizQuestionSchema], default: [] },
        lastAttempt: { type: quizAttemptSchema, default: null },
        attempts: { type: [quizAttemptSchema], default: [] },
    },
    { timestamps: true }
)

quizSchema.index({ userId: 1, course: 1, createdAt: -1 })

export const Quiz = mongoose.models.Quiz || mongoose.model("Quiz", quizSchema)
