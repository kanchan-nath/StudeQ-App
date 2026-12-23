import mongoose from "mongoose"

const folderSchema = new mongoose.Schema(
    {
        userId: {
            type: Number,
            required: true,
            index: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 60,
        },
        color: {
            type: String,
            default: "#7c3aed",
            match: /^#[0-9a-fA-F]{6}$/,
        },
        parentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Folder",
            default: null,
            index: true,
        },
    },
    { timestamps: true }
)

folderSchema.index({ userId: 1, name: 1, parentId: 1 }, { unique: true })

export const Folder = mongoose.models.Folder || mongoose.model("Folder", folderSchema)
