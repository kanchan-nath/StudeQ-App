import { useState, useEffect } from "react";
import { Presentation, Sparkles, Download, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch } from "../../lib/api.js";

function buildLocalDeck(title, sourceText, slideCount) {
  const cleanTitle = String(title || "Study Presentation").trim();
  const count = Math.max(3, Math.min(10, Number(slideCount) || 5));
  const sentences = String(sourceText || "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);

  const slides = [
    {
      index: 1,
      type: "cover",
      title: cleanTitle,
      bullets: ["Exam-ready visual deck", `${count} structured slides`],
      callout: "StudeQ Slide Studio",
      speakerNotes: `Frame key learning goals for ${cleanTitle}.`,
    },
  ];
  const bodyCount = Math.max(1, count - 2);
  for (let i = 0; i < bodyCount; i += 1) {
    const line = sentences[i] || `Key concept ${i + 1} for ${cleanTitle}`;
    slides.push({
      index: i + 2,
      type: "content",
      title: `Module ${i + 1}`,
      bullets: [line, "Check mechanism & edge cases"],
      callout: `Concept ${i + 1} of ${bodyCount}`,
      speakerNotes: `Explain ${line} with a concrete exam example.`,
    });
  }
  slides.push({
    index: slides.length + 1,
    type: "summary",
    title: "Exam Synthesis",
    bullets: ["Summarize top 3 takeaways", "Schedule active recall follow-up"],
    callout: "Active Recall",
    speakerNotes: "Prompt rapid recall before closing.",
  });
  return { title: cleanTitle, slides };
}

function escapeClientHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPrintableHtml(deck) {
  const sections = (deck.slides || [])
    .map(
      (s) =>
        `<section class="slide"><h2>${escapeClientHtml(s.title)}</h2><ul>${(s.bullets || [])
          .map((b) => `<li>${escapeClientHtml(b)}</li>`)
          .join("")}</ul></section>`
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeClientHtml(
    deck.title
  )}</title><style>body{font-family:sans-serif;background:#fbfaf6;color:#1c1926;padding:24px}.slide{background:#fff;border:1px solid #e9e4d9;border-radius:14px;padding:28px;margin-bottom:20px}@media print{.slide{page-break-after:always}}</style></head><body>${sections}</body></html>`;
}

export default function SlideDeckStudioPanel({
  notes = [],
  onGenerateSlideDeck = null,
  initialDeck = null,
  initialHtml = "",
  onDeckChange = null,
} = {}) {
  const [title, setTitle] = useState(initialDeck?.title || "");
  const [sourceText, setSourceText] = useState("");
  const [slideCount, setSlideCount] = useState(5);
  const [selectedNoteId, setSelectedNoteId] = useState("");
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [deck, setDeck] = useState(initialDeck);
  const [exportHtml, setExportHtml] = useState(initialHtml);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (initialDeck && !deck) {
      setDeck(initialDeck);
      setExportHtml(initialHtml || buildPrintableHtml(initialDeck));
    }
  }, [initialDeck, initialHtml, deck]);

  const handleLoadFromNote = (noteId) => {
    setSelectedNoteId(noteId);
    if (!noteId) return;
    const picked = (notes || []).find((n) => n.id === noteId);
    if (!picked) return;
    setTitle(picked.title || "");
    const compiled = [
      picked.summary,
      ...(picked.sections || []).map((s) => `${s.heading}: ${s.body}`),
      picked.keyTakeaway ? `Key Takeaway: ${picked.keyTakeaway}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    setSourceText(compiled);
    if (formError) setFormError("");
  };

  const applyDeckResult = (nextDeck, nextHtml) => {
    const html = nextHtml || buildPrintableHtml(nextDeck);
    setDeck(nextDeck);
    setExportHtml(html);
    setActiveIdx(0);
    onDeckChange?.(nextDeck, html);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!title.trim() && !sourceText.trim()) {
      setFormError("Please enter a presentation title or paste lecture notes.");
      return;
    }
    setFormError("");
    setLoading(true);
    try {
      if (typeof onGenerateSlideDeck === "function") {
        const result = await onGenerateSlideDeck({
          title: title.trim() || "Study Presentation",
          sourceText,
          slideCount: Number(slideCount),
        });
        if (result?.ok && result.deck) {
          applyDeckResult(result.deck, result.html);
          return;
        }
        if (result?.blockedByQuota) {
          return;
        }
        setFormError(result?.error || "Could not generate slide deck.");
        return;
      }

      const res = await apiFetch("/api/ai/slide-deck", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim() || "Study Presentation",
          sourceText,
          slideCount: Number(slideCount),
        }),
      });
      if (res?.ok && typeof res.json === "function") {
        const payload = await res.json().catch(() => null);
        if (payload?.data?.deck) {
          applyDeckResult(payload.data.deck, payload.data.html);
          return;
        }
      }
      const localDeck = buildLocalDeck(title, sourceText, slideCount);
      applyDeckResult(localDeck, buildPrintableHtml(localDeck));
    } catch {
      const localDeck = buildLocalDeck(title, sourceText, slideCount);
      applyDeckResult(localDeck, buildPrintableHtml(localDeck));
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadHtml = () => {
    if (!deck) return;
    const html = exportHtml || buildPrintableHtml(deck);
    try {
      const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(deck.title || "studeq-slides").replace(/[^a-z0-9-_]+/gi, "_")}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // safe no-op in jsdom
    }
  };

  const currentSlide = deck?.slides?.[activeIdx] || null;

  return (
    <section
      aria-label="AI Slide Deck Studio"
      className="card-paper p-4 sm:p-5 md:p-6 space-y-4 border-[#d9ccf8]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <span className="block text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            VISUAL PRESENTATION BUILDER
          </span>
          <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] flex items-center gap-2">
            <Presentation className="w-5 h-5 text-[#7c3aed] shrink-0" />
            <span>AI Slide Deck Studio</span>
          </h2>
        </div>
        {deck && (
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#e4d7fb]"
          >
            <Download className="w-3.5 h-3.5" />
            Export Printable HTML
          </button>
        )}
      </div>

      <form onSubmit={handleGenerate} className="space-y-3">
        {Array.isArray(notes) && notes.length > 0 && (
          <div>
            <label htmlFor="slide-note-picker" className="sr-only">
              Load content from an existing note
            </label>
            <select
              id="slide-note-picker"
              aria-label="Load from existing note"
              value={selectedNoteId}
              onChange={(e) => handleLoadFromNote(e.target.value)}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-medium text-[#3e3a47]"
            >
              <option value="">Optional: prefill from one of your notes...</option>
              {notes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title} ({n.course})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (formError) setFormError("");
            }}
            placeholder="Presentation topic or title..."
            aria-label="Presentation topic or title"
            className="md:col-span-3 min-h-[38px] px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />
          <select
            aria-label="Slide count"
            value={slideCount}
            onChange={(e) => setSlideCount(Number(e.target.value))}
            className="min-h-[38px] px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-semibold text-[#1c1926]"
          >
            {[4, 5, 6, 8, 10].map((n) => (
              <option key={n} value={n}>
                {n} Slides
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={3}
          value={sourceText}
          onChange={(e) => {
            setSourceText(e.target.value);
            if (formError) setFormError("");
          }}
          placeholder="Paste lecture notes or key points to turn into slides..."
          aria-label="Lecture notes or key points"
          className="w-full px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
        />

        {formError && (
          <p
            role="alert"
            className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {formError}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="btn-violet min-h-[38px] px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? "Building Slides..." : "Generate Slide Deck"}
          </button>
        </div>
      </form>

      {currentSlide && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#fbfaf6] border border-[#d9ccf8] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold">
              {currentSlide.callout || `Slide ${activeIdx + 1}`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous slide"
                disabled={activeIdx === 0}
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg bg-white border border-[#e9e4d9] disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-code-mono text-[#686274] px-1">
                {activeIdx + 1} / {deck.slides.length}
              </span>
              <button
                type="button"
                aria-label="Next slide"
                disabled={activeIdx >= deck.slides.length - 1}
                onClick={() => setActiveIdx((i) => Math.min(deck.slides.length - 1, i + 1))}
                className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg bg-white border border-[#e9e4d9] disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <h3 className="font-display-serif text-xl font-semibold text-[#1c1926]">
            {currentSlide.title}
          </h3>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#3e3a47]">
            {(currentSlide.bullets || []).map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          {currentSlide.speakerNotes && (
            <p className="text-xs text-[#686274] pt-2 border-t border-[#e9e4d9]">
              <strong>Speaker Notes:</strong> {currentSlide.speakerNotes}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
