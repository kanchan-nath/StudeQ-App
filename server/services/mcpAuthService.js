import crypto from "crypto"
import jwt from "jsonwebtoken"
import prisma from "../lib/prisma.js"
import { ApiError } from "../utils/Async.js"
import { getEnvConfig } from "../configs/env.js"
import logger from "../logger/index.js"

export const MCP_TOKEN_PREFIX = "sq_mcp_"
export const DEFAULT_MCP_SCOPES = ["notes:read", "notes:write"]
export const ALLOWED_MCP_SCOPES = new Set(["notes:read", "notes:write"])
export const ALLOWED_OAUTH_SCOPES = new Set(["notes:read", "notes:write", "offline_access"])

const AUTH_CODE_TTL_MS = 10 * 60 * 1000
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000

export const hashSecret = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex")

export const generateRandomToken = (bytes = 24) => crypto.randomBytes(bytes).toString("hex")

export const computePkceS256 = (codeVerifier) =>
    crypto.createHash("sha256").update(String(codeVerifier)).digest("base64url")

export const verifyPkceS256 = (codeVerifier, expectedChallenge) => {
    if (!codeVerifier || !expectedChallenge) return false
    const actual = computePkceS256(codeVerifier)
    const aBuf = Buffer.from(actual, "utf8")
    const bBuf = Buffer.from(String(expectedChallenge), "utf8")
    if (aBuf.length !== bBuf.length) return false
    return crypto.timingSafeEqual(aBuf, bBuf)
}

export const isLoopbackHost = (hostname) =>
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"

export const isAllowedRedirectUri = (uri) => {
    try {
        const parsed = new URL(uri)
        if (parsed.hash) return false
        if (parsed.protocol === "https:") return Boolean(parsed.hostname)
        if (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)) return true
        return false
    } catch {
        return false
    }
}

export const matchesRegisteredRedirectUri = (requestedUri, registeredUris = []) => {
    if (!requestedUri || !Array.isArray(registeredUris) || !registeredUris.length) return false
    let reqUrl
    try {
        reqUrl = new URL(requestedUri)
    } catch {
        return false
    }
    if (reqUrl.hash) return false

    for (const candidate of registeredUris) {
        if (candidate === requestedUri) return true
        try {
            const regUrl = new URL(candidate)
            // RFC 8252 & Claude Code: allow ephemeral ports on loopback redirects
            if (
                reqUrl.protocol === "http:" &&
                regUrl.protocol === "http:" &&
                isLoopbackHost(reqUrl.hostname) &&
                reqUrl.hostname === regUrl.hostname &&
                reqUrl.pathname === regUrl.pathname
            ) {
                return true
            }
        } catch {
            // ignore malformed stored URI
        }
    }
    return false
}

export const parseRequestedScopes = (scopeString) => {
    const raw = String(scopeString || "")
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    const filtered = raw.filter((s) => ALLOWED_OAUTH_SCOPES.has(s))
    return filtered.length ? Array.from(new Set(filtered)) : [...DEFAULT_MCP_SCOPES]
}

export const getPublicUrls = (req) => {
    const env = getEnvConfig()
    const proto = req?.headers?.["x-forwarded-proto"]?.split(",")[0]?.trim() || req?.protocol || "https"
    const host = req?.headers?.["x-forwarded-host"]?.split(",")[0]?.trim() || req?.get?.("host") || "localhost:3000"
    const inferredApi = `${proto}://${host}`.replace(/\/+$/, "")
    const apiBaseUrl = env.publicApiUrl || inferredApi
    const appBaseUrl = env.publicAppUrl || "http://localhost:5173"
    return {
        apiBaseUrl,
        appBaseUrl,
        issuer: apiBaseUrl,
        mcpResourceUrl: `${apiBaseUrl}/mcp`,
        protectedResourceMetadataUrl: `${apiBaseUrl}/.well-known/oauth-protected-resource/mcp`,
    }
}

export const getMcpSigningSecret = () => {
    const { mcpAccessTokenSecret } = getEnvConfig()
    return mcpAccessTokenSecret || process.env.ACCESS_TOKEN_SECRET || "studeq-mcp-dev-secret"
}

export const createMcpAuthService = ({ prismaClient = prisma, now = () => new Date() } = {}) => {
    const createPersonalToken = async ({ userId, name, scopes = DEFAULT_MCP_SCOPES, expiresInDays = null }) => {
        const cleanScopes = Array.from(new Set(scopes.filter((s) => ALLOWED_MCP_SCOPES.has(s))))
        if (!cleanScopes.length) {
            throw new ApiError(400, "At least one valid MCP scope is required")
        }

        const secretPart = generateRandomToken(24)
        const rawToken = `${MCP_TOKEN_PREFIX}${secretPart}`
        const tokenPrefix = `${MCP_TOKEN_PREFIX}${secretPart.slice(0, 8)}`
        const tokenHash = hashSecret(rawToken)
        const expiresAt = expiresInDays ? new Date(now().getTime() + expiresInDays * 24 * 60 * 60 * 1000) : null

        const record = await prismaClient.mcpApiToken.create({
            data: {
                userId,
                name: name.trim(),
                tokenPrefix,
                tokenHash,
                scopes: cleanScopes,
                expiresAt,
            },
            select: {
                id: true,
                name: true,
                tokenPrefix: true,
                scopes: true,
                lastUsedAt: true,
                expiresAt: true,
                revokedAt: true,
                createdAt: true,
            },
        })

        return {
            token: rawToken,
            tokenMeta: record,
        }
    }

    const listPersonalTokens = async ({ userId }) => {
        return prismaClient.mcpApiToken.findMany({
            where: { userId, revokedAt: null },
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                name: true,
                tokenPrefix: true,
                scopes: true,
                lastUsedAt: true,
                expiresAt: true,
                createdAt: true,
            },
        })
    }

    const revokePersonalToken = async ({ userId, tokenId }) => {
        const existing = await prismaClient.mcpApiToken.findFirst({
            where: { id: tokenId, userId, revokedAt: null },
        })
        if (!existing) {
            throw new ApiError(404, "MCP API token not found")
        }
        await prismaClient.mcpApiToken.update({
            where: { id: existing.id },
            data: { revokedAt: now() },
        })
        return { id: existing.id, revoked: true }
    }

    const verifyPersonalToken = async (rawToken) => {
        if (!rawToken || !rawToken.startsWith(MCP_TOKEN_PREFIX)) return null
        const tokenHash = hashSecret(rawToken)
        const record = await prismaClient.mcpApiToken.findUnique({
            where: { tokenHash },
            include: {
                user: {
                    select: { id: true, name: true, email: true, planId: true },
                },
            },
        })
        if (!record || record.revokedAt) return null
        if (record.expiresAt && record.expiresAt.getTime() <= now().getTime()) return null

        // Non-fatal lastUsedAt touch
        try {
            await prismaClient.mcpApiToken.update({
                where: { id: record.id },
                data: { lastUsedAt: now() },
            })
        } catch (err) {
            logger.error("Failed updating MCP token lastUsedAt:", err)
        }

        return {
            token: rawToken,
            clientId: `pat:${record.id}`,
            scopes: record.scopes,
            userId: record.userId,
            user: record.user,
            authMethod: "personal_api_token",
        }
    }

    const registerOAuthClient = async (payload) => {
        const invalidUris = payload.redirect_uris.filter((u) => !isAllowedRedirectUri(u))
        if (invalidUris.length) {
            throw new ApiError(400, `Invalid redirect_uri: ${invalidUris[0]}`)
        }

        const clientId = `sq_oauth_${generateRandomToken(16)}`
        const created = await prismaClient.oAuthClient.create({
            data: {
                clientId,
                clientName: payload.client_name || "MCP Client",
                redirectUris: payload.redirect_uris,
                grantTypes: payload.grant_types || ["authorization_code", "refresh_token"],
                responseTypes: payload.response_types || ["code"],
                tokenEndpointAuthMethod: "none",
                applicationType: payload.application_type || "web",
            },
        })

        return {
            client_id: created.clientId,
            client_name: created.clientName,
            redirect_uris: created.redirectUris,
            grant_types: created.grantTypes,
            response_types: created.responseTypes,
            token_endpoint_auth_method: created.tokenEndpointAuthMethod,
            application_type: created.applicationType,
            client_id_issued_at: Math.floor(created.createdAt.getTime() / 1000),
        }
    }

    const getOAuthClient = async (clientId) => {
        if (!clientId) return null
        return prismaClient.oAuthClient.findUnique({ where: { clientId } })
    }

    const validateAuthorizeRequest = async (params) => {
        const client = await getOAuthClient(params.client_id)
        if (!client) {
            throw new ApiError(400, "Unknown OAuth client_id")
        }
        if (!matchesRegisteredRedirectUri(params.redirect_uri, client.redirectUris)) {
            throw new ApiError(400, "redirect_uri is not registered for this client")
        }
        const scopes = parseRequestedScopes(params.scope)
        return { client, scopes }
    }

    const approveOrDenyAuthorization = async ({ userId, params, issuer }) => {
        const { client, scopes } = await validateAuthorizeRequest(params)
        const target = new URL(params.redirect_uri)

        if (params.decision === "deny") {
            target.searchParams.set("error", "access_denied")
            target.searchParams.set("error_description", "The user denied the authorization request")
            if (params.state) target.searchParams.set("state", params.state)
            target.searchParams.set("iss", issuer)
            return { redirectUrl: target.toString(), approved: false }
        }

        const rawCode = `sq_code_${generateRandomToken(24)}`
        await prismaClient.oAuthAuthorizationCode.create({
            data: {
                codeHash: hashSecret(rawCode),
                clientId: client.clientId,
                userId,
                redirectUri: params.redirect_uri,
                scopes,
                codeChallenge: params.code_challenge,
                codeChallengeMethod: "S256",
                resource: params.resource || null,
                state: params.state || null,
                expiresAt: new Date(now().getTime() + AUTH_CODE_TTL_MS),
            },
        })

        target.searchParams.set("code", rawCode)
        if (params.state) target.searchParams.set("state", params.state)
        target.searchParams.set("iss", issuer)
        return { redirectUrl: target.toString(), approved: true }
    }

    const issueOAuthTokens = async ({ userId, clientId, scopes, resource, issuer, defaultResource }) => {
        const aud = (resource || defaultResource).replace(/\/+$/, "")
        const accessToken = jwt.sign(
            {
                sub: String(userId),
                userId,
                client_id: clientId,
                scope: scopes.join(" "),
                scopes,
                type: "mcp_oauth",
            },
            getMcpSigningSecret(),
            {
                issuer,
                audience: aud,
                expiresIn: ACCESS_TOKEN_TTL_SECONDS,
            }
        )

        const rawRefresh = `sq_rt_${generateRandomToken(28)}`
        await prismaClient.oAuthRefreshToken.create({
            data: {
                tokenHash: hashSecret(rawRefresh),
                clientId,
                userId,
                scopes,
                resource: aud,
                expiresAt: new Date(now().getTime() + REFRESH_TOKEN_TTL_MS),
            },
        })

        return {
            access_token: accessToken,
            token_type: "Bearer",
            expires_in: ACCESS_TOKEN_TTL_SECONDS,
            refresh_token: rawRefresh,
            scope: scopes.join(" "),
        }
    }

    const exchangeAuthorizationCode = async ({ code, clientId, redirectUri, codeVerifier, resource, issuer, defaultResource }) => {
        if (!code || !codeVerifier || !redirectUri) {
            return { error: "invalid_request", error_description: "code, redirect_uri, and code_verifier are required" }
        }

        const codeHash = hashSecret(code)
        const record = await prismaClient.oAuthAuthorizationCode.findUnique({ where: { codeHash } })
        if (!record) {
            return { error: "invalid_grant", error_description: "Authorization code is invalid" }
        }
        if (record.consumedAt) {
            return { error: "invalid_grant", error_description: "Authorization code has already been used" }
        }
        if (record.expiresAt.getTime() <= now().getTime()) {
            return { error: "invalid_grant", error_description: "Authorization code has expired" }
        }
        if (clientId && record.clientId !== clientId) {
            return { error: "invalid_grant", error_description: "client_id mismatch" }
        }
        if (record.redirectUri !== redirectUri) {
            return { error: "invalid_grant", error_description: "redirect_uri mismatch" }
        }
        if (!verifyPkceS256(codeVerifier, record.codeChallenge)) {
            return { error: "invalid_grant", error_description: "PKCE code_verifier verification failed" }
        }

        await prismaClient.oAuthAuthorizationCode.update({
            where: { id: record.id },
            data: { consumedAt: now() },
        })

        const tokens = await issueOAuthTokens({
            userId: record.userId,
            clientId: record.clientId,
            scopes: record.scopes,
            resource: resource || record.resource,
            issuer,
            defaultResource,
        })
        return { tokens }
    }

    const rotateRefreshToken = async ({ refreshToken, clientId, resource, issuer, defaultResource }) => {
        if (!refreshToken) {
            return { error: "invalid_request", error_description: "refresh_token is required" }
        }

        const tokenHash = hashSecret(refreshToken)
        const record = await prismaClient.oAuthRefreshToken.findUnique({ where: { tokenHash } })
        if (!record || record.revokedAt || record.expiresAt.getTime() <= now().getTime()) {
            return { error: "invalid_grant", error_description: "Refresh token is invalid or expired" }
        }
        if (clientId && record.clientId !== clientId) {
            return { error: "invalid_grant", error_description: "client_id mismatch" }
        }

        await prismaClient.oAuthRefreshToken.update({
            where: { id: record.id },
            data: { revokedAt: now() },
        })

        const tokens = await issueOAuthTokens({
            userId: record.userId,
            clientId: record.clientId,
            scopes: record.scopes,
            resource: resource || record.resource,
            issuer,
            defaultResource,
        })
        return { tokens }
    }

    const verifyOAuthAccessToken = async (rawToken, { expectedIssuer, expectedAudience }) => {
        try {
            const decoded = jwt.verify(rawToken, getMcpSigningSecret(), {
                issuer: expectedIssuer,
                audience: expectedAudience,
            })
            if (decoded?.type !== "mcp_oauth" || !decoded?.userId) return null
            const user = await prismaClient.user.findUnique({
                where: { id: Number(decoded.userId) },
                select: { id: true, name: true, email: true, planId: true },
            })
            if (!user) return null
            const scopes = Array.isArray(decoded.scopes)
                ? decoded.scopes
                : String(decoded.scope || "")
                      .split(/\s+/)
                      .filter(Boolean)
            return {
                token: rawToken,
                clientId: decoded.client_id || "oauth_client",
                scopes,
                userId: user.id,
                user,
                authMethod: "oauth2",
            }
        } catch {
            return null
        }
    }

    return {
        createPersonalToken,
        listPersonalTokens,
        revokePersonalToken,
        verifyPersonalToken,
        registerOAuthClient,
        getOAuthClient,
        validateAuthorizeRequest,
        approveOrDenyAuthorization,
        exchangeAuthorizationCode,
        rotateRefreshToken,
        verifyOAuthAccessToken,
    }
}

const defaultMcpAuthService = createMcpAuthService()
export default defaultMcpAuthService
