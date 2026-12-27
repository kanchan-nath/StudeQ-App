import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ShieldCheck, Plug, AlertCircle, CheckCircle2, XCircle } from "lucide-react";
import { getOAuthClientInfo, submitOAuthDecision } from "../../lib/mcpApi.js";

const SCOPE_LABELS = {
  "notes:read": "Read your StudeQ notes, folders, and courses",
  "notes:write": "Save AI responses into your StudeQ notes and create folders (0 credits)",
  offline_access: "Stay connected automatically without signing in every hour",
};

export default function OAuthConsentPage() {
  const [searchParams] = useSearchParams();
  const [clientInfo, setClientInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const info = await getOAuthClientInfo(searchParams.toString());
        if (active) setClientInfo(info);
      } catch (err) {
        if (active) setError(err?.message || "Invalid or expired OAuth authorization request.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleDecision = async (decision) => {
    setSubmitting(true);
    setError("");
    try {
      const payload = {
        client_id: searchParams.get("client_id") || "",
        redirect_uri: searchParams.get("redirect_uri") || "",
        code_challenge: searchParams.get("code_challenge") || "",
        code_challenge_method: searchParams.get("code_challenge_method") || "S256",
        scope: searchParams.get("scope") || "notes:read notes:write",
        state: searchParams.get("state") || "",
        resource: searchParams.get("resource") || "",
        decision,
      };
      const result = await submitOAuthDecision(payload);
      if (result?.redirectUrl) {
        window.location.assign(result.redirectUrl);
      }
    } catch (err) {
      setError(err?.message || "Could not complete authorization.");
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto py-8 px-4">
      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#efe9fd] text-[#7c3aed] flex items-center justify-center shrink-0">
            <Plug className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
              STUDEQ MCP AUTHORIZATION
            </p>
            <h1 className="font-display-serif text-xl font-bold text-[#1c1926]">
              Connect External AI Tool
            </h1>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-[#6b6575]">Verifying requesting application...</p>
        ) : error ? (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : clientInfo ? (
          <>
            <div className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-1.5">
              <p className="text-sm text-[#1c1926]">
                <strong>{clientInfo.clientName}</strong> wants to connect to your StudeQ workspace.
              </p>
              <p className="text-xs text-[#6b6575]">
                Redirect destination:{" "}
                <code className="font-code-mono text-[#5b21b6]">{clientInfo.redirectHost}</code>
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6b6575]">
                Requested Permissions
              </p>
              <ul className="space-y-2">
                {(clientInfo.scopes || []).map((scope) => (
                  <li
                    key={scope}
                    className="flex items-start gap-2 text-xs text-[#1c1926] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#7c3aed] shrink-0 mt-0.5" />
                    <span>{SCOPE_LABELS[scope] || scope}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDecision("deny")}
                className="px-4 py-2.5 rounded-xl border border-[#e9e4d9] bg-white text-[#3e3a47] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#fbfaf6] disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" />
                Deny
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDecision("approve")}
                className="btn-violet px-4 py-2.5 text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? "Connecting..." : "Approve & Connect"}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
