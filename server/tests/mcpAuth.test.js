import crypto from "crypto"
import request from "supertest"

const HTTPS = "https://"
const HTTP = "http://"
const TEST_HOST = "app-studeq.example.test"
const TEST_BASE = `${HTTPS}${TEST_HOST}`
const TEST_MCP_RESOURCE = `${TEST_BASE}/mcp`
const CLAUDE_CB = `${HTTPS}claude.ai/api/mcp/auth_callback`
const CHATGPT_CB = `${HTTPS}chatgpt.com/connector_platform_oauth_redirect`
const LOOPBACK_CB = `${HTTP}127.0.0.1:59123/callback`
const LOOPBACK_REG = `${HTTP}127.0.0.1/callback`

process.env.NODE_ENV = "test"
process.env.ACCESS_TOKEN_SECRET = "test-access-secret-12345"
process.env.MCP_ACCESS_TOKEN_SECRET = "test-mcp-secret-67890"
process.env.PUBLIC_API_URL = TEST_BASE
process.env.PUBLIC_APP_URL = TEST_BASE
process.env.OPENAI_APPS_CHALLENGE_TOKEN = "openai-verify-token-xyz"

const {
    createMcpAuthService,
    computePkceS256,
    verifyPkceS256,
    isAllowedRedirectUri,
    matchesRegisteredRedirectUri,
    MCP_TOKEN_PREFIX,
} = await import("../services/mcpAuthService.js")
const { createMcpAuthController } = await import("../controllers/mcpAuth.controller.js")
const { createApp } = await import("../app.js")

const createInMemoryPrisma = () => {
    const users = new Map([[1, { id: 1, name: "Kanchan", email: "kanchan@studeq.app", planId: "free" }]])
    const tokens = new Map()
    const clients = new Map()
    const codes = new Map()
    const refreshTokens = new Map()

    return {
        user: {
            findUnique: async ({ where }) => users.get(where.id) || null,
        },
        mcpApiToken: {
            create: async ({ data }) => {
                const row = { id: crypto.randomUUID(), lastUsedAt: null, revokedAt: null, createdAt: new Date(), ...data }
                tokens.set(row.id, row)
                return row
            },
            findMany: async ({ where }) =>
                Array.from(tokens.values()).filter((t) => t.userId === where.userId && (where.revokedAt === null ? !t.revokedAt : true)),
            findFirst: async ({ where }) =>
                Array.from(tokens.values()).find((t) => t.id === where.id && t.userId === where.userId && !t.revokedAt) || null,
            findUnique: async ({ where }) => {
                const row = Array.from(tokens.values()).find((t) => t.tokenHash === where.tokenHash)
                if (!row) return null
                return { ...row, user: users.get(row.userId) }
            },
            update: async ({ where, data }) => {
                const row = tokens.get(where.id)
                Object.assign(row, data)
                return row
            },
        },
        oAuthClient: {
            create: async ({ data }) => {
                const row = { id: crypto.randomUUID(), createdAt: new Date(), ...data }
                clients.set(row.clientId, row)
                return row
            },
            findUnique: async ({ where }) => clients.get(where.clientId) || null,
        },
        oAuthAuthorizationCode: {
            create: async ({ data }) => {
                const row = { id: crypto.randomUUID(), consumedAt: null, createdAt: new Date(), ...data }
                codes.set(row.codeHash, row)
                return row
            },
            findUnique: async ({ where }) => codes.get(where.codeHash) || null,
            update: async ({ where, data }) => {
                const row = Array.from(codes.values()).find((c) => c.id === where.id)
                Object.assign(row, data)
                return row
            },
        },
        oAuthRefreshToken: {
            create: async ({ data }) => {
                const row = { id: crypto.randomUUID(), revokedAt: null, createdAt: new Date(), ...data }
                refreshTokens.set(row.tokenHash, row)
                return row
            },
            findUnique: async ({ where }) => refreshTokens.get(where.tokenHash) || null,
            update: async ({ where, data }) => {
                const row = Array.from(refreshTokens.values()).find((r) => r.id === where.id)
                Object.assign(row, data)
                return row
            },
        },
    }
}

const buildTestApp = (authSvc, userId = 1) => {
    const ctrl = createMcpAuthController({ authSvc })
    const fakeAuth = (req, _res, next) => {
        req.user = { id: userId, name: "Kanchan", email: "kanchan@studeq.app" }
        next()
    }
    return createApp({
        mountDefaults: false,
        rawWebhookRouter: null,
        mountFeatureRoutes: (app) => {
            app.get("/.well-known/oauth-protected-resource", ctrl.getProtectedResourceMetadata)
            app.get("/.well-known/oauth-protected-resource/mcp", ctrl.getProtectedResourceMetadata)
            app.get("/.well-known/oauth-authorization-server", ctrl.getAuthorizationServerMetadata)
            app.get("/.well-known/openai-apps-challenge", ctrl.getOpenAiAppsChallenge)
            app.post("/oauth/register", ctrl.registerOAuthClient)
            app.get("/oauth/authorize", ctrl.authorizeGet)
            app.post("/oauth/token", ctrl.tokenExchange)
            app.get("/api/oauth/client-info", fakeAuth, ctrl.getOAuthClientInfo)
            app.post("/api/oauth/authorize/decision", fakeAuth, ctrl.authorizeDecision)
            app.get("/api/mcp-tokens", fakeAuth, ctrl.listMcpTokens)
            app.post("/api/mcp-tokens", fakeAuth, ctrl.createMcpToken)
            app.delete("/api/mcp-tokens/:id", fakeAuth, ctrl.revokeMcpToken)
        },
    })
}

describe("Phase 1: MCP OAuth 2.1 + PKCE + Personal API Tokens", () => {
    test("PKCE S256 & redirect URI helpers enforce security rules", () => {
        const verifier = "a".repeat(64)
        const challenge = computePkceS256(verifier)
        expect(verifyPkceS256(verifier, challenge)).toBe(true)
        expect(verifyPkceS256("wrong-verifier-" + "b".repeat(48), challenge)).toBe(false)

        expect(isAllowedRedirectUri(CLAUDE_CB)).toBe(true)
        expect(isAllowedRedirectUri(CHATGPT_CB)).toBe(true)
        expect(isAllowedRedirectUri(LOOPBACK_CB)).toBe(true)
        expect(isAllowedRedirectUri(`${HTTP}untrusted.example.test/cb`)).toBe(false)
        expect(isAllowedRedirectUri(`${CLAUDE_CB}#fragment`)).toBe(false)

        expect(matchesRegisteredRedirectUri(LOOPBACK_CB, [LOOPBACK_REG])).toBe(true)
        expect(matchesRegisteredRedirectUri(`${HTTPS}other.example.test/cb`, [CLAUDE_CB])).toBe(false)
    })

    test("serves RFC 9728, RFC 8414, and OpenAI domain challenge metadata", async () => {
        const app = buildTestApp(createMcpAuthService({ prismaClient: createInMemoryPrisma() }))

        const prm = await request(app).get("/.well-known/oauth-protected-resource/mcp")
        expect(prm.status).toBe(200)
        expect(prm.body.resource).toBe(TEST_MCP_RESOURCE)
        expect(prm.body.authorization_servers).toEqual([TEST_BASE])
        expect(prm.body.scopes_supported).not.toContain("offline_access")

        const asm = await request(app).get("/.well-known/oauth-authorization-server")
        expect(asm.status).toBe(200)
        expect(asm.body.code_challenge_methods_supported).toEqual(["S256"])
        expect(asm.body.authorization_response_iss_parameter_supported).toBe(true)
        expect(asm.body.registration_endpoint).toBe(`${TEST_BASE}/oauth/register`)

        const challenge = await request(app).get("/.well-known/openai-apps-challenge")
        expect(challenge.status).toBe(200)
        expect(challenge.headers["content-type"]).toContain("text/plain")
        expect(challenge.text).toBe("openai-verify-token-xyz")
    })

    test("creates, verifies, lists, and revokes Personal API Tokens without leaking hashes", async () => {
        const authSvc = createMcpAuthService({ prismaClient: createInMemoryPrisma() })
        const app = buildTestApp(authSvc)

        const createRes = await request(app).post("/api/mcp-tokens").send({ name: "Claude Desktop" })
        expect(createRes.status).toBe(201)
        const rawToken = createRes.body.data.token
        const tokenId = createRes.body.data.tokenMeta.id
        expect(rawToken.startsWith(MCP_TOKEN_PREFIX)).toBe(true)

        const verified = await authSvc.verifyPersonalToken(rawToken)
        expect(verified?.userId).toBe(1)
        expect(verified?.authMethod).toBe("personal_api_token")

        const listRes = await request(app).get("/api/mcp-tokens")
        expect(listRes.status).toBe(200)
        expect(listRes.body.data.tokens).toHaveLength(1)
        expect(listRes.body.data.tokens[0].tokenHash).toBeUndefined()

        const revokeRes = await request(app).delete(`/api/mcp-tokens/${tokenId}`)
        expect(revokeRes.status).toBe(200)

        const afterRevoke = await authSvc.verifyPersonalToken(rawToken)
        expect(afterRevoke).toBeNull()
    })

    test("full OAuth 2.1 DCR -> authorize -> consent -> PKCE token exchange -> refresh rotation flow", async () => {
        const authSvc = createMcpAuthService({ prismaClient: createInMemoryPrisma() })
        const app = buildTestApp(authSvc)

        const regRes = await request(app)
            .post("/oauth/register")
            .send({
                client_name: "ChatGPT Connector",
                redirect_uris: [CHATGPT_CB],
            })
        expect(regRes.status).toBe(201)
        const clientId = regRes.body.client_id

        const verifier = "verifier_" + "x".repeat(60)
        const challenge = computePkceS256(verifier)
        const longState = "s".repeat(420)

        const authRedirect = await request(app).get("/oauth/authorize").query({
            client_id: clientId,
            redirect_uri: CHATGPT_CB,
            response_type: "code",
            code_challenge: challenge,
            code_challenge_method: "S256",
            scope: "notes:read notes:write offline_access",
            state: longState,
            resource: TEST_MCP_RESOURCE,
        })
        expect(authRedirect.status).toBe(302)
        expect(authRedirect.headers.location).toContain("/oauth/consent?")

        const decisionRes = await request(app).post("/api/oauth/authorize/decision").send({
            client_id: clientId,
            redirect_uri: CHATGPT_CB,
            code_challenge: challenge,
            code_challenge_method: "S256",
            scope: "notes:read notes:write offline_access",
            state: longState,
            resource: TEST_MCP_RESOURCE,
            decision: "approve",
        })
        expect(decisionRes.status).toBe(200)
        const cbUrl = new URL(decisionRes.body.data.redirectUrl)
        const code = cbUrl.searchParams.get("code")
        expect(code).toBeTruthy()
        expect(cbUrl.searchParams.get("state")).toBe(longState)
        expect(cbUrl.searchParams.get("iss")).toBe(TEST_BASE)

        const badPkce = await request(app)
            .post("/oauth/token")
            .type("form")
            .send({
                grant_type: "authorization_code",
                client_id: clientId,
                code,
                redirect_uri: CHATGPT_CB,
                code_verifier: "wrong_" + "y".repeat(60),
                resource: TEST_MCP_RESOURCE,
            })
        expect(badPkce.status).toBe(400)
        expect(badPkce.body.error).toBe("invalid_grant")

        const tokenRes = await request(app)
            .post("/oauth/token")
            .type("form")
            .send({
                grant_type: "authorization_code",
                client_id: clientId,
                code,
                redirect_uri: CHATGPT_CB,
                code_verifier: verifier,
                resource: TEST_MCP_RESOURCE,
            })
        expect(tokenRes.status).toBe(200)
        expect(tokenRes.body.token_type).toBe("Bearer")
        expect(tokenRes.body.access_token).toBeTruthy()
        expect(tokenRes.body.refresh_token).toBeTruthy()

        const verified = await authSvc.verifyOAuthAccessToken(tokenRes.body.access_token, {
            expectedIssuer: TEST_BASE,
            expectedAudience: TEST_MCP_RESOURCE,
        })
        expect(verified?.userId).toBe(1)
        expect(verified?.authMethod).toBe("oauth2")

        const replayRes = await request(app)
            .post("/oauth/token")
            .type("form")
            .send({
                grant_type: "authorization_code",
                client_id: clientId,
                code,
                redirect_uri: CHATGPT_CB,
                code_verifier: verifier,
                resource: TEST_MCP_RESOURCE,
            })
        expect(replayRes.status).toBe(400)
        expect(replayRes.body.error).toBe("invalid_grant")

        const refreshRes = await request(app)
            .post("/oauth/token")
            .type("form")
            .send({
                grant_type: "refresh_token",
                client_id: clientId,
                refresh_token: tokenRes.body.refresh_token,
                resource: TEST_MCP_RESOURCE,
            })
        expect(refreshRes.status).toBe(200)
        expect(refreshRes.body.refresh_token).not.toBe(tokenRes.body.refresh_token)

        const reusedRefresh = await request(app)
            .post("/oauth/token")
            .type("form")
            .send({
                grant_type: "refresh_token",
                client_id: clientId,
                refresh_token: tokenRes.body.refresh_token,
                resource: TEST_MCP_RESOURCE,
            })
        expect(reusedRefresh.status).toBe(400)
        expect(reusedRefresh.body.error).toBe("invalid_grant")
    })
})
