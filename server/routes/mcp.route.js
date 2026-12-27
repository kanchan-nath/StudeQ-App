import { Router } from "express"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import { mcpLimiter } from "../middlewares/rateLimiter.middleware.js"
import {
    validateMcpOrigin,
    normalizeMcpAcceptHeader,
    verifyMcpAuth,
} from "../middlewares/mcpAuth.middleware.js"
import { createStudeQMcpServer } from "../services/mcpServerFactory.js"
import defaultMcpToolsService from "../services/mcpToolsService.js"
import logger from "../logger/index.js"

const methodNotAllowed = (_req, res) => {
    return res.status(405).json({
        jsonrpc: "2.0",
        error: {
            code: -32000,
            message: "Method not allowed in stateless MCP mode",
        },
        id: null,
    })
}

export const createMcpRouter = ({
    authMiddleware = verifyMcpAuth,
    toolsSvc = defaultMcpToolsService,
    limiter = mcpLimiter,
} = {}) => {
    const router = Router()

    router.use(validateMcpOrigin)
    if (limiter) {
        router.use(limiter)
    }

    router.post("/", normalizeMcpAcceptHeader, authMiddleware, async (req, res) => {
        const server = createStudeQMcpServer({ authInfo: req.auth, toolsSvc })
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        })

        res.on("close", () => {
            try {
                transport.close()
                server.close()
            } catch {
                // non-fatal cleanup
            }
        })

        try {
            await server.connect(transport)
            await transport.handleRequest(req, res, req.body)
        } catch (err) {
            logger.error("MCP Streamable HTTP request failed:", err)
            if (!res.headersSent) {
                res.status(500).json({
                    jsonrpc: "2.0",
                    error: {
                        code: -32603,
                        message: "Internal MCP server error",
                    },
                    id: null,
                })
            }
        }
    })

    router.get("/", authMiddleware, methodNotAllowed)
    router.delete("/", authMiddleware, methodNotAllowed)

    return router
}

export default createMcpRouter()
