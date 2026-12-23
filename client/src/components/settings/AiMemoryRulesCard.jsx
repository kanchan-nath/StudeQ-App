import { useState } from "react";
import { Brain, Plus, Trash2, Save, CheckCircle2 } from "lucide-react";
import { TUTOR_PERSONAS } from "../../lib/tutorCommands.js";
import { apiFetch } from "../../lib/api.js";

const STORAGE_KEY = "studeq_ai_preferences_v1";

function loadLocalPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    memoryItems: [],
    customRules: "",
    defaultPersona: "mentor",
    guidedModeDefault: false,
  };
}

export default function AiMemoryRulesCard() {
  const [prefs, setPrefs] = useState(loadLocalPrefs);
  const [newMemory, setNewMemory] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  const persist = async (next) => {
    setPrefs(next);
    setSavedMsg("");
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setSaving(true);
    try {
      await apiFetch("/api/users/ai-preferences", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      setSavedMsg("AI Memory & Custom Rules saved.");
    } catch {
      setSavedMsg("Saved locally to your workspace.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddMemory = (e) => {
    e.preventDefault();
    const clean = newMemory.trim();
    if (!clean) return;
    const next = {
      ...prefs,
      memoryItems: [...(prefs.memoryItems || []), clean].slice(0, 20),
    };
    setNewMemory("");
    persist(next);
  };

  return (
    <section
      aria-label="AI Memory and Custom Rules"
      className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            PERSONALIZED AI TUTOR
          </span>
          <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
            <Brain className="w-4 h-4 text-[#7c3aed]" />
            Persistent Memory &amp; Custom AI Rules
          </h2>
        </div>
        {savedMsg && (
          <span className="text-xs font-semibold text-[#059669] inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {savedMsg}
          </span>
        )}
      </div>

      {/* Default Persona & Socratic Mode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-semibold text-[#1c1926] block">Default Tutor Persona</span>
          <select
            value={prefs.defaultPersona || "mentor"}
            onChange={(e) => setPrefs((p) => ({ ...p, defaultPersona: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
          >
            {TUTOR_PERSONAS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} — {p.desc}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] cursor-pointer self-end">
          <input
            type="checkbox"
            checked={Boolean(prefs.guidedModeDefault)}
            onChange={(e) =>
              setPrefs((p) => ({ ...p, guidedModeDefault: e.target.checked }))
            }
          />
          <span className="font-semibold text-[#1c1926]">
            Enable Guided Socratic Mode by default
          </span>
        </label>
      </div>

      {/* Persistent Memory Items */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold text-[#1c1926]">
          Student Memory Bank ({(prefs.memoryItems || []).length}/20)
        </p>
        <form onSubmit={handleAddMemory} className="flex gap-2">
          <input
            type="text"
            value={newMemory}
            onChange={(e) => setNewMemory(e.target.value)}
            placeholder="Add a persistent fact (e.g., Preparing for USMLE Step 1, prefer concise bullet lists)..."
            className="flex-1 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Memory
          </button>
        </form>

        {(prefs.memoryItems || []).length > 0 && (
          <div className="space-y-1.5">
            {prefs.memoryItems.map((item, idx) => (
              <div
                key={`${item}-${idx}`}
                className="px-3 py-2 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-center justify-between gap-2 text-xs text-[#1c1926]"
              >
                <span>{item}</span>
                <button
                  type="button"
                  aria-label={`Remove memory ${item}`}
                  onClick={() =>
                    persist({
                      ...prefs,
                      memoryItems: prefs.memoryItems.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Custom AI Rules */}
      <div className="space-y-1.5">
        <label htmlFor="custom-ai-rules" className="text-xs font-semibold text-[#1c1926] block">
          Custom AI System Rules
        </label>
        <textarea
          id="custom-ai-rules"
          rows={3}
          value={prefs.customRules || ""}
          onChange={(e) => setPrefs((p) => ({ ...p, customRules: e.target.value }))}
          placeholder="Example: Always highlight common exam traps at the end and use SI units."
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={() => persist(prefs)}
          className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? "Saving..." : "Save AI Preferences"}
        </button>
      </div>
    </section>
  );
}
