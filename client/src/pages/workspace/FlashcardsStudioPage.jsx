import { useState, useMemo, useEffect, useRef } from "react";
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
  Sparkles,
  FileText,
  Camera,
  Video,
  Mic,
  Clipboard,
  Tag,
  BookOpen,
  Star,
  Volume2,
  VolumeX,
  ArrowLeftRight,
  Lightbulb,
  Search,
  Upload,
  Download,
  Pencil,
  Trash2,
  Keyboard,
  X,
  BellRing,
  AlertTriangle,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { parseClozeDeletions } from "../../lib/workspaceEngine.js";
import PdfDropzone from "../../components/workspace/PdfDropzone.jsx";
import PhotoOcrCaptureInput from "../../components/workspace/capture/PhotoOcrCaptureInput.jsx";
import YouTubeCaptureInput from "../../components/workspace/capture/YouTubeCaptureInput.jsx";
import AudioRecCaptureInput from "../../components/workspace/capture/AudioRecCaptureInput.jsx";
import PasteCaptureInput from "../../components/workspace/capture/PasteCaptureInput.jsx";
import { validatePdfFile, stripPdfExtension } from "../../lib/pdfFileUtils.js";
import { extractYouTubeId } from "../../lib/youtubeUrlUtils.js";
import CardsBrowserTable from "../../components/flashcards/CardsBrowserTable.jsx";
import ImportExportModal from "../../components/flashcards/ImportExportModal.jsx";
import StudyArcadeHub from "../../components/arcade/StudyArcadeHub.jsx";

const SOURCE_TABS = [
  { id: "Topic", label: "Topic", icon: Tag },
  { id: "PDF", label: "PDF", icon: FileText },
  { id: "Photo OCR", label: "Photo OCR", icon: Camera },
  { id: "YouTube", label: "YouTube", icon: Video },
  { id: "Audio Rec", label: "Audio", icon: Mic },
  { id: "Paste", label: "Paste Text", icon: Clipboard },
  { id: "Note", label: "StudeQ Note", icon: BookOpen },
];

const CARD_STYLES = [
  { id: "mixed", label: "Mixed (Q&A + Cloze)" },
  { id: "basic", label: "Basic Q&A" },
  { id: "cloze", label: "Cloze [[Blank]]" },
];

const COUNT_PRESETS = [5, 10, 15, 20, 30];

/**
 * Renders inline backticked code segments (`code`) as clean Academic Violet monospace pills.
 */
function FormattedCardText({ text }) {
  const str = String(text || "");
  if (!str.includes("`")) return <>{str}</>;
  const parts = str.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
          return (
            <code
              key={idx}
              className="px-1.5 py-0.5 mx-0.5 rounded-md bg-[#f3efe6] border border-[#e9e4d9] font-code-mono text-[0.88em] text-[#5b21b6]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

const normalizeAnswerForCompare = (val) =>
  String(val || "")
    .toLowerCase()
    .replace(/[`'".,!?;:()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const evaluateTypedRecall = (typed, expected) => {
  const a = normalizeAnswerForCompare(typed);
  const b = normalizeAnswerForCompare(expected);
  if (!a || !b) return { matched: false, score: 0 };
  if (a === b || b.includes(a) && a.length >= Math.max(4, Math.floor(b.length * 0.55))) {
    return { matched: true, score: 100 };
  }
  const aTokens = new Set(a.split(" ").filter((t) => t.length > 2));
  const bTokens = b.split(" ").filter((t) => t.length > 2);
  if (bTokens.length === 0) return { matched: a === b, score: a === b ? 100 : 0 };
  const hits = bTokens.filter((t) => aTokens.has(t)).length;
  const pct = Math.round((hits / bTokens.length) * 100);
  return { matched: pct >= 70, score: pct };
};

const exportDeckToAnkiCsv = (deck) => {
  if (!deck) return;
  const esc = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
  const header = "Front,Back,Topic,Hint";
  const rows = (deck.cards || []).map((c) =>
    [esc(c.front), esc(c.back), esc(c.topic || deck.course || "General"), esc(c.hint || "")].join(",")
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(deck.title || "studeq-deck").replace(/[^a-z0-9-_]+/gi, "_")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export default function FlashcardsStudioPage({ forceView = null }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    totalDueCards,
    flashcardJob,
    gradeFlashcard,
    createDeck,
    deleteDeck,
    generateAiFlashcardDeck,
    addFlashcardToDeck,
    updateFlashcardInDeck,
    deleteFlashcardFromDeck,
    importFlashcardsCsv,
    bulkUpdateFlashcards,
    importFormattedFlashcards,
    addOcclusionMask,
    saveOcclusionDiagram,
    removeOcclusionMask,
  } = useWorkspace();

  // --- AI Generator State ---
  const [genSource, setGenSource] = useState("Topic");
  const [genTitle, setGenTitle] = useState("");
  const [genTopic, setGenTopic] = useState("");
  const [genRawText, setGenRawText] = useState("");
  const [genYoutubeUrl, setGenYoutubeUrl] = useState("");
  const [genPdfFile, setGenPdfFile] = useState(null);
  const [genPhotoFiles, setGenPhotoFiles] = useState([]);
  const [genAudioFile, setGenAudioFile] = useState(null);
  const [genNoteId, setGenNoteId] = useState("");
  const [genCardStyle, setGenCardStyle] = useState("mixed");
  const [genCount, setGenCount] = useState(10);
  const [genSubmitting, setGenSubmitting] = useState(false);
  const [genError, setGenError] = useState("");
  const [genQueuedNotice, setGenQueuedNotice] = useState("");

  // --- Hub Library & CSV Import / Card Manager State ---
  const [deckSearch, setDeckSearch] = useState("");
  const [deckFilter, setDeckFilter] = useState("all");
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [arcadeOpen, setArcadeOpen] = useState(false);
  const [managerView, setManagerView] = useState("cards");
  const [csvTitle, setCsvTitle] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvError, setCsvError] = useState("");
  const [managingDeckId, setManagingDeckId] = useState(null);
  const [cardSearch, setCardSearch] = useState("");
  const [cardStarredOnly, setCardStarredOnly] = useState(false);
  const [newCardFront, setNewCardFront] = useState("");
  const [newCardBack, setNewCardBack] = useState("");
  const [newCardHint, setNewCardHint] = useState("");
  const [newCardTopic, setNewCardTopic] = useState("");
  const [editingCardId, setEditingCardId] = useState(null);
  const [editDraft, setEditDraft] = useState({ front: "", back: "", hint: "", topic: "" });

  // --- Study Runner State ---
  const [studyMode, setStudyMode] = useState("due"); // due | cram | starred | type
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [swapSides, setSwapSides] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [typedEval, setTypedEval] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [sessionStats, setSessionStats] = useState({ again: 0, hard: 0, good: 0, easy: 0 });

  // --- Manual Builder State ---
  const [deckTitle, setDeckTitle] = useState("");
  const [cardMode, setCardMode] = useState("cloze");
  const [clozeInput, setClozeInput] = useState(
    store.isTrialMode ? "SN2 reaction proceeds with [[100% Walden inversion]] via [[backside attack]]." : ""
  );
  const [frontInput, setFrontInput] = useState("");
  const [backInput, setBackInput] = useState("");
  const [builderHint, setBuilderHint] = useState("");

  // --- Image Occlusion State ---
  const activeOcclusion = store.occlusionDecks[0] || null;
  const [masks, setMasks] = useState(activeOcclusion?.masks || []);
  const [occTitle, setOccTitle] = useState(activeOcclusion?.title || "Study Diagram");
  const [occImageUrl, setOccImageUrl] = useState(activeOcclusion?.imageUrl || "");
  const [newMaskLabel, setNewMaskLabel] = useState("");
  const [occError, setOccError] = useState("");
  const [dragBox, setDragBox] = useState(null);
  const [pendingBox, setPendingBox] = useState(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!activeOcclusion) return;
    const raf = requestAnimationFrame(() => {
      setMasks(activeOcclusion.masks || []);
      setOccTitle(activeOcclusion.title || "Study Diagram");
      setOccImageUrl(activeOcclusion.imageUrl || "");
    });
    return () => cancelAnimationFrame(raf);
  }, [activeOcclusion]);

  const filteredDecks = useMemo(() => {
    const q = deckSearch.trim().toLowerCase();
    return (store.decks || []).filter((d) => {
      if (activeCourse !== "All Courses" && d.course !== activeCourse) return false;
      if (deckFilter === "due" && Number(d.dueCount || 0) <= 0) return false;
      if (deckFilter === "starred" && !(d.cards || []).some((c) => c.starred)) return false;
      if (q) {
        const hay = `${d.title} ${d.course} ${d.sourceType || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [store.decks, activeCourse, deckSearch, deckFilter]);

  const activeDeck = useMemo(
    () => (store.decks || []).find((d) => d.id === id) || filteredDecks[0] || store.decks?.[0] || null,
    [id, filteredDecks, store.decks]
  );

  const managingDeck = useMemo(
    () => (store.decks || []).find((d) => d.id === managingDeckId) || null,
    [store.decks, managingDeckId]
  );

  const managedCards = useMemo(() => {
    if (!managingDeck) return [];
    const q = cardSearch.trim().toLowerCase();
    return (managingDeck.cards || []).filter((c) => {
      if (cardStarredOnly && !c.starred) return false;
      if (q) {
        const hay = `${c.front} ${c.back} ${c.topic || ""} ${c.hint || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [managingDeck, cardSearch, cardStarredOnly]);

  const isBuilderView = forceView === "builder";
  const isRunnerView = forceView === "runner";
  const isOcclusionView = forceView === "occlusion";

  // Build study queue according to selected mode
  const studyCards = useMemo(() => {
    if (!activeDeck) return [];
    const all = activeDeck.cards || [];
    let list = all;
    if (studyMode === "due") {
      const due = all.filter((c) => c.dueNow !== false);
      list = due.length > 0 ? due : all;
    } else if (studyMode === "starred") {
      list = all.filter((c) => c.starred);
    } else if (studyMode === "cram") {
      list = [...all];
      // Deterministic Fisher-Yates using shuffleSeed
      let seed = shuffleSeed + 1;
      for (let i = list.length - 1; i > 0; i -= 1) {
        seed = (seed * 9301 + 49297) % 233280;
        const j = seed % (i + 1);
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    return list;
  }, [activeDeck, studyMode, shuffleSeed]);

  const currentCard = studyCards[cardIndex] || null;

  // Cancel speech synthesis when switching cards or unmounting
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [cardIndex, activeDeck?.id]);

  const speakText = (text) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      if (isSpeaking) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text || "").replace(/`/g, ""));
      utter.rate = 1.0;
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      setIsSpeaking(false);
    }
  };

  const handleRateCard = (rating) => {
    if (currentCard && activeDeck) {
      gradeFlashcard(activeDeck.id, currentCard.id, rating);
    }
    setSessionStats((prev) => ({ ...prev, [rating]: (prev[rating] || 0) + 1 }));
    setFlipped(false);
    setShowHint(false);
    setTypedAnswer("");
    setTypedEval(null);
    setCardIndex((idx) => idx + 1);
  };

  // Keyboard shortcuts in Study Runner (disabled when typing in form controls)
  useEffect(() => {
    if (!isRunnerView || !currentCard) return undefined;
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key.toLowerCase() === "h" && currentCard.hint) {
        e.preventDefault();
        setShowHint((h) => !h);
      } else if (e.key.toLowerCase() === "s" && activeDeck) {
        e.preventDefault();
        updateFlashcardInDeck(activeDeck.id, currentCard.id, { starred: !currentCard.starred });
      } else if (flipped) {
        if (e.key === "1") handleRateCard("again");
        else if (e.key === "2") handleRateCard("hard");
        else if (e.key === "3") handleRateCard("good");
        else if (e.key === "4") handleRateCard("easy");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isRunnerView, currentCard, flipped, activeDeck]);

  // =========================================================================
  // VIEW 1: IMAGE OCCLUSION STUDIO (/flashcards/occlusion)
  // =========================================================================
  if (isOcclusionView) {
    const handleImageUpload = (e) => {
      setOccError("");
      const file = e.target.files?.[0];
      if (!file) return;
      if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
        setOccError("Please select a PNG, JPG, or WebP diagram image.");
        return;
      }
      if (file.size > 4 * 1024 * 1024) {
        setOccError("Image must be under 4 MB.");
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result || "");
        if (!dataUrl) return;
        setOccImageUrl(dataUrl);
        const saved = await saveOcclusionDiagram({
          occId: activeOcclusion?.id || null,
          title: occTitle.trim() || file.name.replace(/\.[^/.]+$/, "") || "Study Diagram",
          course: activeCourse,
          imageUrl: dataUrl,
        });
        if (saved?.masks) setMasks(saved.masks);
      };
      reader.readAsDataURL(file);
    };

    const getPercentPoint = (e) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return null;
      const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      return { x, y };
    };

    const handleCanvasMouseDown = (e) => {
      if (e.target.closest("button")) return;
      const pt = getPercentPoint(e);
      if (!pt) return;
      setDragBox({ startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, w: 0, h: 0 });
    };

    const handleCanvasMouseMove = (e) => {
      if (!dragBox) return;
      const pt = getPercentPoint(e);
      if (!pt) return;
      const x = Math.min(dragBox.startX, pt.x);
      const y = Math.min(dragBox.startY, pt.y);
      const w = Math.abs(pt.x - dragBox.startX);
      const h = Math.abs(pt.y - dragBox.startY);
      setDragBox({ ...dragBox, x, y, w, h });
    };

    const handleCanvasMouseUp = () => {
      if (!dragBox) return;
      if (dragBox.w >= 4 && dragBox.h >= 4) {
        setPendingBox({
          x: Math.round(dragBox.x),
          y: Math.round(dragBox.y),
          w: Math.round(dragBox.w),
          h: Math.round(dragBox.h),
        });
      }
      setDragBox(null);
    };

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
                {occTitle || "Diagram Occlusion Masking"}
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 cursor-pointer hover:border-[#7c3aed]">
              <Upload className="w-3.5 h-3.5 text-[#7c3aed]" />
              Upload Diagram Image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Upload diagram image"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#686274]">
              Upload any anatomy, circuit, or reaction diagram, click-and-drag to draw a mask region, or add a label below. Click any violet box to reveal.
            </p>
            {pendingBox && (
              <span className="text-[11px] font-code-mono px-2.5 py-1 rounded-full bg-[#efe9fd] text-[#5b21b6]">
                Selected box: {pendingBox.w}% × {pendingBox.h}% at ({pendingBox.x}%, {pendingBox.y}%)
              </span>
            )}
          </div>

          {occError && (
            <div className="p-3 rounded-xl bg-[#fef2f2] border border-rose-200 text-xs text-rose-700 font-medium">
              {occError}
            </div>
          )}

          <div
            ref={canvasRef}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            className="relative w-full h-80 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] overflow-hidden select-none cursor-crosshair"
          >
            {occImageUrl ? (
              <img
                src={occImageUrl}
                alt={occTitle || "Study diagram"}
                draggable={false}
                className="w-full h-full object-contain pointer-events-none"
              />
            ) : (
              <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" preserveAspectRatio="none" aria-hidden="true">
                <line x1="22" y1="47" x2="48" y2="36" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 2" />
                <line x1="58" y1="36" x2="78" y2="49" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 2" />
                <circle cx="53" cy="36" r="10" fill="#fff4cb" stroke="#d97706" strokeWidth="0.8" />
              </svg>
            )}

            {dragBox && (
              <div
                style={{
                  left: `${dragBox.x}%`,
                  top: `${dragBox.y}%`,
                  width: `${dragBox.w}%`,
                  height: `${dragBox.h}%`,
                }}
                className="absolute border-2 border-dashed border-[#7c3aed] bg-[#7c3aed]/20 rounded-lg pointer-events-none"
              />
            )}

            {pendingBox && !dragBox && (
              <div
                style={{
                  left: `${pendingBox.x}%`,
                  top: `${pendingBox.y}%`,
                  width: `${pendingBox.w}%`,
                  height: `${pendingBox.h}%`,
                }}
                className="absolute border-2 border-[#059669] bg-[#059669]/15 rounded-lg pointer-events-none"
              />
            )}

            {masks.map((mask, idx) => (
              <div
                key={mask.id}
                style={{ left: `${mask.x}%`, top: `${mask.y}%`, width: `${mask.w}%`, height: `${mask.h}%` }}
                className="absolute group"
              >
                <button
                  type="button"
                  onClick={() =>
                    setMasks((prev) =>
                      prev.map((m) => (m.id === mask.id ? { ...m, revealed: !m.revealed } : m))
                    )
                  }
                  className={`w-full h-full rounded-lg text-[11px] font-semibold px-2 flex items-center justify-center transition-all ${
                    mask.revealed
                      ? "bg-white/95 border-2 border-[#059669] text-[#059669]"
                      : "bg-[#7c3aed] text-white shadow-md"
                  }`}
                >
                  {mask.revealed ? mask.label : "Click to Reveal"}
                </button>
                {activeOcclusion?.id && (
                  <button
                    type="button"
                    aria-label={`Delete occlusion box ${idx + 1}`}
                    title={`Delete ${mask.label}`}
                    onClick={async (e) => {
                      e.stopPropagation();
                      const updated = await removeOcclusionMask(activeOcclusion.id, mask.id);
                      if (updated?.masks) setMasks(updated.masks);
                      else setMasks((prev) => prev.filter((m) => m.id !== mask.id));
                    }}
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-white border border-[#e9e4d9] text-[#686274] hover:text-rose-600 shadow-xs inline-flex items-center justify-center opacity-80 group-hover:opacity-100"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newMaskLabel.trim()) return;
              const box = pendingBox || {
                x: 20 + ((masks.length * 14) % 55),
                y: 66,
                w: 22,
                h: 16,
              };
              const saved = await addOcclusionMask({
                occId: activeOcclusion?.id || null,
                title: occTitle.trim() || "Study Diagram",
                course: activeCourse,
                label: newMaskLabel.trim(),
                ...box,
              });
              if (saved?.masks) {
                setMasks(saved.masks);
              }
              setNewMaskLabel("");
              setPendingBox(null);
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={newMaskLabel}
              onChange={(e) => setNewMaskLabel(e.target.value)}
              placeholder="Add occlusion label (e.g., Equatorial C-H Bond)..."
              className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
            <button type="submit" className="btn-violet px-4 py-2 text-xs">
              + Add Mask Box
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: MANUAL FLASHCARD BUILDER (/flashcards/new)
  // =========================================================================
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
                hint: builderHint.trim(),
                topic: "Cloze Recall",
              },
            ]
          : [
              {
                front: frontInput.trim(),
                back: backInput.trim(),
                hint: builderHint.trim(),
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
                <p className="text-sm font-medium text-[#1c1926]">
                  {clozePreview.maskedText || "Enter text above to preview"}
                </p>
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

          <input
            type="text"
            value={builderHint}
            onChange={(e) => setBuilderHint(e.target.value)}
            placeholder="Optional study hint / mnemonic (shown on H key)..."
            className="w-full px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          />

          <button type="submit" className="btn-violet w-full py-2.5 text-sm">
            Save Deck &amp; Launch FSRS Runner →
          </button>
        </form>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: UPGRADED FSRS / CRAM / STARRED / TYPE-ANSWER STUDY RUNNER
  // =========================================================================
  if (isRunnerView && activeDeck) {
    const finished = studyCards.length > 0 && cardIndex >= studyCards.length;
    const promptFace = currentCard ? (swapSides ? currentCard.back : currentCard.front) : "";
    const answerFace = currentCard ? (swapSides ? currentCard.front : currentCard.back) : "";
    const activeText = flipped ? answerFace : promptFace;

    const resetSession = (nextMode = studyMode) => {
      setStudyMode(nextMode);
      setCardIndex(0);
      setFlipped(false);
      setShowHint(false);
      setTypedAnswer("");
      setTypedEval(null);
      setSessionStats({ again: 0, hard: 0, good: 0, easy: 0 });
      if (nextMode === "cram") setShuffleSeed((s) => s + 1);
    };

    if (finished || !currentCard) {
      return (
        <div className="max-w-xl mx-auto py-8 card-paper p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-[#059669] mx-auto" />
          <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
            {studyMode === "starred" && studyCards.length === 0
              ? "No Starred Cards in This Deck"
              : "FSRS Review Session Complete"}
          </h1>
          <p className="text-sm text-[#686274]">
            {studyMode === "starred" && studyCards.length === 0
              ? "Star any tricky card during review (or press S) to build a focused starred queue."
              : `All ${studyCards.length} items rescheduled dynamically using FSRS stability curves.`}
          </p>
          {studyCards.length > 0 && (
            <div className="grid grid-cols-4 gap-2 pt-1 text-xs font-code-mono">
              <div className="p-2 rounded-xl bg-rose-50 text-rose-700">Again: {sessionStats.again}</div>
              <div className="p-2 rounded-xl bg-amber-50 text-amber-700">Hard: {sessionStats.hard}</div>
              <div className="p-2 rounded-xl bg-[#efe9fd] text-[#5b21b6]">Good: {sessionStats.good}</div>
              <div className="p-2 rounded-xl bg-[#ecfdf5] text-[#059669]">Easy: {sessionStats.easy}</div>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {studyCards.length > 0 ? (
              <button
                type="button"
                onClick={() => resetSession(studyMode)}
                className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Review Again
              </button>
            ) : (
              <button
                type="button"
                onClick={() => resetSession("due")}
                className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold"
              >
                Switch to FSRS Due
              </button>
            )}
            <Link to="/flashcards" className="btn-violet px-4 py-2 text-xs">
              Back to Decks Hub
            </Link>
          </div>
        </div>
      );
    }

    const progressPct = Math.round(((cardIndex + 1) / Math.max(1, studyCards.length)) * 100);

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <Link to="/flashcards" className="font-semibold text-[#686274] hover:text-[#1c1926]">
            ← Exit Study Runner
          </Link>
          <span className="font-code-mono text-[#7c3aed] font-semibold">
            Card {cardIndex + 1} of {studyCards.length} · {currentCard.topic}
          </span>
        </div>

        {/* Mode Selector & Runner Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap bg-[#f3efe6] p-1 rounded-xl gap-1">
            {[
              { id: "due", label: "FSRS Due" },
              { id: "cram", label: "Cram / Shuffle" },
              { id: "starred", label: "Starred" },
              { id: "type", label: "Type Answer" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => resetSession(m.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  studyMode === m.id ? "bg-white text-[#7c3aed] shadow-xs" : "text-[#3e3a47]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSwapSides((s) => !s);
                setFlipped(false);
              }}
              aria-label="Swap front and back"
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                swapSides
                  ? "bg-[#efe9fd] border-[#d9ccf8] text-[#5b21b6]"
                  : "bg-white border-[#e9e4d9] text-[#3e3a47]"
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {swapSides ? "Back → Front" : "Front → Back"}
            </button>

            <button
              type="button"
              onClick={() => speakText(activeText)}
              aria-label={isSpeaking ? "Stop read aloud" : "Read card aloud"}
              className="p-2 rounded-xl bg-white border border-[#e9e4d9] text-[#3e3a47] hover:border-[#7c3aed]"
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5 text-[#7c3aed]" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() =>
                updateFlashcardInDeck(activeDeck.id, currentCard.id, { starred: !currentCard.starred })
              }
              aria-label={currentCard.starred ? "Unstar card" : "Star card"}
              className={`p-2 rounded-xl border transition-colors ${
                currentCard.starred
                  ? "bg-amber-50 border-amber-200 text-[#d97706]"
                  : "bg-white border-[#e9e4d9] text-[#686274] hover:border-[#7c3aed]"
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${currentCard.starred ? "fill-current" : ""}`} />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-[#efe9fd] overflow-hidden">
          <div
            className="h-full bg-[#7c3aed] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Main Flashcard Surface */}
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
              {flipped ? (swapSides ? "PROMPT (FRONT)" : "ANSWER") : swapSides ? "RECALL FROM ANSWER" : "ACTIVE RECALL PROMPT"}
            </span>
            <p className="font-display-serif text-xl md:text-2xl text-[#1c1926] leading-snug">
              <FormattedCardText text={activeText} />
            </p>
            {currentCard.citation && flipped && (
              <span className="mt-3 text-[11px] font-code-mono px-2.5 py-0.5 rounded-full bg-[#f3efe6] text-[#686274]">
                Source: {currentCard.citation}
              </span>
            )}
            {!flipped && (
              <span className="mt-6 text-xs text-[#7c3aed] font-medium">
                Tap card or press Space to Reveal Answer
              </span>
            )}
          </div>
        </div>

        {/* Optional Hint Strip */}
        {currentCard.hint && (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              className="text-xs font-semibold text-[#5b21b6] inline-flex items-center gap-1.5 hover:underline"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              {showHint ? "Hide Hint (H)" : "Show Hint (H)"}
            </button>
            {showHint && (
              <div className="w-full p-3 rounded-xl bg-[#efe9fd]/60 border border-[#d9ccf8] text-xs text-[#1c1926] text-center">
                <FormattedCardText text={currentCard.hint} />
              </div>
            )}
          </div>
        )}

        {/* Type-the-Answer Recall Box */}
        {studyMode === "type" && !flipped && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!typedAnswer.trim()) return;
              const evalResult = evaluateTypedRecall(typedAnswer, answerFace);
              setTypedEval(evalResult);
              setFlipped(true);
            }}
            className="card-paper p-4 space-y-2.5"
          >
            <label htmlFor="type-recall-input" className="text-xs font-semibold text-[#1c1926] block">
              Type your recall answer before revealing:
            </label>
            <div className="flex gap-2">
              <input
                id="type-recall-input"
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                placeholder="Type your answer..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <button type="submit" className="btn-violet px-4 py-2 text-xs">
                Check Answer
              </button>
            </div>
          </form>
        )}

        {studyMode === "type" && flipped && typedEval && (
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-1 ${
              typedEval.matched
                ? "bg-[#ecfdf5] border-emerald-200 text-[#059669]"
                : "bg-amber-50 border-amber-200 text-amber-800"
            }`}
          >
            <p className="font-semibold">
              {typedEval.matched
                ? `Strong recall match (${typedEval.score}% keyword match)`
                : `Partial match (${typedEval.score}%) — compare with the answer above`}
            </p>
            <p className="text-[#3e3a47]">
              Your answer: <span className="font-medium">{typedAnswer}</span>
            </p>
          </div>
        )}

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
              { id: "again", keyNum: "1", label: "Again", sub: "< 10m", cls: "bg-rose-50 border-rose-200 text-rose-700" },
              { id: "hard", keyNum: "2", label: "Hard", sub: "1 day", cls: "bg-amber-50 border-amber-200 text-amber-700" },
              { id: "good", keyNum: "3", label: "Good", sub: "4 days", cls: "bg-[#efe9fd] border-[#d9ccf8] text-[#5b21b6]" },
              { id: "easy", keyNum: "4", label: "Easy", sub: "7+ days", cls: "bg-[#ecfdf5] border-emerald-200 text-[#059669]" },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleRateCard(btn.id)}
                className={`p-3 rounded-xl border text-center font-semibold transition-transform active:scale-95 ${btn.cls}`}
              >
                <span className="block text-sm">{btn.label}</span>
                <span className="block text-[11px] font-code-mono opacity-80">
                  {btn.sub} · [{btn.keyNum}]
                </span>
              </button>
            ))}
          </div>
        )}

        <p className="text-[11px] text-[#686274] text-center flex items-center justify-center gap-1.5">
          <Keyboard className="w-3.5 h-3.5" />
          Shortcuts: Space flip · 1-4 rate · H hint · S star
        </p>
      </div>
    );
  }

  // =========================================================================
  // VIEW 4: FLASHCARDS HUB — 7-SOURCE AI GENERATOR, DECK LIBRARY & CARD MANAGER
  // =========================================================================
  const handleSelectGenPdf = (picked) => {
    const check = validatePdfFile(picked);
    if (!check.valid) {
      setGenError(check.error);
      return;
    }
    setGenError("");
    setGenPdfFile(picked);
    if (!genTitle.trim()) {
      setGenTitle(stripPdfExtension(picked.name));
    }
  };

  const handleGenerateSubmit = async (e) => {
    e.preventDefault();
    setGenError("");
    setGenQueuedNotice("");

    let payload = {
      title: genTitle.trim(),
      sourceType: genSource,
      course: activeCourse,
      cardStyle: genCardStyle,
      count: Math.max(3, Math.min(40, Number(genCount) || 10)),
    };

    if (genSource === "Topic") {
      if (genTopic.trim().length < 2) {
        setGenError("Please enter a topic (at least 2 characters).");
        return;
      }
      payload = { ...payload, topic: genTopic.trim() };
    } else if (genSource === "PDF") {
      const check = validatePdfFile(genPdfFile);
      if (!check.valid) {
        setGenError(check.error);
        return;
      }
      payload = { ...payload, file: genPdfFile };
    } else if (genSource === "Photo OCR") {
      if (genPhotoFiles.length === 0) {
        setGenError("Please upload at least one photo (up to 5 photos).");
        return;
      }
      payload = { ...payload, files: genPhotoFiles };
    } else if (genSource === "YouTube") {
      if (!extractYouTubeId(genYoutubeUrl)) {
        setGenError("Please enter a valid YouTube video URL.");
        return;
      }
      payload = { ...payload, sourceUrl: genYoutubeUrl.trim() };
    } else if (genSource === "Audio Rec") {
      if (!genAudioFile) {
        setGenError("Please record audio or upload an audio file.");
        return;
      }
      payload = { ...payload, file: genAudioFile };
    } else if (genSource === "Paste") {
      if (genRawText.trim().length < 20) {
        setGenError("Please paste at least 20 characters of study material.");
        return;
      }
      payload = { ...payload, rawText: genRawText.trim() };
    } else if (genSource === "Note") {
      if (!genNoteId) {
        setGenError("Please select one of your StudeQ Notes.");
        return;
      }
      payload = { ...payload, noteId: genNoteId };
    }

    setGenSubmitting(true);
    try {
      const out = await generateAiFlashcardDeck(payload);
      if (out?.queued) {
        setGenQueuedNotice(
          `"${out.title}" is generating in the background. You can switch pages or close this tab — we'll notify you as soon as it's ready.`
        );
        setGenTitle("");
        setGenTopic("");
        setGenRawText("");
        setGenYoutubeUrl("");
        setGenPdfFile(null);
        setGenPhotoFiles([]);
        setGenAudioFile(null);
      } else if (out?.error) {
        setGenError(out.error);
      } else if (out?.id) {
        setGenTitle("");
        setGenTopic("");
        setGenRawText("");
        setGenYoutubeUrl("");
        setGenPdfFile(null);
        setGenPhotoFiles([]);
        setGenAudioFile(null);
      }
    } finally {
      setGenSubmitting(false);
    }
  };

  const handleImportCsvSubmit = async (e) => {
    e.preventDefault();
    setCsvError("");
    if (!csvText.trim()) {
      setCsvError("Please paste CSV rows (Front,Back,Topic,Hint) or upload a .csv file.");
      return;
    }
    const deck = await importFlashcardsCsv({
      title: csvTitle.trim() || "Imported CSV Deck",
      course: activeCourse,
      csvText,
    });
    if (deck) {
      setCsvModalOpen(false);
      setCsvTitle("");
      setCsvText("");
    }
  };



  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            FSRS Spaced <span className="italic text-[#7c3aed]">Flashcards Hub</span>
          </h1>
          <p className="text-sm text-[#686274]">
            {totalDueCards} total due {totalDueCards === 1 ? "card" : "cards"} prioritized for peak long-term retention.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setArcadeOpen((v) => !v)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              arcadeOpen
                ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                : "bg-[#efe9fd] text-[#5b21b6] border-[#d9ccf8] hover:border-[#7c3aed]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {arcadeOpen ? "Hide Study Arcade" : "Study Arcade"}
          </button>
          <button
            type="button"
            onClick={() => setImportExportOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-[#1c1926] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
          >
            <Upload className="w-3.5 h-3.5 text-[#7c3aed]" />
            Anki / Quizlet
          </button>
          <button
            type="button"
            onClick={() => setCsvModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-[#1c1926] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
          >
            <Upload className="w-3.5 h-3.5 text-[#7c3aed]" />
            Import CSV
          </button>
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

      {arcadeOpen && <StudyArcadeHub decks={store.decks || []} />}

      {/* Active Background Job Progress Banner */}
      {flashcardJob && (
        <div
          role="status"
          aria-live="polite"
          className="card-paper p-4 border-[#d9ccf8] bg-[#efe9fd]/40 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#1c1926] inline-flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#7c3aed]" />
              Background Generation: {flashcardJob.title} ({flashcardJob.sourceType})
            </span>
            <span className="font-code-mono font-semibold text-[#7c3aed]">
              {Math.max(8, Number(flashcardJob.progress || 10))}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
            <div
              className="h-full bg-[#7c3aed] rounded-full transition-all duration-300"
              style={{ width: `${Math.max(8, Number(flashcardJob.progress || 10))}%` }}
            />
          </div>
          <p className="text-[11px] text-[#686274]">
            {flashcardJob.stageMeta || "Processing in background — safe to switch pages or close tab."}
          </p>
        </div>
      )}

      {/* 7-Source AI Flashcard Generator */}
      <form onSubmit={handleGenerateSubmit} className="card-paper p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#7c3aed]" />
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Generate FSRS Deck with AI
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SOURCE_TABS.map(({ id: tabId, label, icon: Icon }) => (
              <button
                key={tabId}
                type="button"
                onClick={() => {
                  setGenSource(tabId);
                  setGenError("");
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  genSource === tabId
                    ? "bg-[#efe9fd] text-[#5b21b6] border-[#d9ccf8]"
                    : "bg-[#f3efe6] text-[#3e3a47] border-transparent hover:border-[#d9d2c2]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          value={genTitle}
          onChange={(e) => setGenTitle(e.target.value)}
          placeholder="Custom deck title (optional — auto-named from source)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
        />

        {genSource === "Topic" && (
          <input
            type="text"
            value={genTopic}
            onChange={(e) => {
              setGenTopic(e.target.value);
              setGenError("");
            }}
            placeholder="Enter topic or concept (e.g., JavaScript Closures, Krebs Cycle Enzymes, SN1 vs SN2)..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />
        )}

        {genSource === "PDF" && (
          <PdfDropzone
            inputId="flashcards-pdf-input"
            file={genPdfFile}
            error={genError}
            onFileSelect={handleSelectGenPdf}
            onFileRemove={() => {
              setGenPdfFile(null);
              setGenError("");
            }}
          />
        )}

        {genSource === "Photo OCR" && (
          <PhotoOcrCaptureInput
            files={genPhotoFiles}
            onFilesChange={(next) => {
              setGenPhotoFiles(next);
              setGenError("");
            }}
          />
        )}

        {genSource === "YouTube" && (
          <YouTubeCaptureInput
            value={genYoutubeUrl}
            onChange={(val) => {
              setGenYoutubeUrl(val);
              setGenError("");
            }}
          />
        )}

        {genSource === "Audio Rec" && (
          <AudioRecCaptureInput
            file={genAudioFile}
            onFileSelect={(picked) => {
              setGenAudioFile(picked);
              setGenError("");
            }}
          />
        )}

        {genSource === "Paste" && (
          <PasteCaptureInput
            value={genRawText}
            onChange={(val) => {
              setGenRawText(val);
              setGenError("");
            }}
          />
        )}

        {genSource === "Note" && (
          <div className="space-y-2">
            {(store.notes || []).length === 0 ? (
              <p className="text-xs text-[#686274] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
                No StudeQ Notes found yet. Synthesize a Note first or pick another source tab above.
              </p>
            ) : (
              <select
                aria-label="Select StudeQ Note"
                value={genNoteId}
                onChange={(e) => {
                  setGenNoteId(e.target.value);
                  setGenError("");
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
              >
                <option value="">Choose a saved StudeQ Note...</option>
                {(store.notes || []).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title} ({n.course})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Style & Card Count Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="space-y-1.5">
            <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#686274]">
              Card Style
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CARD_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setGenCardStyle(st.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    genCardStyle === st.id
                      ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                      : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9] hover:border-[#7c3aed]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#686274]">
              Card Count (3–40)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {COUNT_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setGenCount(n)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-code-mono font-semibold border ${
                    Number(genCount) === n
                      ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                      : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9]"
                  }`}
                >
                  {n}
                </button>
              ))}
              <input
                type="number"
                min={3}
                max={40}
                aria-label="Custom card count"
                value={genCount}
                onChange={(e) => setGenCount(e.target.value)}
                className="w-16 px-2.5 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono text-center"
              />
            </div>
          </div>
        </div>

        {genError && genSource !== "PDF" && (
          <div className="p-3 rounded-xl bg-[#fef2f2] border border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{genError}</span>
          </div>
        )}

        {genQueuedNotice && (
          <div className="p-3 rounded-xl bg-[#ecfdf5] border border-emerald-200 text-xs text-[#059669] font-medium flex items-center gap-2">
            <BellRing className="w-4 h-4 shrink-0" />
            <span>{genQueuedNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#686274] inline-flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-[#7c3aed]" />
            Runs in background with push &amp; in-app alerts when done
          </span>
          <button
            type="submit"
            disabled={genSubmitting}
            className="btn-violet px-5 py-2.5 text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {genSubmitting ? "Queueing Deck..." : "Generate Flashcard Deck"}
          </button>
        </div>
      </form>

      {/* Deck Library Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-2.5" />
          <input
            type="search"
            value={deckSearch}
            onChange={(e) => setDeckSearch(e.target.value)}
            placeholder="Search flashcard decks..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs text-[#1c1926]"
          />
        </div>
        <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1">
          {[
            { id: "all", label: "All Decks" },
            { id: "due", label: "Due Now" },
            { id: "starred", label: "Has Starred" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setDeckFilter(f.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                deckFilter === f.id ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Deck Cards Grid */}
      {filteredDecks.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-3">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">No flashcard decks yet</p>
          <p className="text-xs text-[#686274]">
            Generate a deck from any source above, import a CSV, or build custom Cloze cards.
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
          {filteredDecks.map((deck) => {
            const starredCount = (deck.cards || []).filter((c) => c.starred).length;
            return (
              <div key={deck.id} className="card-paper p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold">
                        {deck.course}
                      </span>
                      {deck.sourceType && (
                        <span className="px-2 py-0.5 rounded-full bg-[#f3efe6] text-[#3e3a47] font-code-mono text-[10px]">
                          {deck.sourceType}
                        </span>
                      )}
                    </div>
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
                  <p className="text-xs text-[#686274]">
                    {deck.cards.length} {deck.cards.length === 1 ? "card" : "cards"} in deck
                    {starredCount > 0 ? ` · ${starredCount} starred` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/flashcards/${deck.id}/study`)}
                    className="btn-violet flex-1 py-2 px-3 text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Study Due Queue →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setManagingDeckId(managingDeckId === deck.id ? null : deck.id);
                      setEditingCardId(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#f3efe6] text-[#1c1926] text-xs font-semibold hover:bg-[#efe9fd] hover:text-[#5b21b6]"
                  >
                    Manage Cards
                  </button>
                  <button
                    type="button"
                    aria-label={`Export ${deck.title} CSV`}
                    title="Export Anki CSV"
                    onClick={() => exportDeckToAnkiCsv(deck)}
                    className="p-2 rounded-xl bg-white border border-[#e9e4d9] text-[#3e3a47] hover:border-[#7c3aed]"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inline Card Manager Drawer */}
      {managingDeck && (
        <div className="card-paper p-5 md:p-6 space-y-5 border-[#d9ccf8]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-code-mono uppercase text-[#7c3aed]">
                DECK CARD MANAGER
              </span>
              <h3 className="font-display-serif text-xl font-semibold text-[#1c1926]">
                {managingDeck.title} ({managingDeck.cards.length} {managingDeck.cards.length === 1 ? "card" : "cards"})
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setManagerView("cards")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${managerView === "cards" ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"}`}
                >
                  Card Editor
                </button>
                <button
                  type="button"
                  onClick={() => setManagerView("browser")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${managerView === "browser" ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"}`}
                >
                  Cards Browser (Table)
                </button>
              </div>
              <button
                type="button"
                aria-label="Close card manager"
                onClick={() => setManagingDeckId(null)}
                className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {managerView === "browser" ? (
            <CardsBrowserTable
              deck={managingDeck}
              onBulkAction={(deckId, payload) => bulkUpdateFlashcards(deckId, payload)}
              onToggleStar={(deckId, cardId, starred) => updateFlashcardInDeck(deckId, cardId, { starred })}
            />
          ) : (
          <>
          {/* Add Card Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newCardFront.trim() || !newCardBack.trim()) return;
              await addFlashcardToDeck(managingDeck.id, {
                front: newCardFront.trim(),
                back: newCardBack.trim(),
                hint: newCardHint.trim(),
                topic: newCardTopic.trim() || managingDeck.course || "General",
              });
              setNewCardFront("");
              setNewCardBack("");
              setNewCardHint("");
              setNewCardTopic("");
            }}
            className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-3"
          >
            <p className="text-xs font-semibold text-[#1c1926]">Add New Card</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newCardFront}
                onChange={(e) => setNewCardFront(e.target.value)}
                placeholder="Front question or prompt..."
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs"
              />
              <input
                type="text"
                value={newCardBack}
                onChange={(e) => setNewCardBack(e.target.value)}
                placeholder="Back answer..."
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs"
              />
              <input
                type="text"
                value={newCardHint}
                onChange={(e) => setNewCardHint(e.target.value)}
                placeholder="Optional hint..."
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCardTopic}
                  onChange={(e) => setNewCardTopic(e.target.value)}
                  placeholder="Topic tag..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs"
                />
                <button type="submit" className="btn-violet px-4 py-2 text-xs">
                  + Add Card
                </button>
              </div>
            </div>
          </form>

          {/* Search & Star Filter inside Manager */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#686274] absolute left-3 top-2.5" />
              <input
                type="search"
                value={cardSearch}
                onChange={(e) => setCardSearch(e.target.value)}
                placeholder="Search cards in this deck..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setCardStarredOnly((s) => !s)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                cardStarredOnly
                  ? "bg-amber-50 border-amber-200 text-[#d97706]"
                  : "bg-white border-[#e9e4d9] text-[#3e3a47]"
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${cardStarredOnly ? "fill-current" : ""}`} />
              Starred Only
            </button>
          </div>

          {/* Cards List */}
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {managedCards.length === 0 ? (
              <p className="text-xs text-[#686274] text-center py-6">No matching cards found.</p>
            ) : (
              managedCards.map((card) => {
                const isEditing = editingCardId === card.id;
                return (
                  <div
                    key={card.id}
                    className="p-3.5 rounded-xl border border-[#e9e4d9] bg-white space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editDraft.front}
                          onChange={(e) => setEditDraft((d) => ({ ...d, front: e.target.value }))}
                          aria-label="Edit card front"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
                        />
                        <input
                          type="text"
                          value={editDraft.back}
                          onChange={(e) => setEditDraft((d) => ({ ...d, back: e.target.value }))}
                          aria-label="Edit card back"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
                        />
                        <input
                          type="text"
                          value={editDraft.hint}
                          onChange={(e) => setEditDraft((d) => ({ ...d, hint: e.target.value }))}
                          placeholder="Hint..."
                          aria-label="Edit card hint"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCardId(null)}
                            className="px-3 py-1 rounded-lg bg-[#f3efe6] text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await updateFlashcardInDeck(managingDeck.id, card.id, editDraft);
                              setEditingCardId(null);
                            }}
                            className="btn-violet px-3 py-1 text-xs"
                          >
                            Save Card
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs font-semibold text-[#1c1926]">
                            <FormattedCardText text={card.front} />
                          </p>
                          <p className="text-xs text-[#3e3a47]">
                            <FormattedCardText text={card.back} />
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#686274]">
                            <span className="px-2 py-0.5 rounded-full bg-[#f3efe6]">{card.topic}</span>
                            {card.hint && <span>Hint: {card.hint}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={card.starred ? `Unstar ${card.front}` : `Star ${card.front}`}
                            onClick={() =>
                              updateFlashcardInDeck(managingDeck.id, card.id, { starred: !card.starred })
                            }
                            className={`p-1.5 rounded-lg ${
                              card.starred ? "text-[#d97706] bg-amber-50" : "text-[#686274] hover:bg-[#f3efe6]"
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${card.starred ? "fill-current" : ""}`} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${card.front}`}
                            onClick={() => {
                              setEditingCardId(card.id);
                              setEditDraft({
                                front: card.front,
                                back: card.back,
                                hint: card.hint || "",
                                topic: card.topic || "",
                              });
                            }}
                            className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${card.front}`}
                            onClick={() => deleteFlashcardFromDeck(managingDeck.id, card.id)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
          </>
          )}
        </div>
      )}

      <ImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        onImportDeck={importFormattedFlashcards}
        activeDeck={managingDeck || activeDeck}
        activeCourse={activeCourse}
      />

      {/* CSV Import Modal */}
      {csvModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import Flashcards from CSV"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c1926]/45 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={handleImportCsvSubmit}
            className="w-full max-w-lg bg-white border border-[#e9e4d9] rounded-2xl shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display-serif text-xl font-semibold text-[#1c1926]">
                Import Anki / CSV Deck
              </h3>
              <button
                type="button"
                aria-label="Close CSV import modal"
                onClick={() => setCsvModalOpen(false)}
                className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={csvTitle}
              onChange={(e) => setCsvTitle(e.target.value)}
              placeholder="Deck Title (e.g., Pharmacology Week 4)"
              className="w-full px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setCsvError("");
              }}
              placeholder={"Front,Back,Topic,Hint\nWhat is ATP?,Primary cellular energy currency,Bio,Adenosine triphosphate"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
            />
            {csvError && <p className="text-xs text-rose-600 font-medium">{csvError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="btn-violet px-4 py-2 text-xs">
                Import Deck
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
