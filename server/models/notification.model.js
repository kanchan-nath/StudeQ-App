import mongoose from "mongoose"

const notificationSchema = new mongoose.Schema(
    {
        userId: { type: Number, required: true, index: true },
        type: {
            type: String,
            enum: [
                "synthesis_completed",
                "synthesis_failed",
                "flashcard_completed",
                "flashcard_failed",
                "rag_completed",
                "rag_failed",
                "room_invite",
                "room_mention",
                "room_timer",
                "room_battle",
                "timetable_reminder",
                "system",
            ],
            default: "system",
        },
        title: { type: String, required: true, trim: true },
        message: { type: String, required: true, trim: true },
        link: { type: String, default: "/notes" },
        read: { type: Boolean, default: false, index: true },
        meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    { timestamps: true }
)

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 })

export const Notification =
    mongoose.models.Notification || mongoose.model("Notification", notificationSchema)
