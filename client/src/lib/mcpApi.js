import { apiFetch } from "./api.js";

export async function listMcpTokens() {
  const res = await apiFetch("/api/mcp-tokens", { method: "GET" });
  return res?.data || { tokens: [], mcpEndpoint: "" };
}

export async function createMcpToken({ name, scopes = ["notes:read", "notes:write"], expiresInDays = null }) {
  const res = await apiFetch("/api/mcp-tokens", {
    method: "POST",
    body: JSON.stringify({ name, scopes, expiresInDays }),
  });
  return res?.data;
}

export async function revokeMcpToken(id) {
  await apiFetch(`/api/mcp-tokens/${encodeURIComponent(id)}`, { method: "DELETE" });
  return { id, revoked: true };
}

export async function getOAuthClientInfo(queryString) {
  const qs = queryString.startsWith("?") ? queryString : `?${queryString}`;
  const res = await apiFetch(`/api/oauth/client-info${qs}`, { method: "GET" });
  return res?.data;
}

export async function submitOAuthDecision(payload) {
  const res = await apiFetch("/api/oauth/authorize/decision", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res?.data;
}
