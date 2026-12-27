import express from "express"
import cookieParser from "cookie-parser"
import cors from "cors"
import helmet from "helmet"
import { generalLimiter } from "./middlewares/rateLimiter.middleware.js"
import { getAllowedOrigins } from "./configs/cors.js"

import healthRouter from "./routes/health.route.js"
import webhookRouter from "./routes/webhook.route.js"
import authRouter from "./routes/auth.route.js"
import workspaceCoreRouter from "./routes/workspaceCore.route.js"
import folderRouter from "./routes/folder.route.js"
import notesRouter from "./routes/notes.route.js"
import ragRouter from "./routes/rag.route.js"
import podcastsRouter from "./routes/podcasts.route.js"
import flashcardsRouter from "./routes/flashcards.route.js"
import quizzesRouter from "./routes/quizzes.route.js"
import planningRouter from "./routes/planning.route.js"
import roomsRouter from "./routes/rooms.route.js"
import billingRouter from "./routes/billing.route.js"
import aiStudioRouter from "./routes/aiStudio.route.js"
import notificationRouter from "./routes/notification.route.js"
import mcpWellKnownRouter from "./routes/mcpWellKnown.route.js"
import oauthPublicRouter, { createOAuthApiRouter } from "./routes/oauth.route.js"
import mcpTokensRouter from "./routes/mcpTokens.route.js"
import mcpRouter from "./routes/mcp.route.js"

/**
 * Constructs Express application with strict webhook raw-body ordering before express.json().
 * Supports injecting custom test or feature mount hooks without side-effect pollution.
 */
export const createApp = ({
    mountFeatureRoutes = null,
    rawWebhookRouter = webhookRouter,
    mountDefaults = true,
} = {}) => {
    const app = express()

    app.set("trust proxy", 1)
    app.use(
        helmet({
            crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
        })
    )

    const allowOrigins = getAllowedOrigins()
    app.use(
        cors({
            origin: allowOrigins.length ? allowOrigins : false,
            credentials: true,
            exposedHeaders: ["Mcp-Session-Id", "MCP-Protocol-Version"],
        })
    )

    // Raw body webhooks MUST mount before express.json() so HMAC signature hashes exact bytes
    if (rawWebhookRouter) {
        app.use("/api", rawWebhookRouter)
    }

    app.use(express.json({ limit: "20mb" }))
    app.use(express.urlencoded({ extended: true, limit: "20mb" }))
    app.use(cookieParser())

    // Mount liveness/health and OAuth/OpenAI well-known discovery BEFORE rate limiter
    // Well-known OAuth metadata (RFC 9728 / RFC 8414) is public and must allow browser CORS
    app.use("/api/health", healthRouter)
    app.use("/.well-known", cors({ origin: "*" }), mcpWellKnownRouter)

    app.use(generalLimiter)

    if (typeof mountFeatureRoutes === "function") {
        mountFeatureRoutes(app)
    }

    if (mountDefaults) {
        const mcpCors = cors({
            origin: (origin, cb) => {
                if (
                    !origin ||
                    allowOrigins.includes(origin) ||
                    origin === "https://chatgpt.com" ||
                    origin === "https://chat.openai.com" ||
                    origin === "https://claude.ai" ||
                    origin === "https://platform.openai.com"
                ) {
                    return cb(null, true)
                }
                return cb(null, false)
            },
            credentials: true,
            exposedHeaders: ["Mcp-Session-Id", "MCP-Protocol-Version", "WWW-Authenticate"],
        })
        app.use("/mcp", mcpCors, mcpRouter)
        app.use("/oauth", mcpCors, oauthPublicRouter)
        app.use("/api/oauth", createOAuthApiRouter())
        app.use("/api/mcp-tokens", mcpTokensRouter)
        app.use("/api/auth", authRouter)
        app.use("/api/user", authRouter)
        app.use("/api", workspaceCoreRouter)
        app.use("/api/folders", folderRouter)
        app.use("/api", notesRouter)
        app.use("/api/rag", ragRouter)
        app.use("/api/documents", ragRouter)
        app.use("/api/podcasts", podcastsRouter)
        app.use("/api/flashcards", flashcardsRouter)
        app.use("/api/quizzes", quizzesRouter)
        app.use("/api/quiz", quizzesRouter)
        app.use("/api", planningRouter)
        app.use("/api/rooms", roomsRouter)
        app.use("/api/study-room", roomsRouter)
        app.use("/api/billing", billingRouter)
        app.use("/api/credits", billingRouter)
        app.use("/api", aiStudioRouter)
        app.use("/api/notifications", notificationRouter)
    }

    app.use((req, res) => {
        res.status(404).json({
            success: false,
            message: "Route not found",
        })
    })

    app.use((err, req, res, _next) => {
        let statusCode = err.statusCode || 500
        let code = err.code
        let message = err.message || "Internal Server Error"

        if (err.name === "MulterError") {
            statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400
            code = err.code
            message =
                err.code === "LIMIT_FILE_SIZE"
                    ? `File exceeds maximum allowed upload size of ${process.env.MAX_UPLOAD_SIZE_MB || 20} MB.`
                    : err.message
        } else if (typeof err.message === "string" && err.message.startsWith("File type not allowed:")) {
            statusCode = 400
            code = "UNSUPPORTED_FILE_TYPE"
        }

        res.status(statusCode).json({
            success: false,
            ...(code ? { code } : {}),
            message,
            ...(err.errors?.length ? { errors: err.errors } : {}),
            ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
        })
    })

    return app
}

const app = createApp()
export { app }
