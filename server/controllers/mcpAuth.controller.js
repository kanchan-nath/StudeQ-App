import { asyncHandler } from "../utils/asyncHandler.js"
import { ApiError, ApiResponse } from "../utils/Async.js"
import { getEnvConfig } from "../configs/env.js"
import defaultMcpAuthService, { getPublicUrls } from "../services/mcpAuthService.js"
import {
    createMcpTokenSchema,
    oauthRegisterSchema,
    oauthAuthorizeQuerySchema,
    oauthDecisionSchema,
    oauthTokenBodySchema,
} from "../validators/mcp.validator.js"

export const createMcpAuthController = ({ authSvc = defaultMcpAuthService } = {}) => {
    const getProtectedResourceMetadata = asyncHandler(async (req, res) => {
        const { issuer, mcpResourceUrl, appBaseUrl } = getPublicUrls(req)
        return res.status(200).json({
            resource: mcpResourceUrl,
            authorization_servers: [issuer],
            scopes_supported: ["notes:read", "notes:write"],
            bearer_methods_supported: ["header"],
            resource_name: "StudeQ Remote MCP",
            resource_documentation: `${appBaseUrl}/settings/integrations`,
        })
    })

    const getAuthorizationServerMetadata = asyncHandler(async (req, res) => {
        const { issuer } = getPublicUrls(req)
        return res.status(200).json({
            issuer,
            authorization_endpoint: `${issuer}/oauth/authorize`,
            token_endpoint: `${issuer}/oauth/token`,
            registration_endpoint: `${issuer}/oauth/register`,
            response_types_supported: ["code"],
            grant_types_supported: ["authorization_code", "refresh_token"],
            code_challenge_methods_supported: ["S256"],
            token_endpoint_auth_methods_supported: ["none"],
            authorization_response_iss_parameter_supported: true,
            scopes_supported: ["notes:read", "notes:write", "offline_access"],
        })
    })

    const getOpenAiAppsChallenge = asyncHandler(async (req, res) => {
        const { openaiAppsChallengeToken } = getEnvConfig()
        if (!openaiAppsChallengeToken) {
            return res.status(404).type("text/plain").send("Not configured")
        }
        return res.status(200).type("text/plain").send(openaiAppsChallengeToken)
    })

    const registerOAuthClient = asyncHandler(async (req, res) => {
        const parsed = oauthRegisterSchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            return res.status(400).json({
                error: "invalid_client_metadata",
                error_description: parsed.error.issues.map((e) => e.message).join(", "),
            })
        }
        try {
            const registered = await authSvc.registerOAuthClient(parsed.data)
            return res.status(201).json(registered)
        } catch (err) {
            return res.status(err.statusCode || 400).json({
                error: "invalid_redirect_uri",
                error_description: err.message,
            })
        }
    })

    const authorizeGet = asyncHandler(async (req, res) => {
        const parsed = oauthAuthorizeQuerySchema.safeParse(req.query ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        await authSvc.validateAuthorizeRequest(parsed.data)
        const { appBaseUrl } = getPublicUrls(req)
        const consentUrl = new URL("/oauth/consent", appBaseUrl)
        consentUrl.searchParams.set("client_id", parsed.data.client_id)
        consentUrl.searchParams.set("redirect_uri", parsed.data.redirect_uri)
        consentUrl.searchParams.set("response_type", parsed.data.response_type)
        consentUrl.searchParams.set("code_challenge", parsed.data.code_challenge)
        consentUrl.searchParams.set("code_challenge_method", parsed.data.code_challenge_method)
        consentUrl.searchParams.set("scope", parsed.data.scope)
        if (parsed.data.state) consentUrl.searchParams.set("state", parsed.data.state)
        if (parsed.data.resource) consentUrl.searchParams.set("resource", parsed.data.resource)
        return res.redirect(302, consentUrl.toString())
    })

    const getOAuthClientInfo = asyncHandler(async (req, res) => {
        const parsed = oauthAuthorizeQuerySchema.safeParse(req.query ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const { client, scopes } = await authSvc.validateAuthorizeRequest(parsed.data)
        let redirectHost = ""
        try {
            redirectHost = new URL(parsed.data.redirect_uri).host
        } catch {
            redirectHost = parsed.data.redirect_uri
        }
        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    clientId: client.clientId,
                    clientName: client.clientName,
                    redirectUri: parsed.data.redirect_uri,
                    redirectHost,
                    scopes,
                },
                "OAuth client verified"
            )
        )
    })

    const authorizeDecision = asyncHandler(async (req, res) => {
        const parsed = oauthDecisionSchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const { issuer } = getPublicUrls(req)
        const result = await authSvc.approveOrDenyAuthorization({
            userId: req.user.id,
            params: parsed.data,
            issuer,
        })
        return res.status(200).json(new ApiResponse(200, result, result.approved ? "Authorization granted" : "Authorization denied"))
    })

    const tokenExchange = asyncHandler(async (req, res) => {
        const parsed = oauthTokenBodySchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            return res.status(400).json({
                error: "invalid_request",
                error_description: parsed.error.issues.map((e) => e.message).join(", "),
            })
        }

        const { issuer, mcpResourceUrl } = getPublicUrls(req)
        let outcome
        if (parsed.data.grant_type === "authorization_code") {
            outcome = await authSvc.exchangeAuthorizationCode({
                code: parsed.data.code,
                clientId: parsed.data.client_id,
                redirectUri: parsed.data.redirect_uri,
                codeVerifier: parsed.data.code_verifier,
                resource: parsed.data.resource,
                issuer,
                defaultResource: mcpResourceUrl,
            })
        } else {
            outcome = await authSvc.rotateRefreshToken({
                refreshToken: parsed.data.refresh_token,
                clientId: parsed.data.client_id,
                resource: parsed.data.resource,
                issuer,
                defaultResource: mcpResourceUrl,
            })
        }

        if (outcome.error) {
            return res.status(400).json({
                error: outcome.error,
                error_description: outcome.error_description,
            })
        }

        res.setHeader("Cache-Control", "no-store")
        res.setHeader("Pragma", "no-cache")
        return res.status(200).json(outcome.tokens)
    })

    const listMcpTokens = asyncHandler(async (req, res) => {
        const tokens = await authSvc.listPersonalTokens({ userId: req.user.id })
        const { mcpResourceUrl } = getPublicUrls(req)
        return res.status(200).json(
            new ApiResponse(200, { tokens, mcpEndpoint: mcpResourceUrl }, "MCP API tokens fetched")
        )
    })

    const createMcpToken = asyncHandler(async (req, res) => {
        const parsed = createMcpTokenSchema.safeParse(req.body ?? {})
        if (!parsed.success) {
            throw new ApiError(400, parsed.error.issues.map((e) => e.message).join(", "))
        }
        const created = await authSvc.createPersonalToken({
            userId: req.user.id,
            name: parsed.data.name,
            scopes: parsed.data.scopes,
            expiresInDays: parsed.data.expiresInDays,
        })
        return res.status(201).json(new ApiResponse(201, created, "MCP API token created"))
    })

    const revokeMcpToken = asyncHandler(async (req, res) => {
        const tokenId = String(req.params.id || "").trim()
        if (!tokenId) {
            throw new ApiError(400, "Token ID is required")
        }
        await authSvc.revokePersonalToken({ userId: req.user.id, tokenId })
        return res.status(200).json(new ApiResponse(200, {}, "MCP API token revoked"))
    })

    return {
        getProtectedResourceMetadata,
        getAuthorizationServerMetadata,
        getOpenAiAppsChallenge,
        registerOAuthClient,
        authorizeGet,
        getOAuthClientInfo,
        authorizeDecision,
        tokenExchange,
        listMcpTokens,
        createMcpToken,
        revokeMcpToken,
    }
}

const defaultCtrl = createMcpAuthController()
export const {
    getProtectedResourceMetadata,
    getAuthorizationServerMetadata,
    getOpenAiAppsChallenge,
    registerOAuthClient,
    authorizeGet,
    getOAuthClientInfo,
    authorizeDecision,
    tokenExchange,
    listMcpTokens,
    createMcpToken,
    revokeMcpToken,
} = defaultCtrl
