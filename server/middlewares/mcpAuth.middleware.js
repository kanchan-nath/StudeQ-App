import defaultMcpAuthService, { MCP_TOKEN_PREFIX, getPublicUrls } from "../services/mcpAuthService.js"
import { getAllowedOrigins } from "../configs/cors.js"

const TRUSTED_MCP_ORIGINS = new Set([
    "https://claude.ai",
    "https://chatgpt.com",
    "https://chat.openai.com",
    "https://platform.openai.com",
])

export const isAllowedMcpOrigin = (origin) => {
    if (!origin) return true
    if (TRUSTED_MCP_ORIGINS.has(origin)) return true
    const configured = getAllowedOrigins()
    if (configured.includes(origin)) return true
    try {
        const parsed = new URL(origin)
        if (
            process.env.NODE_ENV !== "production" &&
            (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
        ) {
            return true
        }
    } catch {
        return false
    }
    return false
}

export const validateMcpOrigin = (req, res, next) => {
    const origin = req.headers?.origin
    if (origin && !isAllowedMcpOrigin(origin)) {
        return res.status(403).json({
            jsonrpc: "2.0",
            error: {
                code: -32001,
                message: "Forbidden Origin header",
            },
            id: null,
        })
    }
    return next()
}

export const normalizeMcpAcceptHeader = (req, _res, next) => {
    const current = String(req.headers?.accept || "")
    const hasJson = current.includes("application/json")
    const hasSse = current.includes("text/event-stream")
    if (!hasJson || !hasSse) {
        const normalized = "application/json, text/event-stream"
        req.headers.accept = normalized
        if (Array.isArray(req.rawHeaders)) {
            let replaced = false
            for (let i = 0; i < req.rawHeaders.length - 1; i += 2) {
                if (req.rawHeaders[i].toLowerCase() === "accept") {
                    req.rawHeaders[i + 1] = normalized
                    replaced = true
                    break
                }
            }
            if (!replaced) {
                req.rawHeaders.push("Accept", normalized)
            }
        }
    }
    return next()
}

export const createVerifyMcpAuth = ({ authSvc = defaultMcpAuthService } = {}) => {
    return async (req, res, next) => {
        const { issuer, mcpResourceUrl, protectedResourceMetadataUrl } = getPublicUrls(req)
        const challenge = `Bearer resource_metadata="${protectedResourceMetadataUrl}", scope="notes:read notes:write"`

        const authHeader = String(req.headers?.authorization || "")
        if (!authHeader.startsWith("Bearer ")) {
            res.setHeader("WWW-Authenticate", challenge)
            return res.status(401).json({
                error: "unauthorized",
                error_description: "Missing Bearer token. Authenticate via OAuth 2.1 or a StudeQ Personal API Token.",
            })
        }

        const rawToken = authHeader.slice("Bearer ".length).trim()
        if (!rawToken) {
            res.setHeader("WWW-Authenticate", challenge)
            return res.status(401).json({
                error: "unauthorized",
                error_description: "Empty Bearer token",
            })
        }

        let authInfo = null
        if (rawToken.startsWith(MCP_TOKEN_PREFIX)) {
            authInfo = await authSvc.verifyPersonalToken(rawToken)
        } else {
            authInfo = await authSvc.verifyOAuthAccessToken(rawToken, {
                expectedIssuer: issuer,
                expectedAudience: mcpResourceUrl,
            })
        }

        if (!authInfo) {
            res.setHeader("WWW-Authenticate", challenge)
            return res.status(401).json({
                error: "invalid_token",
                error_description: "Token is invalid, revoked, or expired",
            })
        }

        req.auth = authInfo
        req.user = authInfo.user || { id: authInfo.userId }
        return next()
    }
}

export const verifyMcpAuth = createVerifyMcpAuth()
