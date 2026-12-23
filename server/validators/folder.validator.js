import { z } from "zod"
import mongoose from "mongoose"

const objectIdString = z
    .string()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), "Invalid ID format")

export const folderIdParamSchema = z.object({
    id: objectIdString,
})

export const createFolderSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "Folder name is required")
        .max(60, "Folder name must be 60 characters or fewer"),
    color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a valid 6-digit hex code")
        .optional()
        .default("#7c3aed"),
    parentId: objectIdString.nullable().optional().default(null),
})

export const updateFolderSchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(1, "Folder name cannot be empty")
            .max(60, "Folder name must be 60 characters or fewer")
            .optional(),
        color: z
            .string()
            .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a valid 6-digit hex code")
            .optional(),
        parentId: objectIdString.nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field (name, color, or parentId) is required",
    })
