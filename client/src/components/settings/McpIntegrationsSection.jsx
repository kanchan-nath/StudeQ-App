import { useEffect, useState } from "react";
import {
  Plug,
  KeyRound,
  Copy,
  Check,
  Trash2,
  Plus,
  ShieldCheck,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import {
  listMcpTokens,
  createMcpToken,
  revokeMcpToken,
} from "../../lib/mcpApi.js";
import { resolveApiUrl } from "../../lib/siteUrls.js";

const CLIENT_GUIDES = [
  { id: "claude", label: "Claude" },
  { id: "chatgpt", label: "ChatGPT" },
  { id: "cursor", label: "Cursor / CLI" },
];

export default function McpIntegrationsSection() {
  const [tokens, setTokens] = useState([]);
  const [mcpEndpoint, setMcpEndpoint] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [error, setError] = useState("");
  const [tokenName, setTokenName] = useState("");
  const [writeScope, setWriteScope] = useState(true);
  const [newRawToken, setNewRawToken] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [guideTab, setGuideTab] = useState("claude");

  const fallbackApiBase = resolveApiUrl() || window.location.origin;
  const resolvedEndpoint =
    mcpEndpoint || `${fallbackApiBase.replace(/\/+$/, "")}/mcp`;

  const refreshTokens = async () => {
    setError("");
    try {
      const data = await listMcpTokens();
      setTokens(Array.isArray(data.tokens) ? data.tokens : []);
      if (data.mcpEndpoint) setMcpEndpoint(data.mcpEndpoint);
    } catch (err) {
      setError(err?.message || "Could not load MCP API tokens.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    listMcpTokens()
      .then((data) => {
        if (!active) return;
        setTokens(Array.isArray(data.tokens) ? data.tokens : []);
        if (data.mcpEndpoint) setMcpEndpoint(data.mcpEndpoint);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Could not load MCP API tokens.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (value, key) => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      // ignore clipboard errors in headless environments
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const clean = tokenName.trim();
    if (!clean) return;
    setCreating(true);
    setError("");
    try {
      const scopes = writeScope ? ["notes:read", "notes:write"] : ["notes:read"];
      const created = await createMcpToken({ name: clean, scopes });
      setNewRawToken(created?.token || "");
      if (created?.tokenMeta) {
        setTokens((prev) => [created.tokenMeta, ...prev]);
      } else {
        await refreshTokens();
      }
      setTokenName("");
    } catch (err) {
      setError(err?.message || "Failed to create Personal API Token.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id) => {
    setRevokingId(id);
    setError("");
    try {
      await revokeMcpToken(id);
      setTokens((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err?.message || "Failed to revoke token.");
    } finally {
      setRevokingId(null);
    }
  };

  const cursorSnippet = JSON.stringify(
    {
      mcpServers: {
        studeq: {
          url: resolvedEndpoint,
          headers: {
            Authorization: `Bearer ${newRawToken || "sq_mcp_YOUR_TOKEN_HERE"}`,
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
              REMOTE MCP SERVER
            </span>
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
              <Plug className="w-4 h-4 text-[#7c3aed]" />
              Connect ChatGPT, Claude &amp; AI Agents to StudeQ
            </h2>
            <p className="text-xs text-[#3e3a47] mt-1">
              Save answers generated in ChatGPT, Claude, or Cursor straight into your StudeQ Notes &amp; Folders with 0 credits charged.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5 self-start">
            <Sparkles className="w-3.5 h-3.5" />
            0 Credits / Save
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-code-mono uppercase tracking-wider text-[#6b6575]">
              MCP Server URL (Streamable HTTP + OAuth 2.1)
            </p>
            <p className="text-xs font-code-mono text-[#1c1926] truncate mt-0.5" data-testid="mcp-endpoint-url">
              {resolvedEndpoint}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(resolvedEndpoint, "endpoint")}
            className="px-3 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            {copiedKey === "endpoint" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey === "endpoint" ? "Copied URL" : "Copy URL"}
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="AI client setup guides">
            {CLIENT_GUIDES.map((g) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={guideTab === g.id}
                onClick={() => setGuideTab(g.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  guideTab === g.id
                    ? "bg-[#7c3aed] text-white"
                    : "bg-[#fbfaf6] text-[#3e3a47] border border-[#e9e4d9] hover:bg-[#efe9fd]/60"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {guideTab === "claude" && (
            <ol className="text-xs text-[#3e3a47] space-y-1.5 list-decimal list-inside bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
              <li>Open <strong>Claude Settings -&gt; Connectors</strong> and click <strong>Add custom connector</strong>.</li>
              <li>Paste your StudeQ MCP Server URL above and click <strong>Continue</strong>.</li>
              <li>Choose <strong>OAuth</strong> to sign in with one click, or choose <strong>API key</strong> (<code>Authorization: Bearer</code>) and paste a Personal API Token below.</li>
              <li>Ask Claude: <em>&quot;Save this explanation to my StudeQ notes under Biology.&quot;</em></li>
            </ol>
          )}

          {guideTab === "chatgpt" && (
            <ol className="text-xs text-[#3e3a47] space-y-1.5 list-decimal list-inside bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
              <li>Open <strong>ChatGPT Settings -&gt; Connectors / Apps</strong> and add a new remote MCP server.</li>
              <li>Paste your StudeQ MCP Server URL above. ChatGPT automatically discovers StudeQ&apos;s OAuth 2.1 + PKCE configuration.</li>
              <li>Approve access on the StudeQ consent screen, then ask ChatGPT to save any answer into your StudeQ Notes.</li>
            </ol>
          )}

          {guideTab === "cursor" && (
            <div className="space-y-2 bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1c1926]">mcp.json configuration</span>
                <button
                  type="button"
                  onClick={() => handleCopy(cursorSnippet, "snippet")}
                  className="text-xs font-semibold text-[#7c3aed] hover:underline"
                >
                  {copiedKey === "snippet" ? "Copied JSON" : "Copy JSON"}
                </button>
              </div>
              <pre className="text-[11px] font-code-mono text-[#1c1926] overflow-x-auto bg-white border border-[#e9e4d9] rounded-lg p-3">
                {cursorSnippet}
              </pre>
            </div>
          )}
        </div>
      </section>

      <section className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-4">
        <div>
          <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            PERSONAL API TOKENS
          </span>
          <h3 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#7c3aed]" />
            Manage MCP Access Tokens
          </h3>
          <p className="text-xs text-[#3e3a47] mt-1">
            Use Personal API Tokens for Claude Desktop, Cursor, or CLI tools. Tokens are SHA-256 hashed on our server and shown only once.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {newRawToken && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-2" data-testid="new-mcp-token-banner">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Copy your new token now — it will not be shown again
              </span>
              <button
                type="button"
                onClick={() => handleCopy(newRawToken, "new-token")}
                className="px-3 py-1 rounded-lg bg-amber-900 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                {copiedKey === "new-token" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === "new-token" ? "Copied" : "Copy Token"}
              </button>
            </div>
            <code className="block text-xs font-code-mono bg-white border border-amber-200 rounded-lg p-2.5 text-[#1c1926] break-all">
              {newRawToken}
            </code>
          </div>
        )}

        <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            placeholder="Token label (e.g. Claude Desktop, Cursor MacBook)"
            maxLength={80}
            className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
          />
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926] cursor-pointer">
            <input
              type="checkbox"
              checked={writeScope}
              onChange={(e) => setWriteScope(e.target.checked)}
            />
            <span>Allow saving notes</span>
          </label>
          <button
            type="submit"
            disabled={creating || !tokenName.trim()}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating ? "Generating..." : "Generate Token"}
          </button>
        </form>

        <div className="space-y-2">
          {loading ? (
            <p className="text-xs text-[#6b6575]">Loading active tokens...</p>
          ) : tokens.length === 0 ? (
            <p className="text-xs text-[#6b6575] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
              No active Personal API Tokens yet. Generate one above or connect via OAuth 2.1 directly in Claude or ChatGPT.
            </p>
          ) : (
            tokens.map((tok) => (
              <div
                key={tok.id}
                className="p-3.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#1c1926]">{tok.name}</span>
                    <code className="text-[11px] font-code-mono px-2 py-0.5 rounded bg-white border border-[#e9e4d9] text-[#5b21b6]">
                      {tok.tokenPrefix}…
                    </code>
                  </div>
                  <p className="text-[11px] text-[#6b6575]">
                    Scopes: {(tok.scopes || []).join(", ")}
                    {tok.lastUsedAt ? ` · Last used ${new Date(tok.lastUsedAt).toLocaleDateString()}` : " · Never used"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={revokingId === tok.id}
                  onClick={() => handleRevoke(tok.id)}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 self-start sm:self-center disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {revokingId === tok.id ? "Revoking..." : "Revoke"}
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
