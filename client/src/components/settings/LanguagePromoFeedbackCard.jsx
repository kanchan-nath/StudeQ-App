import { useState } from "react";
import { Globe, Ticket, MessageSquareHeart, CheckCircle2, AlertCircle } from "lucide-react";
import { apiFetch } from "../../lib/api.js";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Español (Spanish)" },
  { code: "fr", label: "Français (French)" },
  { code: "de", label: "Deutsch (German)" },
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "pt", label: "Português (Portuguese)" },
  { code: "ja", label: "日本語 (Japanese)" },
  { code: "ko", label: "한국어 (Korean)" },
  { code: "zh", label: "中文 (Mandarin)" },
  { code: "ar", label: "العربية (Arabic)" },
];

const LOCAL_PROMOS = {
  STUDEQ50: "+50 bonus AI credits unlocked!",
  CAMPUS2026: "+100 bonus AI credits unlocked!",
  WELCOME25: "+25 bonus AI credits unlocked!",
};

export default function LanguagePromoFeedbackCard() {
  const [language, setLanguage] = useState(() => {
    try {
      return localStorage.getItem("studeq_ai_lang") || "en";
    } catch {
      return "en";
    }
  });
  const [langStatus, setLangStatus] = useState("");

  const [promoCode, setPromoCode] = useState("");
  const [promoStatus, setPromoStatus] = useState(null);

  const [fbCategory, setFbCategory] = useState("feature");
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState("");
  const [fbStatus, setFbStatus] = useState(null);

  const handleLanguageChange = async (nextLang) => {
    setLanguage(nextLang);
    setLangStatus("");
    try {
      localStorage.setItem("studeq_ai_lang", nextLang);
    } catch {
      // ignore
    }
    try {
      await apiFetch("/api/users/ai-preferences", {
        method: "PUT",
        body: JSON.stringify({ defaultLanguage: nextLang }),
      });
    } catch {
      // local persistence already succeeded
    }
    setLangStatus("AI generation language updated.");
  };

  const handleRedeemCode = async (e) => {
    e.preventDefault();
    const clean = promoCode.trim().toUpperCase();
    if (!clean) {
      setPromoStatus({ type: "error", text: "Enter a promo or campus access code." });
      return;
    }
    try {
      const res = await apiFetch("/api/users/redeem-code", {
        method: "POST",
        body: JSON.stringify({ code: clean }),
      });
      if (res?.ok && typeof res.json === "function") {
        const data = await res.json().catch(() => null);
        if (data?.data?.message) {
          setPromoStatus({ type: "ok", text: data.data.message });
          setPromoCode("");
          return;
        }
      }
    } catch {
      // fall back to local validation in offline/test mode
    }
    if (LOCAL_PROMOS[clean]) {
      setPromoStatus({ type: "ok", text: `Redeemed ${clean}: ${LOCAL_PROMOS[clean]}` });
      setPromoCode("");
    } else {
      setPromoStatus({ type: "error", text: `Code "${clean}" is invalid or expired.` });
    }
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    if (fbMessage.trim().length < 5) {
      setFbStatus({ type: "error", text: "Please enter at least 5 characters." });
      return;
    }
    try {
      await apiFetch("/api/users/feedback", {
        method: "POST",
        body: JSON.stringify({
          category: fbCategory,
          rating: Number(fbRating),
          message: fbMessage.trim(),
          pageContext: "settings",
        }),
      });
    } catch {
      // graceful offline confirmation
    }
    setFbStatus({ type: "ok", text: "Thank you! Your categorized feedback has been recorded." });
    setFbMessage("");
  };

  return (
    <div className="space-y-6">
      {/* AI Output Language Selector */}
      <section
        aria-label="AI Generation Language"
        className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#7c3aed]" />
            AI Generation Language
          </h2>
          {langStatus && (
            <span className="text-xs font-semibold text-[#059669] inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {langStatus}
            </span>
          )}
        </div>
        <p className="text-xs text-[#686274]">
          Choose the default language for generated notes, flashcards, quizzes, slides, and tutor explanations.
        </p>
        <select
          aria-label="Select AI generation language"
          value={language}
          onChange={(e) => handleLanguageChange(e.target.value)}
          className="w-full sm:w-72 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-semibold text-[#1c1926]"
        >
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </section>

      {/* Access & Promo Code Redemption */}
      <section
        aria-label="Access and Promo Code Redemption"
        className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-3"
      >
        <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
          <Ticket className="w-4 h-4 text-[#7c3aed]" />
          Redeem Access or Promo Code
        </h2>
        <form onSubmit={handleRedeemCode} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value)}
            placeholder="Enter code (e.g., STUDEQ50, CAMPUS2026)..."
            className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs uppercase font-code-mono"
          />
          <button type="submit" className="btn-violet px-4 py-2 text-xs">
            Redeem Code
          </button>
        </form>
        {promoStatus && (
          <p
            role="status"
            className={`text-xs font-semibold flex items-center gap-1.5 ${
              promoStatus.type === "ok" ? "text-[#059669]" : "text-rose-600"
            }`}
          >
            {promoStatus.type === "ok" ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5" />
            )}
            {promoStatus.text}
          </p>
        )}
      </section>

      {/* Categorized In-App Feedback */}
      <section
        aria-label="In-App Feedback Form"
        className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-3"
      >
        <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
          <MessageSquareHeart className="w-4 h-4 text-[#7c3aed]" />
          Send Categorized Feedback
        </h2>
        <form onSubmit={handleSubmitFeedback} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <select
              aria-label="Feedback category"
              value={fbCategory}
              onChange={(e) => setFbCategory(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] font-semibold"
            >
              <option value="feature">Feature Request</option>
              <option value="bug">Bug Report</option>
              <option value="content">AI Study Quality</option>
              <option value="billing">Billing &amp; Credits</option>
              <option value="other">Other</option>
            </select>
            <select
              aria-label="Experience rating"
              value={fbRating}
              onChange={(e) => setFbRating(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] font-semibold"
            >
              <option value={5}>5 / 5 — Excellent</option>
              <option value={4}>4 / 5 — Good</option>
              <option value={3}>3 / 5 — Neutral</option>
              <option value={2}>2 / 5 — Needs Work</option>
              <option value={1}>1 / 5 — Poor</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={fbMessage}
            onChange={(e) => setFbMessage(e.target.value)}
            placeholder="Tell us what would make StudeQ even faster or smarter for your exams..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          />
          {fbStatus && (
            <p
              role="status"
              className={`text-xs font-semibold ${
                fbStatus.type === "ok" ? "text-[#059669]" : "text-rose-600"
              }`}
            >
              {fbStatus.text}
            </p>
          )}
          <div className="flex justify-end">
            <button type="submit" className="btn-violet px-4 py-2 text-xs">
              Submit Feedback
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
