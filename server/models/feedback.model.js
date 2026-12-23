import mongoose from "mongoose"

const userFeedbackSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        category: {
            type: String,
            enum: ["bug", "feature", "content", "billing", "other"],
            default: "feature",
        },
        rating: { type: Number, min: 1, max: 5, default: 5 },
        message: { type: String, required: true, trim: true, maxlength: 2000 },
        pageContext: { type: String, default: "settings", maxlength: 200 },
    },
    { timestamps: true }
)

export const UserFeedback =
    mongoose.models.UserFeedback || mongoose.model("UserFeedback", userFeedbackSchema)
