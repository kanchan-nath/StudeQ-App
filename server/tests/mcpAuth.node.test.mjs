import test, { describe } from "node:test"
import assert from "node:assert/strict"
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
        assert.equal(verifyPkceS256(verifier, challenge), true)
        assert.equal(verifyPkceS256("wrong-verifier-" + "b".repeat(48), challenge), false)

        assert.equal(isAllowedRedirectUri(CLAUDE_CB), true)
        assert.equal(isAllowedRedirectUri(CHATGPT_CB), true)
        assert.equal(isAllowedRedirectUri(LOOPBACK_CB), true)
        assert.equal(isAllowedRedirectUri(`${HTTP}untrusted.example.test/cb`), false)
        assert.equal(isAllowedRedirectUri(`${CLAUDE_CB}#fragment`), false)

        assert.equal(matchesRegisteredRedirectUri(LOOPBACK_CB, [LOOPBACK_REG]), true)
        assert.equal(matchesRegisteredRedirectUri(`${HTTPS}other.example.test/cb`, [CLAUDE_CB]), false)
    })

    test("serves RFC 9728, RFC 8414, and OpenAI domain challenge metadata", async () => {
        const app = buildTestApp(createMcpAuthService({ prismaClient: createInMemoryPrisma() }))

        const prm = await request(app).get("/.well-known/oauth-protected-resource/mcp")
        assert.equal(prm.status, 200)
        assert.equal(prm.body.resource, TEST_MCP_RESOURCE)
        assert.deepEqual(prm.body.authorization_servers, [TEST_BASE])
        assert.equal(prm.body.scopes_supported.includes("offline_access"), false)

        const asm = await request(app).get("/.well-known/oauth-authorization-server")
        assert.equal(asm.status, 200)
        assert.deepEqual(asm.body.code_challenge_methods_supported, ["S256"])
        assert.equal(asm.body.authorization_response_iss_parameter_supported, true)
        assert.equal(asm.body.registration_endpoint, `${TEST_BASE}/oauth/register`)

        const challenge = await request(app).get("/.well-known/openai-apps-challenge")
        assert.equal(challenge.status, 200)
        assert.match(challenge.headers["content-type"], /text\/plain/)
        assert.equal(challenge.text, "openai-verify-token-xyz")
    })

    test("creates, verifies, lists, and revokes Personal API Tokens without leaking hashes", async () => {
        const authSvc = createMcpAuthService({ prismaClient: createInMemoryPrisma() })
        const app = buildTestApp(authSvc)

        const createRes = await request(app).post("/api/mcp-tokens").send({ name: "Claude Desktop" })
        assert.equal(createRes.status, 201)
        const rawToken = createRes.body.data.token
        const tokenId = createRes.body.data.tokenMeta.id
        assert.equal(rawToken.startsWith(MCP_TOKEN_PREFIX), true)

        const verified = await authSvc.verifyPersonalToken(rawToken)
        assert.equal(verified?.userId, 1)
        assert.equal(verified?.authMethod, "personal_api_token")

        const listRes = await request(app).get("/api/mcp-tokens")
        assert.equal(listRes.status, 200)
        assert.equal(listRes.body.data.tokens.length, 1)
        assert.equal(listRes.body.data.tokens[0].tokenHash, undefined)

        const revokeRes = await request(app).delete(`/api/mcp-tokens/${tokenId}`)
        assert.equal(revokeRes.status, 200)

        const afterRevoke = await authSvc.verifyPersonalToken(rawToken)
        assert.equal(afterRevoke, null)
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
        assert.equal(regRes.status, 201)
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
        assert.equal(authRedirect.status, 302)
        assert.match(authRedirect.headers.location, /\/oauth\/consent\?/)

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
        assert.equal(decisionRes.status, 200)
        const cbUrl = new URL(decisionRes.body.data.redirectUrl)
        const code = cbUrl.searchParams.get("code")
        assert.ok(code)
        assert.equal(cbUrl.searchParams.get("state"), longState)
        assert.equal(cbUrl.searchParams.get("iss"), TEST_BASE)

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
        assert.equal(badPkce.status, 400)
        assert.equal(badPkce.body.error, "invalid_grant")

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
        assert.equal(tokenRes.status, 200)
        assert.equal(tokenRes.body.token_type, "Bearer")
        assert.ok(tokenRes.body.access_token)
        assert.ok(tokenRes.body.refresh_token)

        const verified = await authSvc.verifyOAuthAccessToken(tokenRes.body.access_token, {
            expectedIssuer: TEST_BASE,
            expectedAudience: TEST_MCP_RESOURCE,
        })
        assert.equal(verified?.userId, 1)
        assert.equal(verified?.authMethod, "oauth2")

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
        assert.equal(replayRes.status, 400)
        assert.equal(replayRes.body.error, "invalid_grant")

        const refreshRes = await request(app)
            .post("/oauth/token")
            .type("form")
            .send({
                grant_type: "refresh_token",
                client_id: clientId,
                refresh_token: tokenRes.body.refresh_token,
                resource: TEST_MCP_RESOURCE,
            })
        assert.equal(refreshRes.status, 200)
        assert.notEqual(refreshRes.body.refresh_token, tokenRes.body.refresh_token)

        const reusedRefresh = await request(app)
            .post("/oauth/token")
            .type("form")
            .send({
                grant_type: "refresh_token",
                client_id: clientId,
                refresh_token: tokenRes.body.refresh_token,
                resource: TEST_MCP_RESOURCE,
            })
        assert.equal(reusedRefresh.status, 400)
        assert.equal(reusedRefresh.body.error, "invalid_grant")
    })
})
