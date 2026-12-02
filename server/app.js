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
import notesRouter from "./routes/notes.route.js"
import ragRouter from "./routes/rag.route.js"
import podcastsRouter from "./routes/podcasts.route.js"
import flashcardsRouter from "./routes/flashcards.route.js"
import quizzesRouter from "./routes/quizzes.route.js"
import planningRouter from "./routes/planning.route.js"
import roomsRouter from "./routes/rooms.route.js"
import billingRouter from "./routes/billing.route.js"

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
    app.use(helmet())

    const allowOrigins = getAllowedOrigins()
    app.use(
        cors({
            origin: allowOrigins.length ? allowOrigins : false,
            credentials: true,
        })
    )

    // Raw body webhooks MUST mount before express.json() so HMAC signature hashes exact bytes
    if (rawWebhookRouter) {
        app.use("/api", rawWebhookRouter)
    }

    app.use(express.json({ limit: "20mb" }))
    app.use(express.urlencoded({ extended: true, limit: "20mb" }))
    app.use(cookieParser())

    // Mount liveness/health BEFORE rate limiter so health probes never stall on Redis
    app.use("/api/health", healthRouter)

    app.use(generalLimiter)

    if (typeof mountFeatureRoutes === "function") {
        mountFeatureRoutes(app)
    }

    if (mountDefaults) {
        app.use("/api/auth", authRouter)
        app.use("/api/user", authRouter)
        app.use("/api", workspaceCoreRouter)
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
    }

    app.use((req, res) => {
        res.status(404).json({
            success: false,
            message: "Route not found",
        })
    })

    app.use((err, req, res, _next) => {
        const statusCode = err.statusCode || 500
        res.status(statusCode).json({
            success: false,
            ...(err.code ? { code: err.code } : {}),
            message: err.message || "Internal Server Error",
            ...(err.errors?.length ? { errors: err.errors } : {}),
            ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
        })
    })

    return app
}

const app = createApp()
export { app }
