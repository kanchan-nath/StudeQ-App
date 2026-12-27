---
name: studeq-mcp
description: Architecture, OAuth 2.1 + PKCE + Personal API Token auth contract, Streamable HTTP MCP server spec, Notes/Folders tool schemas, directory compliance rules (Claude & ChatGPT), and verification playbook for StudeQ's Remote MCP integration.
---
# StudeQ Remote MCP Server (`studeq-mcp`)

Authoritative specification for StudeQ's Remote Model Context Protocol (MCP) server hosted on Express 5 (`/mcp` on `app-studeq.onrender.com`) so students can connect **ChatGPT**, **Claude**, **Cursor**, and CLI agents to save AI-generated answers directly into their StudeQ Notes and Folders.

## 1. Transport & SDK Contract

- **Package:** `@modelcontextprotocol/sdk` (`^1.32.x`, v1.x maintenance line, pure ESM `"type": "module"`, Zod v4 compatible).
- **Exact ESM Imports:**
  - `import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"`
  - `import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"`
- **Stateless Express 5 Pattern (Render-safe, no sticky sessions):**
  - Create a fresh `McpServer` and fresh `StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })` per `POST /mcp` request.
  - Register `res.on("close", () => { transport.close(); server.close() })` before connecting.
  - Pass `req.body` as the 3rd argument: `await transport.handleRequest(req, res, req.body)`.
  - `GET /mcp` and `DELETE /mcp` return `405 Method Not Allowed` with JSON-RPC error `{ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed in stateless mode" }, id: null }`.
  - Normalize `Accept` header (`application/json, text/event-stream`) before `handleRequest` so connectors that send only `application/json` do not hit `406 Not Acceptable`.

## 2. Dual Authentication & OAuth 2.1 Compliance

### A. Discovery & Domain Verification Endpoints
- `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-protected-resource/mcp` (RFC 9728):
  - `resource`: canonical `<PUBLIC_API_URL>/mcp`
  - `authorization_servers`: `[<PUBLIC_API_URL>]`
  - `scopes_supported`: `["notes:read", "notes:write"]` (never include `offline_access` in PRM)
  - `bearer_methods_supported`: `["header"]`
- `GET /.well-known/oauth-authorization-server` (RFC 8414):
  - `issuer`, `authorization_endpoint` (`/oauth/authorize`), `token_endpoint` (`/oauth/token`), `registration_endpoint` (`/oauth/register`)
  - `response_types_supported`: `["code"]`
  - `grant_types_supported`: `["authorization_code", "refresh_token"]`
  - `code_challenge_methods_supported`: `["S256"]`
  - `token_endpoint_auth_methods_supported`: `["none"]`
  - `authorization_response_iss_parameter_supported`: `true` (RFC 9207)
  - `scopes_supported`: `["notes:read", "notes:write", "offline_access"]`
- `GET /.well-known/openai-apps-challenge`: returns `text/plain` body from `process.env.OPENAI_APPS_CHALLENGE_TOKEN` (`404` if unset).

### B. OAuth 2.1 Flow (ChatGPT & Claude.ai Connectors)
- `POST /oauth/register` (RFC 7591 Dynamic Client Registration): accepts `application/json`, stores persistent `OAuthClient` in Postgres (`token_endpoint_auth_method: "none"`), validates `redirect_uris`:
  - Claude hosted callback: `claude.ai/api/mcp/auth_callback` (HTTPS)
  - ChatGPT callbacks: `chatgpt.com/connector_platform_oauth_redirect`, `chatgpt.com/connector/oauth/*`, `platform.openai.com/apps-manage/oauth` (HTTPS)
  - Any valid HTTPS redirect URI on approved domains or loopback `127.0.0.1` / `localhost` (port-agnostic matching per RFC 8252 + Claude Code).
- `GET /oauth/authorize`: validates `client_id`, `redirect_uri`, `response_type=code`, `code_challenge` + `code_challenge_method=S256`, optional `resource` & `state` (stored as `TEXT` because OpenAI `state` exceeds 255 chars), and redirects browser to StudeQ SPA `/oauth/consent?...`.
- `POST /api/oauth/authorize/decision` (JWT-authenticated from SPA consent screen): on approve, issues short-lived single-use `OAuthAuthorizationCode` (10 min TTL) and returns redirect URL with `?code=...&state=...&iss=<issuer>`; on deny, returns `?error=access_denied&state=...&iss=<issuer>` (RFC 9207 `iss` always present).
- `POST /oauth/token`: accepts `application/x-www-form-urlencoded` and `application/json`.
  - `grant_type=authorization_code`: verifies PKCE `S256` (`SHA256(code_verifier)` base64url === `code_challenge`), marks code consumed, verifies `redirect_uri` & `client_id`, binds `aud` to RFC 8707 `resource` (default `<PUBLIC_API_URL>/mcp`), issues short-lived OAuth access JWT (1 hour, `type: "mcp_oauth"`) + rotated opaque `OAuthRefreshToken` (30 days, SHA-256 hashed in Postgres).
  - `grant_type=refresh_token`: rotates refresh token (revokes old, issues new), returns RFC 6749 `invalid_grant` on expired/revoked/reused tokens.

### C. Personal API Tokens (Claude Desktop, Cursor, CLI)
- Format: `sq_mcp_<48 hex chars>` (raw token shown **once** on creation; only SHA-256 hash + short display prefix stored in Postgres `McpApiToken`).
- Management API (protected by `verifyJWT`):
  - `GET /api/mcp-tokens` — list user's tokens (never returns hashes/raw tokens)
  - `POST /api/mcp-tokens` — create named token (`name`, optional `scopes`, optional `expiresInDays`)
  - `DELETE /api/mcp-tokens/:id` — revoke token immediately

### D. Dual-Auth Middleware & Security on `/mcp`
- Accepts `Authorization: Bearer <token>`:
  - If prefixed with `sq_mcp_`: verifies SHA-256 hash against active non-expired `McpApiToken`, updates `lastUsedAt` non-fatally.
  - Otherwise: verifies OAuth JWT (`type === "mcp_oauth"`, valid `iss`, valid `aud` matching canonical `/mcp` resource).
- On missing/invalid/expired auth: returns `401 Unauthorized` with header:
  `WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource/mcp", scope="notes:read notes:write"`
- **Origin Validation (DNS Rebinding Protection):** Rejects requests with a disallowed `Origin` header with `403 Forbidden` (server-to-server requests with no `Origin` header are allowed; `claude.ai`, `chatgpt.com`, and configured `CORS_ORIGINS` are allowed).
- **Rate Limiting:** Dedicated `mcpLimiter` (`60 req/min` per user/IP, non-fatal Redis fallback).

## 3. v1 MCP Tool Contracts (Notes + Folders/Courses, 0 Credits for Raw Saves)

Every tool uses flat `z.object(...)` schemas (never top-level `z.discriminatedUnion`), explicit `annotations`, and returns both `content` (`[{ type: "text", text }]`) and `structuredContent` (object):

1. **`list_folders_and_courses`**
   - Annotations: `{ title: "List StudeQ Folders & Courses", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }`
   - Scope: `notes:read`
   - Returns user's Postgres `Course` records and MongoDB `Folder` records.
2. **`create_folder`**
   - Annotations: `{ title: "Create StudeQ Folder", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }`
   - Scope: `notes:write`
   - Input: `{ name, color?, parentId? }`. Returns existing folder if same `(userId, name, parentId)` already exists (idempotent).
3. **`save_note`**
   - Annotations: `{ title: "Save Note to StudeQ", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }`
   - Scope: `notes:write`
   - Input: `{ title, content, summary?, course?, folderId?, folderName?, keyTakeaway?, cues?, sections?, sourceClient?, sourceUrl? }`
   - Behavior: Resolves or creates `folderId` if `folderName` is passed; creates MongoDB `Note` with `sourceType: "MCP"` and `mcpMeta: { clientName, sourceUrl, savedAt }`; `0` credits charged.
4. **`list_recent_notes`**
   - Annotations: `{ title: "List Recent StudeQ Notes", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }`
   - Scope: `notes:read`
   - Input: `{ limit? (1-20, default 10), course?, folderId?, query? }`
   - Returns recent notes scoped strictly to authenticated `userId`.

## 4. Verification Commands

- Server tests: `cd server && npm test`
- Client tests: `cd client && npm test && npm run lint && npm run build`
- Always follow `kanchan-backend-style` (ESM `.js`, `asyncHandler`, `ApiResponse`/`ApiError`, Zod `safeParse`) and `studeq-frontend-theme` (Academic Violet Studio tokens `#7c3aed`, `#fbfaf6`, `#e9e4d9`).
