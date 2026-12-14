import { useState } from "react";
import {
  Laptop,
  Smartphone,
  Tablet,
  LogOut,
  ShieldAlert,
  RefreshCw,
  Megaphone,
  Send,
  Sparkles,
  FileText,
} from "lucide-react";

function DeviceIcon({ deviceType }) {
  if (deviceType === "mobile") return <Smartphone className="w-5 h-5 text-[#7c3aed]" />;
  if (deviceType === "tablet") return <Tablet className="w-5 h-5 text-[#7c3aed]" />;
  return <Laptop className="w-5 h-5 text-[#7c3aed]" />;
}

function formatDateTime(value) {
  if (!value) return "Just now";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ActiveDevicesSection({
  sessions = [],
  loadingSessions = false,
  revokingSessionId = "",
  revokingAll = false,
  onRefreshSessions,
  onRevokeSession,
  onRevokeAllSessions,
}) {
  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e9e4d9]">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[#1c1926]">Active Devices &amp; Sessions</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-xs font-code-mono font-semibold">
                {sessions.length} active
              </span>
            </div>
            <p className="text-xs text-[#686274] mt-1">
              Every browser or device currently signed into your StudeQ account. Signing out a device revokes its access immediately.
            </p>
          </div>

          <button
            type="button"
            onClick={onRefreshSessions}
            disabled={loadingSessions}
            className="px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:bg-[#efe9fd]/60 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSessions ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-[#efe9fd]/60 border border-[#ddd6fe] flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[#5b21b6] shrink-0 mt-0.5" />
          <p className="text-xs text-[#3e3a47] leading-relaxed">
            <strong className="text-[#1c1926]">Automatic Login &amp; Suspicious Activity Alerts:</strong> We email you automatically when a new device signs into your account or if repeated failed login attempts are detected.
          </p>
        </div>

        {loadingSessions && sessions.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#686274]">Loading active devices...</div>
        ) : sessions.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#686274] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl">
            No tracked sessions found yet. Sign in again to register this device.
          </div>
        ) : (
          <div className="space-y-3">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#efe9fd] flex items-center justify-center shrink-0">
                    <DeviceIcon deviceType={session.deviceType} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#1c1926]">{session.deviceName}</p>
                      {session.isCurrent && (
                        <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669] text-[11px] font-semibold">
                          This Device
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#686274] mt-0.5">
                      IP: <span className="font-code-mono">{session.ipAddress || "Unknown"}</span> · Last active:{" "}
                      {formatDateTime(session.lastActiveAt || session.createdAt)}
                    </p>
                  </div>
                </div>

                {!session.isCurrent && (
                  <button
                    type="button"
                    disabled={revokingSessionId === session.id}
                    onClick={() => onRevokeSession(session.id)}
                    className="px-3.5 py-2 rounded-xl border border-red-200 bg-white text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-50 self-start sm:self-auto"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{revokingSessionId === session.id ? "Signing out..." : "Sign Out Device"}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="pt-4 border-t border-[#e9e4d9] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#686274]">
            Notice an unrecognized browser or IP? Sign out everywhere and update your password immediately.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {otherSessionsCount > 0 && (
              <button
                type="button"
                disabled={revokingAll}
                onClick={() => onRevokeAllSessions(false)}
                className="px-4 py-2 rounded-xl border border-[#7c3aed] bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold hover:bg-[#e4d9fc]"
              >
                {revokingAll ? "Revoking..." : `Log Out ${otherSessionsCount} Other Device${otherSessionsCount === 1 ? "" : "s"}`}
              </button>
            )}
            <button
              type="button"
              disabled={revokingAll}
              onClick={() => onRevokeAllSessions(true)}
              className="px-4 py-2 rounded-xl border border-red-200 bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-700"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{revokingAll ? "Signing Out..." : "Log Out From All Devices"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminBroadcastSection({
  sendingBroadcast = false,
  onSendBlogBroadcast,
  onSendFeatureBroadcast,
}) {
  const [mode, setMode] = useState("blog");
  const [blogForm, setBlogForm] = useState({
    title: "",
    excerpt: "",
    url: "",
    tag: "Study Guide",
    readTime: "5 min read",
    ctaLabel: "Read Full Article",
    testOnlyEmail: "",
  });

  const [featureForm, setFeatureForm] = useState({
    title: "",
    summary: "",
    highlightsText: "",
    url: "",
    ctaLabel: "Try It in StudeQ",
    testOnlyEmail: "",
  });

  const handleBlogSubmit = async (e) => {
    e.preventDefault();
    await onSendBlogBroadcast(blogForm);
  };

  const handleFeatureSubmit = async (e) => {
    e.preventDefault();
    const highlights = featureForm.highlightsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    await onSendFeatureBroadcast({
      title: featureForm.title,
      summary: featureForm.summary,
      highlights,
      url: featureForm.url || undefined,
      ctaLabel: featureForm.ctaLabel,
      testOnlyEmail: featureForm.testOnlyEmail,
    });
  };

  return (
    <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#e9e4d9]">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#7c3aed]" />
            <h2 className="text-lg font-bold text-[#1c1926]">Admin Email Broadcasts</h2>
          </div>
          <p className="text-xs text-[#686274] mt-1">
            Send Academic Violet Studio branded blog promotions or new feature announcements to opted-in users via SMTP.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] p-1 self-start">
          <button
            type="button"
            onClick={() => setMode("blog")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              mode === "blog" ? "bg-[#7c3aed] text-white" : "text-[#3e3a47]"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Blog Post</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("feature")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              mode === "feature" ? "bg-[#7c3aed] text-white" : "text-[#3e3a47]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>New Feature</span>
          </button>
        </div>
      </div>

      {mode === "blog" ? (
        <form onSubmit={handleBlogSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">Blog Post Title</span>
              <input
                type="text"
                required
                placeholder="e.g., How Spaced Repetition Doubles Exam Retention"
                value={blogForm.title}
                onChange={(e) => setBlogForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">Short Excerpt</span>
              <textarea
                rows={3}
                required
                placeholder="Summarize why students should read this article..."
                value={blogForm.excerpt}
                onChange={(e) => setBlogForm((p) => ({ ...p, excerpt: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">Blog Post URL</span>
              <input
                type="url"
                required
                placeholder="https://studeq.onrender.com/blog/..."
                value={blogForm.url}
                onChange={(e) => setBlogForm((p) => ({ ...p, url: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#1c1926]">Tag</span>
              <input
                type="text"
                value={blogForm.tag}
                onChange={(e) => setBlogForm((p) => ({ ...p, tag: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#1c1926]">Read Time</span>
              <input
                type="text"
                value={blogForm.readTime}
                onChange={(e) => setBlogForm((p) => ({ ...p, readTime: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">
                Test Preview Email (optional — leave blank to send to all opted-in users)
              </span>
              <input
                type="email"
                placeholder="kanchan.nath.act@gmail.com"
                value={blogForm.testOnlyEmail}
                onChange={(e) => setBlogForm((p) => ({ ...p, testOnlyEmail: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingBroadcast}
              className="btn-violet px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>
                {sendingBroadcast
                  ? "Sending..."
                  : blogForm.testOnlyEmail
                  ? "Send Blog Test Preview"
                  : "Broadcast Blog Post"}
              </span>
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleFeatureSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">Feature Title</span>
              <input
                type="text"
                required
                placeholder="e.g., Active Device Security & Instant GST Billing"
                value={featureForm.title}
                onChange={(e) => setFeatureForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">Release Summary</span>
              <textarea
                rows={3}
                required
                placeholder="Explain what's new and how it helps learners..."
                value={featureForm.summary}
                onChange={(e) => setFeatureForm((p) => ({ ...p, summary: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">Key Highlights (one per line)</span>
              <textarea
                rows={3}
                placeholder={"Control every logged-in device from Settings\nInstant new-device login & suspicious activity alerts"}
                value={featureForm.highlightsText}
                onChange={(e) => setFeatureForm((p) => ({ ...p, highlightsText: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-semibold text-[#1c1926]">
                Test Preview Email (optional — leave blank to send to all opted-in users)
              </span>
              <input
                type="email"
                placeholder="kanchan.nath.act@gmail.com"
                value={featureForm.testOnlyEmail}
                onChange={(e) => setFeatureForm((p) => ({ ...p, testOnlyEmail: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingBroadcast}
              className="btn-violet px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>
                {sendingBroadcast
                  ? "Sending..."
                  : featureForm.testOnlyEmail
                  ? "Send Feature Test Preview"
                  : "Broadcast Feature Update"}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
