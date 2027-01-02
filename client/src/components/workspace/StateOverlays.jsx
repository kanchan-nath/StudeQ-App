import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Sparkles,
  FileText,
  Camera,
  Video,
  Mic,
  Clipboard,
  Tag,
  X,
  CheckCircle2,
  CircleDot,
  Circle,
  Lock,
  ArrowRight,
  AlertTriangle,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { filterUnifiedSearch, calculatePlanCheckout } from "../../lib/workspaceEngine.js";
import PdfDropzone from "./PdfDropzone.jsx";
import PhotoOcrCaptureInput from "./capture/PhotoOcrCaptureInput.jsx";
import YouTubeCaptureInput from "./capture/YouTubeCaptureInput.jsx";
import { extractYouTubeId } from "../../lib/youtubeUrlUtils.js";
import AudioRecCaptureInput from "./capture/AudioRecCaptureInput.jsx";
import PasteCaptureInput from "./capture/PasteCaptureInput.jsx";
import TopicCaptureInput from "./capture/TopicCaptureInput.jsx";
import { stripPdfExtension, validatePdfFile } from "../../lib/pdfFileUtils.js";

const FORMAT_CHIPS = [
  { id: "PDF", label: "PDF", icon: FileText },
  { id: "Photo OCR", label: "Photo OCR", icon: Camera },
  { id: "YouTube", label: "YouTube", icon: Video },
  { id: "Audio Rec", label: "Audio Rec", icon: Mic },
  { id: "Paste", label: "Paste", icon: Clipboard },
  { id: "Topic", label: "Topic", icon: Tag },
];

/**
 * 1C: Universal Capture & ⌘K Command Palette Modal (Desktop) / Bottom Sheet (Mobile).
 */
export function CaptureCommandModal() {
  const {
    captureOpen,
    setCaptureOpen,
    captureMode,
    setCaptureMode,
    store,
    activeCourse,
    synthesizeMaterial,
  } = useWorkspace();
  const navigate = useNavigate();

  const [localMode, setLocalMode] = useState("capture");
  const mode = setCaptureMode ? (captureMode || "capture") : localMode;
  const setMode = setCaptureMode || setLocalMode;
  const [sourceType, setSourceType] = useState("PDF");
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [photoFiles, setPhotoFiles] = useState([]);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [audioFile, setAudioFile] = useState(null);
  const [topicText, setTopicText] = useState("");
  const [topicDepth, setTopicDepth] = useState("standard");
  const [topicFocus, setTopicFocus] = useState("");
  const [captureError, setCaptureError] = useState("");
  const [query, setQuery] = useState("");

  const searchResults = useMemo(
    () => filterUnifiedSearch(query, store, activeCourse),
    [query, store, activeCourse]
  );

  if (!captureOpen) return null;

  const handleSelectPdf = (picked) => {
    const check = validatePdfFile(picked);
    if (!check.valid) {
      setCaptureError(check.error);
      return;
    }
    setCaptureError("");
    setPdfFile(picked);
    if (!title.trim()) {
      setTitle(stripPdfExtension(picked.name));
    }
  };

  const resetCaptureFields = () => {
    setTitle("");
    setRawText("");
    setPdfFile(null);
    setPhotoFiles([]);
    setYoutubeUrl("");
    setAudioFile(null);
    setTopicText("");
    setTopicFocus("");
    setCaptureError("");
  };

  const handleSynthesize = async (e) => {
    e.preventDefault();
    setCaptureError("");

    let payload = { sourceType, title, course: activeCourse };

    if (sourceType === "PDF") {
      const check = validatePdfFile(pdfFile);
      if (!check.valid) {
        setCaptureError(check.error);
        return;
      }
      payload = { ...payload, file: pdfFile };
    } else if (sourceType === "Photo OCR") {
      if (photoFiles.length === 0) {
        setCaptureError("Please upload at least one photo (up to 5 photos).");
        return;
      }
      payload = { ...payload, files: photoFiles };
    } else if (sourceType === "YouTube") {
      if (!extractYouTubeId(youtubeUrl)) {
        setCaptureError("Please enter a valid YouTube video URL.");
        return;
      }
      payload = { ...payload, sourceUrl: youtubeUrl.trim() };
    } else if (sourceType === "Audio Rec") {
      if (!audioFile) {
        setCaptureError("Please record audio or upload an audio file.");
        return;
      }
      payload = { ...payload, file: audioFile };
    } else if (sourceType === "Paste") {
      if (rawText.trim().length < 20) {
        setCaptureError("Please paste at least 20 characters of study material.");
        return;
      }
      payload = { ...payload, rawText };
    } else if (sourceType === "Topic") {
      if (topicText.trim().length < 3) {
        setCaptureError("Please enter a topic (at least 3 characters).");
        return;
      }
      payload = {
        ...payload,
        title: title.trim() || topicText.trim(),
        rawText: topicText.trim(),
        depth: topicDepth,
        focusNotes: topicFocus.trim(),
      };
    }

    setCaptureOpen(false);
    const out = await synthesizeMaterial(payload);
    if (out?.queued) {
      resetCaptureFields();
    } else if (out?.id) {
      resetCaptureFields();
      navigate(`/notes/${out.id}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Capture and Command Search"
      onClick={(e) => {
        if (e.target === e.currentTarget) setCaptureOpen(false);
      }}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#1c1926]/45 backdrop-blur-xs p-0 md:p-4"
    >
      <div className="w-full max-w-2xl bg-white border border-[#e9e4d9] rounded-t-2xl md:rounded-2xl shadow-2xl overflow-hidden animate-fade-slide">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#e9e4d9] bg-[#fbfaf6]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode("capture")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mode === "capture"
                  ? "bg-[#7c3aed] text-white"
                  : "bg-[#f3efe6] text-[#3e3a47] hover:bg-[#efe9fd]"
              }`}
            >
              + New Study Session
            </button>
            <button
              type="button"
              onClick={() => setMode("search")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mode === "search"
                  ? "bg-[#7c3aed] text-white"
                  : "bg-[#f3efe6] text-[#3e3a47] hover:bg-[#efe9fd]"
              }`}
            >
              ⌘K Jump & Search
            </button>
          </div>
          <button
            type="button"
            aria-label="Close capture modal"
            onClick={() => setCaptureOpen(false)}
            className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === "capture" ? (
          <form onSubmit={handleSynthesize} noValidate className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
            <div className="flex flex-wrap gap-2">
              {FORMAT_CHIPS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSourceType(id);
                    setCaptureError("");
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    sourceType === id
                      ? "bg-[#efe9fd] text-[#5b21b6] border-[#d9ccf8]"
                      : "bg-[#f3efe6] text-[#3e3a47] border-transparent hover:border-[#d9d2c2]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {sourceType !== "Topic" && (
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`Title for ${sourceType} module (optional)...`}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926] focus:outline-none focus:border-[#7c3aed]"
              />
            )}

            {sourceType === "PDF" && (
              <PdfDropzone
                inputId="capture-modal-pdf-input"
                file={pdfFile}
                error={captureError}
                onFileSelect={handleSelectPdf}
                onFileRemove={() => {
                  setPdfFile(null);
                  setCaptureError("");
                }}
              />
            )}

            {sourceType === "Photo OCR" && (
              <PhotoOcrCaptureInput
                files={photoFiles}
                onFilesChange={(next) => {
                  setPhotoFiles(next);
                  setCaptureError("");
                }}
              />
            )}

            {sourceType === "YouTube" && (
              <YouTubeCaptureInput
                value={youtubeUrl}
                onChange={(val) => {
                  setYoutubeUrl(val);
                  setCaptureError("");
                }}
              />
            )}

            {sourceType === "Audio Rec" && (
              <AudioRecCaptureInput
                file={audioFile}
                onFileSelect={(picked) => {
                  setAudioFile(picked);
                  setCaptureError("");
                }}
              />
            )}

            {sourceType === "Paste" && (
              <PasteCaptureInput
                value={rawText}
                onChange={(val) => {
                  setRawText(val);
                  setCaptureError("");
                }}
              />
            )}

            {sourceType === "Topic" && (
              <TopicCaptureInput
                topic={topicText}
                onTopicChange={(val) => {
                  setTopicText(val);
                  setCaptureError("");
                }}
                depth={topicDepth}
                onDepthChange={setTopicDepth}
                focusNotes={topicFocus}
                onFocusNotesChange={setTopicFocus}
              />
            )}

            {captureError && sourceType !== "PDF" && (
              <p
                role="alert"
                className="text-xs font-medium text-[#b91c1c] bg-[#fef2f2] border border-[#b91c1c]/20 rounded-xl px-3 py-2"
              >
                {captureError}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[#686274] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
                Outputs: Cornell Notes + Mind Map
              </span>
              <button type="submit" className="btn-violet px-4 py-2 text-sm inline-flex items-center gap-1.5">
                Synthesize Study Suite
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-3" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search notes, decks, RAG PDFs, quizzes, tasks..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[#e9e4d9]">
              {searchResults.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#686274]">No matching workspace modules found.</p>
              ) : (
                searchResults.slice(0, 8).map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    onClick={() => {
                      setCaptureOpen(false);
                      navigate(item.to);
                    }}
                    className="w-full text-left py-2.5 px-2 hover:bg-[#fbfaf6] rounded-lg flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#1c1926]">{item.title}</p>
                      <p className="text-xs text-[#686274]">{item.course}</p>
                    </div>
                    <span className="text-[11px] font-code-mono px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6]">
                      {item.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const STAGE_DEFS_BY_SOURCE = {
  PDF: [
    { key: "validating_pdf", label: "1. Validating PDF Signature & Structure" },
    { key: "extracting_text", label: "2. Extracting Text & Smart OCR" },
    { key: "synthesizing_notes", label: "3. Synthesizing Cornell Notes & Mind Map" },
    { key: "saving_note", label: "4. Saving Study Suite & Notifying" },
  ],
  "Photo OCR": [
    { key: "validating_images", label: "1. Validating Photo Signatures & Limits" },
    { key: "extracting_ocr", label: "2. Running Multi-Photo OCR Extraction" },
    { key: "synthesizing_notes", label: "3. Synthesizing Cornell Notes & Mind Map" },
    { key: "saving_note", label: "4. Saving Study Suite & Notifying" },
  ],
  YouTube: [
    { key: "validating_url", label: "1. Validating YouTube Lecture URL" },
    { key: "fetching_transcript", label: "2. Extracting Timestamped Captions" },
    { key: "synthesizing_notes", label: "3. Synthesizing Cornell Notes & Mind Map" },
    { key: "saving_note", label: "4. Saving Study Suite & Notifying" },
  ],
  "Audio Rec": [
    { key: "validating_audio", label: "1. Validating Audio Recording Signature" },
    { key: "transcribing_audio", label: "2. Transcribing Speech with Whisper" },
    { key: "synthesizing_notes", label: "3. Synthesizing Cornell Notes & Mind Map" },
    { key: "saving_note", label: "4. Saving Study Suite & Notifying" },
  ],
};

const resolveStageStatus = (stageDefs, currentStage, idx) => {
  if (currentStage === "completed") return "done";
  const activeIdx = stageDefs.findIndex((s) => s.key === currentStage);
  if (activeIdx === -1) return idx === 0 ? "active" : "queued";
  if (idx < activeIdx) return "done";
  if (idx === activeIdx) return "active";
  return "queued";
};

/**
 * 8A: Animated Motion-Graphic AI Synthesis Loader Overlay (CSS @keyframes + SVG orbital rings).
 * Wired to real BullMQ + Socket.IO progress stages across all capture sources.
 */
export function SynthesisMotionOverlay() {
  const { synthesisJob, setSynthesisJob, requestBrowserNotifications } = useWorkspace();
  if (!synthesisJob || synthesisJob.background) return null;

  const progress = Math.max(5, Math.min(100, Number(synthesisJob.progress || 10)));
  const stageDefs = STAGE_DEFS_BY_SOURCE[synthesisJob.sourceType] || STAGE_DEFS_BY_SOURCE.PDF;

  const stages = stageDefs.map((def, idx) => {
    const status = resolveStageStatus(stageDefs, synthesisJob.stage, idx);
    const meta =
      status === "done"
        ? "Completed"
        : status === "active"
        ? `${progress}%`
        : "Queued";
    return { ...def, status, meta };
  });

  const handleRunInBackground = () => {
    requestBrowserNotifications?.();
    setSynthesisJob((prev) => (prev ? { ...prev, background: true } : null));
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#fbfaf6]/92 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-xl card-paper p-7 md:p-9 text-center space-y-6">
        <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
          <svg className="w-24 h-24 animate-orbit-slow" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="#7c3aed"
              strokeWidth="3"
              strokeDasharray="10 8"
              strokeLinecap="round"
            />
          </svg>
          <svg className="w-16 h-16 absolute animate-orbit-reverse" viewBox="0 0 100 100" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r="34"
              fill="none"
              stroke="#d9ccf8"
              strokeWidth="4"
              strokeDasharray="18 12"
            />
          </svg>
          <div className="w-11 h-11 rounded-xl bg-[#efe9fd] text-[#7c3aed] flex items-center justify-center animate-pulse-ring">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Synthesizing Your <span className="italic text-[#7c3aed]">Study Suite...</span>
          </h2>
          <p className="text-xs font-code-mono uppercase tracking-wider text-[#686274]">
            {synthesisJob.sourceType} · {synthesisJob.title}
          </p>
          {synthesisJob.stageMeta && (
            <p className="text-xs text-[#3e3a47] pt-0.5">{synthesisJob.stageMeta}</p>
          )}
        </div>

        <div className="bg-[#efe9fd]/45 border border-[#d9ccf8] rounded-xl p-4 text-left space-y-3">
          {stages.map((st) => (
            <div key={st.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs md:text-sm">
                <span className="flex items-center gap-2 font-medium text-[#1c1926]">
                  {st.status === "done" && <CheckCircle2 className="w-4 h-4 text-[#059669]" />}
                  {st.status === "active" && <CircleDot className="w-4 h-4 text-[#7c3aed]" />}
                  {st.status === "queued" && <Circle className="w-4 h-4 text-[#686274]" />}
                  {st.label}
                </span>
                <span
                  className={`font-code-mono text-xs ${
                    st.status === "done"
                      ? "text-[#059669]"
                      : st.status === "active"
                      ? "text-[#7c3aed] font-semibold"
                      : "text-[#686274]"
                  }`}
                >
                  {st.meta}
                </span>
              </div>
              {st.status === "active" && (
                <div className="h-1.5 w-full rounded-full bg-[#d9ccf8] overflow-hidden">
                  <div
                    className="h-full bg-[#7c3aed] rounded-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="rounded-xl p-3 border border-[#e9e4d9] bg-[#fbfaf6] space-y-2">
              <div className="h-2.5 w-14 rounded animate-shimmer-card" />
              <div className="h-2 w-full rounded animate-shimmer-card" />
              <div className="h-2 w-3/4 rounded animate-shimmer-card" />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleRunInBackground}
          className="text-sm font-medium text-[#3e3a47] hover:text-[#7c3aed]"
        >
          Run in Background &amp; Notify Me →
        </button>
      </div>
    </div>
  );
}

/**
 * Background PDF Synthesis Pill & Completion/Failure Toast (Academic Violet Studio).
 */
export function SynthesisToastBanner() {
  const {
    synthesisJob,
    setSynthesisJob,
    flashcardJob,
    synthesisToast,
    dismissSynthesisToast,
  } = useWorkspace();
  const [hovered, setHovered] = useState(false);
  const navigate = useNavigate();

  // Auto-dismiss in-app toast after 7 seconds unless user is hovering over it
  useEffect(() => {
    if (!synthesisToast || hovered) return undefined;
    const timer = setTimeout(() => {
      dismissSynthesisToast();
    }, 7000);
    return () => clearTimeout(timer);
  }, [synthesisToast, hovered, dismissSynthesisToast]);

  if (!synthesisToast && !synthesisJob?.background && !flashcardJob) return null;

  const isFailed = synthesisToast?.type === "failed";
  const toastLink =
    synthesisToast?.link || (synthesisToast?.noteId ? `/notes/${synthesisToast.noteId}` : null);
  const toastCtaLabel = synthesisToast?.ctaLabel || "Open Study Suite";

  return (
    <div className="fixed bottom-20 md:bottom-5 right-4 z-40 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)]">
      {synthesisJob?.background && (
        <button
          type="button"
          onClick={() => setSynthesisJob((prev) => (prev ? { ...prev, background: false } : null))}
          className="card-paper p-3.5 text-left border-[#d9ccf8] hover:border-[#7c3aed] transition-colors space-y-2 animate-fade-slide"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#1c1926] inline-flex items-center gap-1.5 truncate">
              <Sparkles className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
              <span className="truncate">Synthesizing {synthesisJob.title}</span>
            </span>
            <span className="font-code-mono text-[#7c3aed] font-semibold shrink-0">
              {Math.max(5, Number(synthesisJob.progress || 10))}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#efe9fd] overflow-hidden">
            <div
              className="h-full bg-[#7c3aed] rounded-full transition-all duration-300"
              style={{ width: `${Math.max(5, Number(synthesisJob.progress || 10))}%` }}
            />
          </div>
          {synthesisJob.stageMeta && (
            <p className="text-[11px] text-[#686274] truncate">{synthesisJob.stageMeta}</p>
          )}
        </button>
      )}

      {flashcardJob && (
        <button
          type="button"
          onClick={() => navigate("/flashcards")}
          className="card-paper p-3.5 text-left border-[#d9ccf8] hover:border-[#7c3aed] transition-colors space-y-2 animate-fade-slide"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#1c1926] inline-flex items-center gap-1.5 truncate">
              <Sparkles className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
              <span className="truncate">Generating Flashcards: {flashcardJob.title}</span>
            </span>
            <span className="font-code-mono text-[#7c3aed] font-semibold shrink-0">
              {Math.max(8, Number(flashcardJob.progress || 10))}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#efe9fd] overflow-hidden">
            <div
              className="h-full bg-[#7c3aed] rounded-full transition-all duration-300"
              style={{ width: `${Math.max(8, Number(flashcardJob.progress || 10))}%` }}
            />
          </div>
          <p className="text-[11px] text-[#686274] truncate">
            {flashcardJob.stageMeta || "Running in background — safe to switch pages or close tab"}
          </p>
        </button>
      )}

      {synthesisToast && (
        <div
          role="status"
          aria-live="polite"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className={`card-paper p-4 space-y-2.5 animate-fade-slide border-l-4 shadow-xl ${
            isFailed
              ? "border-amber-300 border-l-[#d97706] bg-[#fffbeb]"
              : "border-[#d9ccf8] border-l-[#059669] bg-white"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 mt-0.5 ${
                  isFailed ? "bg-amber-100 text-[#d97706]" : "bg-[#ecfdf5] text-[#059669]"
                }`}
              >
                {isFailed ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1c1926] line-clamp-1">{synthesisToast.title}</p>
                <p className="text-xs text-[#3e3a47] mt-0.5 leading-relaxed">{synthesisToast.message}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss synthesis notification"
              onClick={dismissSynthesisToast}
              className="p-1 rounded-lg text-[#686274] hover:bg-[#f3efe6] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {toastLink && (
            <button
              type="button"
              onClick={() => {
                dismissSynthesisToast();
                navigate(toastLink);
              }}
              className="btn-violet w-full py-1.5 text-xs inline-flex items-center justify-center gap-1.5"
            >
              {toastCtaLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 8B: Quota Reached (402) Instant Razorpay Paywall Modal / Bottom Sheet.
 */
export function PaywallModal() {
  const { paywallState, setPaywallState, upgradePlan } = useWorkspace();
  const [interval, setIntervalMode] = useState("yearly");
  const [currency, setCurrency] = useState("INR");
  const [coupon, setCoupon] = useState("");

  if (!paywallState.open) return null;

  const checkout = calculatePlanCheckout({
    planId: "pro",
    interval,
    currency,
    couponCode: coupon,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade StudeQ Plan"
      onClick={(e) => {
        if (e.target === e.currentTarget) setPaywallState({ open: false, reason: "" });
      }}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#1c1926]/50 backdrop-blur-xs p-0 md:p-4"
    >
      <div className="w-full max-w-lg bg-white border border-[#e9e4d9] rounded-t-2xl md:rounded-2xl shadow-2xl p-6 space-y-5 animate-fade-slide">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#efe9fd] text-[#7c3aed] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
                Unlock Unlimited StudeQ Pro
              </h2>
              <p className="text-xs text-[#686274]">
                {paywallState.reason || "Go beyond Free Tier caps with unlimited RAG, Quizzes & Podcasts."}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close paywall"
            onClick={() => setPaywallState({ open: false, reason: "" })}
            className="p-1.5 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fbfaf6] p-2.5 rounded-xl border border-[#e9e4d9]">
          <div className="flex items-center gap-1.5">
            {["monthly", "yearly"].map((iv) => (
              <button
                key={iv}
                type="button"
                onClick={() => setIntervalMode(iv)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  interval === iv ? "bg-[#7c3aed] text-white" : "text-[#3e3a47]"
                }`}
              >
                {iv === "yearly" ? "Yearly (Save 20%)" : "Monthly"}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {["INR", "USD"].map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrency(cur)}
                className={`px-2.5 py-1 rounded-lg text-xs font-code-mono ${
                  currency === cur ? "bg-[#1c1926] text-white" : "bg-[#f3efe6] text-[#3e3a47]"
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#efe9fd]/60 border border-[#d9ccf8] flex items-center justify-between">
          <div>
            <p className="text-xs uppercase font-code-mono text-[#5b21b6]">{checkout.planName}</p>
            <p className="font-display-serif text-2xl font-bold text-[#1c1926]">
              {checkout.symbol}
              {checkout.totalDue}{" "}
              <span className="text-xs font-sans font-normal text-[#686274]">
                / {interval === "yearly" ? "year" : "month"}
              </span>
            </p>
          </div>
          {checkout.couponApplied && (
            <span className="text-xs font-code-mono px-2.5 py-1 rounded-full bg-[#ecfdf5] text-[#059669]">
              20% OFF Applied
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
            placeholder="Promo code (try SCHOLAR20)"
            className="flex-1 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          />
          <button
            type="button"
            onClick={() => upgradePlan("pro")}
            className="btn-violet px-4 py-2 text-sm"
          >
            Activate Pro via Razorpay
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 8C: Global Resilient Error / Offline Banner with instant retry & dismissal.
 */
export function GlobalErrorBanner() {
  const { errorState, clearSimulatedError } = useWorkspace();
  if (!errorState) return null;

  return (
    <div
      role="alert"
      className="mb-4 p-4 rounded-xl border border-amber-300 bg-[#fffbeb] flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3">
        {errorState.code === "OFFLINE" ? (
          <WifiOff className="w-5 h-5 text-[#d97706]" />
        ) : (
          <AlertTriangle className="w-5 h-5 text-[#d97706]" />
        )}
        <div>
          <p className="text-sm font-semibold text-[#1c1926]">
            {errorState.title || `Error ${errorState.code || ""}`}
          </p>
          <p className="text-xs text-[#3e3a47]">{errorState.message}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={clearSimulatedError}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] hover:bg-[#f3efe6]"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Retry &amp; Sync
      </button>
    </div>
  );
}
