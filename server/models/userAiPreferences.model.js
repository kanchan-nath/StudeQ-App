import mongoose from "mongoose"

const userAiPreferencesSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, unique: true, index: true },
        memoryItems: { type: [String], default: [] },
        customRules: { type: String, default: "", maxlength: 2000 },
        defaultPersona: {
            type: String,
            enum: ["mentor", "professor", "buddy", "coach"],
            default: "mentor",
        },
        guidedModeDefault: { type: Boolean, default: false },
        defaultLanguage: { type: String, default: "en", maxlength: 24 },
        redeemedPromoCodes: { type: [String], default: [] },
    },
    { timestamps: true }
)

export const UserAiPreferences =
    mongoose.models.UserAiPreferences ||
    mongoose.model("UserAiPreferences", userAiPreferencesSchema)
