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

const quizSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        course: { type: String, default: "Organic Chemistry II", index: true },
        title: { type: String, required: true, trim: true },
        durationMinutes: { type: Number, default: 15 },
        lastScore: { type: Number, default: null },
        questions: { type: [quizQuestionSchema], default: [] },
        lastAttempt: {
            totalQuestions: { type: Number, default: 0 },
            correctCount: { type: Number, default: 0 },
            percentage: { type: Number, default: 0 },
            passed: { type: Boolean, default: false },
            topicBreakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
            weakTopics: { type: [mongoose.Schema.Types.Mixed], default: [] },
            missedQuestionIds: { type: [String], default: [] },
            results: { type: [mongoose.Schema.Types.Mixed], default: [] },
            submittedAt: { type: Date, default: null },
        },
    },
    { timestamps: true }
)

quizSchema.index({ userId: 1, course: 1, createdAt: -1 })

export const Quiz = mongoose.models.Quiz || mongoose.model("Quiz", quizSchema)
