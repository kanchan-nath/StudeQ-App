import { apiFetch } from "./api.js";

async function parseJsonResponse(res, fallbackError) {
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(payload?.message || fallbackError || `Request failed (${res.status})`);
  }
  return payload?.data;
}

export async function listMcpTokens() {
  const res = await apiFetch("/api/mcp-tokens", { method: "GET" });
  const data = await parseJsonResponse(res, "Could not load MCP API tokens.");
  return data || { tokens: [], mcpEndpoint: "" };
}

export async function createMcpToken({ name, scopes = ["notes:read", "notes:write"], expiresInDays = null }) {
  const res = await apiFetch("/api/mcp-tokens", {
    method: "POST",
    body: JSON.stringify({ name, scopes, expiresInDays }),
  });
  return parseJsonResponse(res, "Failed to create Personal API Token.");
}

export async function revokeMcpToken(id) {
  const res = await apiFetch(`/api/mcp-tokens/${encodeURIComponent(id)}`, { method: "DELETE" });
  await parseJsonResponse(res, "Failed to revoke token.");
  return { id, revoked: true };
}

export async function getOAuthClientInfo(queryString) {
  const qs = queryString.startsWith("?") ? queryString : `?${queryString}`;
  const res = await apiFetch(`/api/oauth/client-info${qs}`, { method: "GET" });
  return parseJsonResponse(res, "Invalid or expired OAuth authorization request.");
}

export async function submitOAuthDecision(payload) {
  const res = await apiFetch("/api/oauth/authorize/decision", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, "Could not complete authorization.");
}
