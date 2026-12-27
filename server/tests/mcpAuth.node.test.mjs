import test, { describe } from "node:test"
import assert from "node:assert/strict"
import crypto from "crypto"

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
            findMany: async ({ where, select }) =>
                Array.from(tokens.values())
                    .filter((t) => t.userId === where.userId && (where.revokedAt === null ? !t.revokedAt : true))
                    .map((row) =>
                        select
                            ? Object.fromEntries(Object.entries(row).filter(([k]) => select[k]))
                            : row
                    ),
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

const invokeHandler = async (handler, { body = {}, query = {}, params = {}, headers = {}, user = { id: 1 } } = {}) => {
    const req = {
        body,
        query,
        params,
        headers,
        protocol: "https",
        user,
        get: (name) => headers[name.toLowerCase()] || TEST_HOST,
    }
    let done
    const finished = new Promise((resolve) => {
        done = resolve
    })
    const res = {
        statusCode: 200,
        headers: {},
        body: null,
        text: null,
        redirectUrl: null,
        status(code) {
            this.statusCode = code
            return this
        },
        setHeader(k, v) {
            this.headers[k.toLowerCase()] = v
            return this
        },
        type(ct) {
            this.headers["content-type"] = ct
            return this
        },
        json(payload) {
            this.body = payload
            done()
            return this
        },
        send(payload) {
            this.text = payload
            done()
            return this
        },
        redirect(code, url) {
            this.statusCode = code
            this.redirectUrl = url
            done()
            return this
        },
    }
    let nextErr = null
    const next = (err) => {
        nextErr = err
        done()
    }
    handler(req, res, next)
    await finished
    if (nextErr) throw nextErr
    return res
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
        const ctrl = createMcpAuthController({ authSvc: createMcpAuthService({ prismaClient: createInMemoryPrisma() }) })

        const prm = await invokeHandler(ctrl.getProtectedResourceMetadata)
        assert.equal(prm.statusCode, 200)
        assert.equal(prm.body.resource, TEST_MCP_RESOURCE)
        assert.deepEqual(prm.body.authorization_servers, [TEST_BASE])
        assert.equal(prm.body.scopes_supported.includes("offline_access"), false)

        const asm = await invokeHandler(ctrl.getAuthorizationServerMetadata)
        assert.equal(asm.statusCode, 200)
        assert.deepEqual(asm.body.code_challenge_methods_supported, ["S256"])
        assert.equal(asm.body.authorization_response_iss_parameter_supported, true)
        assert.equal(asm.body.registration_endpoint, `${TEST_BASE}/oauth/register`)

        const challenge = await invokeHandler(ctrl.getOpenAiAppsChallenge)
        assert.equal(challenge.statusCode, 200)
        assert.match(challenge.headers["content-type"], /text\/plain/)
        assert.equal(challenge.text, "openai-verify-token-xyz")
    })

    test("creates, verifies, lists, and revokes Personal API Tokens without leaking hashes", async () => {
        const authSvc = createMcpAuthService({ prismaClient: createInMemoryPrisma() })
        const ctrl = createMcpAuthController({ authSvc })

        const createRes = await invokeHandler(ctrl.createMcpToken, { body: { name: "Claude Desktop" } })
        assert.equal(createRes.statusCode, 201)
        const rawToken = createRes.body.data.token
        const tokenId = createRes.body.data.tokenMeta.id
        assert.equal(rawToken.startsWith(MCP_TOKEN_PREFIX), true)

        const verified = await authSvc.verifyPersonalToken(rawToken)
        assert.equal(verified?.userId, 1)
        assert.equal(verified?.authMethod, "personal_api_token")

        const listRes = await invokeHandler(ctrl.listMcpTokens)
        assert.equal(listRes.statusCode, 200)
        assert.equal(listRes.body.data.tokens.length, 1)
        assert.equal(listRes.body.data.tokens[0].tokenHash, undefined)

        const revokeRes = await invokeHandler(ctrl.revokeMcpToken, { params: { id: tokenId } })
        assert.equal(revokeRes.statusCode, 200)

        const afterRevoke = await authSvc.verifyPersonalToken(rawToken)
        assert.equal(afterRevoke, null)
    })

    test("full OAuth 2.1 DCR -> authorize -> consent -> PKCE token exchange -> refresh rotation flow", async () => {
        const authSvc = createMcpAuthService({ prismaClient: createInMemoryPrisma() })
        const ctrl = createMcpAuthController({ authSvc })

        const regRes = await invokeHandler(ctrl.registerOAuthClient, {
            body: { client_name: "ChatGPT Connector", redirect_uris: [CHATGPT_CB] },
        })
        assert.equal(regRes.statusCode, 201)
        const clientId = regRes.body.client_id

        const verifier = "verifier_" + "x".repeat(60)
        const challenge = computePkceS256(verifier)
        const longState = "s".repeat(420)

        const authRedirect = await invokeHandler(ctrl.authorizeGet, {
            query: {
                client_id: clientId,
                redirect_uri: CHATGPT_CB,
                response_type: "code",
                code_challenge: challenge,
                code_challenge_method: "S256",
                scope: "notes:read notes:write offline_access",
                state: longState,
                resource: TEST_MCP_RESOURCE,
            },
        })
        assert.equal(authRedirect.statusCode, 302)
        assert.match(authRedirect.redirectUrl, /\/oauth\/consent\?/)

        const decisionRes = await invokeHandler(ctrl.authorizeDecision, {
            body: {
                client_id: clientId,
                redirect_uri: CHATGPT_CB,
                code_challenge: challenge,
                code_challenge_method: "S256",
                scope: "notes:read notes:write offline_access",
                state: longState,
                resource: TEST_MCP_RESOURCE,
                decision: "approve",
            },
        })
        assert.equal(decisionRes.statusCode, 200)
        const cbUrl = new URL(decisionRes.body.data.redirectUrl)
        const code = cbUrl.searchParams.get("code")
        assert.ok(code)
        assert.equal(cbUrl.searchParams.get("state"), longState)
        assert.equal(cbUrl.searchParams.get("iss"), TEST_BASE)

        const badPkce = await invokeHandler(ctrl.tokenExchange, {
            body: {
                grant_type: "authorization_code",
                client_id: clientId,
                code,
                redirect_uri: CHATGPT_CB,
                code_verifier: "wrong_" + "y".repeat(60),
                resource: TEST_MCP_RESOURCE,
            },
        })
        assert.equal(badPkce.statusCode, 400)
        assert.equal(badPkce.body.error, "invalid_grant")

        const tokenRes = await invokeHandler(ctrl.tokenExchange, {
            body: {
                grant_type: "authorization_code",
                client_id: clientId,
                code,
                redirect_uri: CHATGPT_CB,
                code_verifier: verifier,
                resource: TEST_MCP_RESOURCE,
            },
        })
        assert.equal(tokenRes.statusCode, 200)
        assert.equal(tokenRes.body.token_type, "Bearer")
        assert.ok(tokenRes.body.access_token)
        assert.ok(tokenRes.body.refresh_token)

        const verified = await authSvc.verifyOAuthAccessToken(tokenRes.body.access_token, {
            expectedIssuer: TEST_BASE,
            expectedAudience: TEST_MCP_RESOURCE,
        })
        assert.equal(verified?.userId, 1)
        assert.equal(verified?.authMethod, "oauth2")

        const replayRes = await invokeHandler(ctrl.tokenExchange, {
            body: {
                grant_type: "authorization_code",
                client_id: clientId,
                code,
                redirect_uri: CHATGPT_CB,
                code_verifier: verifier,
                resource: TEST_MCP_RESOURCE,
            },
        })
        assert.equal(replayRes.statusCode, 400)
        assert.equal(replayRes.body.error, "invalid_grant")

        const refreshRes = await invokeHandler(ctrl.tokenExchange, {
            body: {
                grant_type: "refresh_token",
                client_id: clientId,
                refresh_token: tokenRes.body.refresh_token,
                resource: TEST_MCP_RESOURCE,
            },
        })
        assert.equal(refreshRes.statusCode, 200)
        assert.notEqual(refreshRes.body.refresh_token, tokenRes.body.refresh_token)

        const reusedRefresh = await invokeHandler(ctrl.tokenExchange, {
            body: {
                grant_type: "refresh_token",
                client_id: clientId,
                refresh_token: tokenRes.body.refresh_token,
                resource: TEST_MCP_RESOURCE,
            },
        })
        assert.equal(reusedRefresh.statusCode, 400)
        assert.equal(reusedRefresh.body.error, "invalid_grant")
    })
})
