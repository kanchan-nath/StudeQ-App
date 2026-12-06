import { useState, useMemo, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Layers,
  Plus,
  Image,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { parseClozeDeletions } from "../../lib/workspaceEngine.js";

export default function FlashcardsStudioPage({ forceView = null }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { store, activeCourse, totalDueCards, gradeFlashcard, createDeck, deleteDeck, addOcclusionMask } = useWorkspace();

  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [deckTitle, setDeckTitle] = useState("");
  const [cardMode, setCardMode] = useState("cloze");
  const [clozeInput, setClozeInput] = useState(
    store.isTrialMode ? "SN2 reaction proceeds with [[100% Walden inversion]] via [[backside attack]]." : ""
  );
  const [frontInput, setFrontInput] = useState("");
  const [backInput, setBackInput] = useState("");

  const activeOcclusion = store.occlusionDecks[0] || null;
  const [masks, setMasks] = useState(activeOcclusion?.masks || []);
  const [newMaskLabel, setNewMaskLabel] = useState("");

  useEffect(() => {
    if (activeOcclusion?.masks) {
      setMasks(activeOcclusion.masks);
    }
  }, [activeOcclusion?.id, activeOcclusion?.masks?.length]);

  const filteredDecks = useMemo(
    () =>
      store.decks.filter(
        (d) => activeCourse === "All Courses" || d.course === activeCourse
      ),
    [store.decks, activeCourse]
  );

  const activeDeck = useMemo(
    () => store.decks.find((d) => d.id === id) || filteredDecks[0] || store.decks[0],
    [id, filteredDecks, store.decks]
  );

  const isBuilderView = forceView === "builder";
  const isRunnerView = forceView === "runner";
  const isOcclusionView = forceView === "occlusion";

  useEffect(() => {
    if (!isRunnerView) return undefined;
    const onKey = (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isRunnerView]);

  if (isOcclusionView) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/flashcards" className="p-2 rounded-xl bg-white border border-[#e9e4d9]">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <span className="text-xs font-code-mono text-[#7c3aed]">IMAGE OCCLUSION STUDIO</span>
              <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
                {activeOcclusion?.title || "Diagram Occlusion Masking"}
              </h1>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMasks((prev) => prev.map((m) => ({ ...m, revealed: false })))}
              className="px-3.5 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Hide All
            </button>
            <button
              type="button"
              onClick={() => setMasks((prev) => prev.map((m) => ({ ...m, revealed: true })))}
              className="px-3.5 py-2 rounded-xl bg-[#efe9fd] text-xs font-semibold text-[#5b21b6] inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Reveal All
            </button>
          </div>
        </div>

        <div className="card-paper p-5 space-y-4">
          <p className="text-xs text-[#686274]">
            Click any violet occlusion box below to reveal or conceal the structure.
          </p>
          <div className="relative w-full h-72 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] overflow-hidden">
            <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="none" aria-hidden="true">
              <line x1="22" y1="47" x2="48" y2="36" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 2" />
              <line x1="58" y1="36" x2="78" y2="49" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 2" />
              <circle cx="53" cy="36" r="10" fill="#fff4cb" stroke="#d97706" strokeWidth="0.8" />
            </svg>
            {masks.map((mask) => (
              <button
                key={mask.id}
                type="button"
                onClick={() =>
                  setMasks((prev) =>
                    prev.map((m) => (m.id === mask.id ? { ...m, revealed: !m.revealed } : m))
                  )
                }
                style={{ left: `${mask.x}%`, top: `${mask.y}%`, width: `${mask.w}%`, height: `${mask.h}%` }}
                className={`absolute rounded-lg text-[11px] font-semibold px-2 flex items-center justify-center transition-all ${
                  mask.revealed
                    ? "bg-white border-2 border-[#059669] text-[#059669]"
                    : "bg-[#7c3aed] text-white shadow-md"
                }`}
              >
                {mask.revealed ? mask.label : "Click to Reveal"}
              </button>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newMaskLabel.trim()) return;
              const nextX = 20 + (masks.length * 14) % 55;
              const saved = await addOcclusionMask({
                occId: activeOcclusion?.id || null,
                title: activeOcclusion?.title || "Study Diagram",
                course: activeCourse,
                label: newMaskLabel.trim(),
                x: nextX,
                y: 66,
                w: 22,
                h: 16,
              });
              if (saved?.masks) {
                setMasks(saved.masks);
              }
              setNewMaskLabel("");
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newMaskLabel}
              onChange={(e) => setNewMaskLabel(e.target.value)}
              placeholder="Add occlusion label (e.g., Equatorial C-H Bond)..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
            <button type="submit" className="btn-violet px-4 py-2 text-xs">
              + Add Mask Box
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (isBuilderView) {
    const clozePreview = parseClozeDeletions(clozeInput);

    const handleSave = async (e) => {
      e.preventDefault();
      if (cardMode === "cloze" && !clozeInput.trim()) return;
      if (cardMode === "manual" && (!frontInput.trim() || !backInput.trim())) return;

      const cards =
        cardMode === "cloze"
          ? [
              {
                front: clozePreview.maskedText,
                back: clozePreview.clozes.join(" · ") || clozeInput.trim(),
                clozeTemplate: clozeInput,
                topic: "Cloze Recall",
              },
            ]
          : [
              {
                front: frontInput.trim(),
                back: backInput.trim(),
                topic: "Manual Card",
              },
            ];

      const deck = await createDeck({
        title: deckTitle.trim() || "Custom Study Deck",
        course: activeCourse,
        cards,
      });
      if (deck?.id) navigate(`/flashcards/${deck.id}/study`);
    };

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Link to="/flashcards" className="p-2 rounded-xl bg-white border border-[#e9e4d9]">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
              Flashcard Creation Studio
            </h1>
            <p className="text-xs text-[#686274]">Build Cloze deletions or classic active recall pairs.</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="card-paper p-6 space-y-5">
          <input
            type="text"
            value={deckTitle}
            onChange={(e) => setDeckTitle(e.target.value)}
            placeholder="Deck Title (e.g., Core Definitions & Formulas)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          />

          <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1">
            {[
              { id: "cloze", label: "Cloze [[Bracket]]" },
              { id: "manual", label: "Front / Back Q&A" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setCardMode(m.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  cardMode === m.id ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {cardMode === "cloze" ? (
            <div className="space-y-3">
              <textarea
                rows={3}
                value={clozeInput}
                onChange={(e) => setClozeInput(e.target.value)}
                placeholder="Type a fact with [[double brackets]] around terms to hide..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <div className="p-4 rounded-xl bg-[#efe9fd]/50 border border-[#d9ccf8] space-y-1">
                <p className="text-[11px] font-code-mono text-[#5b21b6] uppercase">Live Cloze Preview</p>
                <p className="text-sm font-medium text-[#1c1926]">{clozePreview.maskedText || "Enter text above to preview"}</p>
                <p className="text-xs text-[#059669]">
                  Hidden targets: {clozePreview.clozes.join(", ") || "None"}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                type="text"
                value={frontInput}
                onChange={(e) => setFrontInput(e.target.value)}
                placeholder="Front question..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <textarea
                rows={3}
                value={backInput}
                onChange={(e) => setBackInput(e.target.value)}
                placeholder="Back answer & rationale..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
            </div>
          )}

          <button type="submit" className="btn-violet w-full py-2.5 text-sm">
            Save Deck &amp; Launch FSRS Runner →
          </button>
        </form>
      </div>
    );
  }

  if (isRunnerView && activeDeck) {
    const cards = activeDeck.cards || [];
    const currentCard = cards[cardIndex] || cards[0];
    const finished = cardIndex >= cards.length;

    const handleRate = (rating) => {
      if (currentCard) gradeFlashcard(activeDeck.id, currentCard.id, rating);
      setFlipped(false);
      setCardIndex((idx) => idx + 1);
    };

    if (finished || !currentCard) {
      return (
        <div className="max-w-xl mx-auto py-8 card-paper p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-[#059669] mx-auto" />
          <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
            FSRS Review Session Complete
          </h1>
          <p className="text-sm text-[#686274]">
            All {cards.length} items rescheduled dynamically using FSRS stability curves.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setCardIndex(0);
                setFlipped(false);
              }}
              className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Review Again
            </button>
            <Link to="/flashcards" className="btn-violet px-4 py-2 text-xs">
              Back to Decks Hub
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between text-xs">
          <Link to="/flashcards" className="font-semibold text-[#686274] hover:text-[#1c1926]">
            ← Exit Study Runner
          </Link>
          <span className="font-code-mono text-[#7c3aed] font-semibold">
            Card {cardIndex + 1} of {cards.length} · {currentCard.topic}
          </span>
        </div>

        <div className="perspective-1000">
          <div
            onClick={() => setFlipped((f) => !f)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter") setFlipped((f) => !f);
            }}
            aria-label="Flip flashcard"
            className="card-paper p-8 min-h-[260px] flex flex-col items-center justify-center text-center cursor-pointer transition-all hover:border-[#7c3aed]"
          >
            <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#686274] mb-3">
              {flipped ? "ANSWER" : "ACTIVE RECALL PROMPT"}
            </span>
            <p className="font-display-serif text-xl md:text-2xl text-[#1c1926] leading-snug">
              {flipped ? currentCard.back : currentCard.front}
            </p>
            {!flipped && (
              <span className="mt-6 text-xs text-[#7c3aed] font-medium">
                Tap card or press Space to Reveal Answer
              </span>
            )}
          </div>
        </div>

        {!flipped ? (
          <button
            type="button"
            onClick={() => setFlipped(true)}
            className="btn-violet w-full py-3 text-sm"
          >
            Reveal Answer
          </button>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { id: "again", label: "Again", sub: "< 10m", cls: "bg-rose-50 border-rose-200 text-rose-700" },
              { id: "hard", label: "Hard", sub: "1 day", cls: "bg-amber-50 border-amber-200 text-amber-700" },
              { id: "good", label: "Good", sub: "4 days", cls: "bg-[#efe9fd] border-[#d9ccf8] text-[#5b21b6]" },
              { id: "easy", label: "Easy", sub: "7+ days", cls: "bg-[#ecfdf5] border-emerald-200 text-[#059669]" },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleRate(btn.id)}
                className={`p-3 rounded-xl border text-center font-semibold transition-transform active:scale-95 ${btn.cls}`}
              >
                <span className="block text-sm">{btn.label}</span>
                <span className="block text-[11px] font-code-mono opacity-80">{btn.sub}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            FSRS Spaced <span className="italic text-[#7c3aed]">Flashcards Hub</span>
          </h1>
          <p className="text-sm text-[#686274]">
            {totalDueCards} total due cards prioritized for peak long-term retention.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate("/flashcards/occlusion")}
            className="px-3.5 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Image className="w-4 h-4" />
            Image Occlusion
          </button>
          <button
            type="button"
            onClick={() => navigate("/flashcards/new")}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Create Deck
          </button>
        </div>
      </div>

      {filteredDecks.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-3">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">No flashcard decks yet</p>
          <p className="text-xs text-[#686274]">
            Create your first Cloze or Q&amp;A deck to start FSRS spaced repetition scheduling.
          </p>
          <button
            type="button"
            onClick={() => navigate("/flashcards/new")}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Create First Deck
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDecks.map((deck) => (
            <div key={deck.id} className="card-paper p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold">
                    {deck.course}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-code-mono text-[#7c3aed] font-semibold">
                      {deck.dueCount} due · {deck.retention}% retention
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteDeck(deck.id)}
                      className="text-[11px] font-code-mono text-rose-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                  {deck.title}
                </h2>
                <p className="text-xs text-[#686274]">{deck.cards.length} cards in deck</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/flashcards/${deck.id}/study`)}
                className="btn-violet py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Layers className="w-4 h-4" />
                Study Due Queue →
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
