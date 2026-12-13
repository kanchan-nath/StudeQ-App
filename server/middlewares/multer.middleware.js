import multer from "multer"
import path from "path"
import fs from "fs"
import crypto from "crypto"

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads")

if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true })
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),

    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase()
        const safeName = `${crypto.randomBytes(16).toString("hex")}${ext}`
        cb(null, safeName)
    },
})

const ALLOWED_MIME_TYPES = new Set([
    "application/pdf",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/flac",
    "audio/x-flac",
    "video/webm",
])

const fileFilter = (req, file, cb) => {
    const baseMime = String(file.mimetype || "").split(";")[0].trim().toLowerCase()
    if (ALLOWED_MIME_TYPES.has(baseMime)) {
        cb(null, true)
    } else {
        cb(new Error(`File type not allowed: ${file.mimetype}`), false)
    }
}

const maxUploadBytes = Number(process.env.MAX_UPLOAD_SIZE_MB || 25) * 1024 * 1024

export const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: maxUploadBytes,
        files: 1,
    },
})

export const uploadCapture = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: maxUploadBytes,
        files: 5,
    },
}).fields([
    { name: "file", maxCount: 1 },
    { name: "files", maxCount: 5 },
])
