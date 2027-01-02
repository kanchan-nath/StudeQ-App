import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  BookOpenCheck,
  Headphones,
  Send,
  Plus,
  Play,
  Pause,
  Mic,
  ArrowLeft,
  FileText,
  Camera,
  Video,
  Clipboard,
  BookOpen,
  Sparkles,
  ShieldCheck,
  Trash2,
  Pencil,
  Check,
  X,
  Pin,
  Copy,
  Download,
  Search,
  Layers,
  ListChecks,
  Clock,
  HelpCircle,
  FileSpreadsheet,
  BookmarkCheck,
  AlertTriangle,
  BellRing,
  CheckSquare,
  Square,
  RotateCcw,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { formatTimerSeconds } from "../../lib/workspaceEngine.js";
import PdfDropzone from "../../components/workspace/PdfDropzone.jsx";
import PhotoOcrCaptureInput from "../../components/workspace/capture/PhotoOcrCaptureInput.jsx";
import YouTubeCaptureInput from "../../components/workspace/capture/YouTubeCaptureInput.jsx";
import AudioRecCaptureInput from "../../components/workspace/capture/AudioRecCaptureInput.jsx";
import PasteCaptureInput from "../../components/workspace/capture/PasteCaptureInput.jsx";
import { validatePdfFile, stripPdfExtension } from "../../lib/pdfFileUtils.js";
import { extractYouTubeId } from "../../lib/youtubeUrlUtils.js";
import TutorControlsBar from "../../components/rag/TutorControlsBar.jsx";
import SlashAtAutocomplete from "../../components/rag/SlashAtAutocomplete.jsx";
import VoiceTutorControls from "../../components/rag/VoiceTutorControls.jsx";
import EssayGraderPanel from "../../components/studio/EssayGraderPanel.jsx";
import { applyTutorCommandPrefix } from "../../lib/tutorCommands.js";
import { speakText } from "../../lib/voiceTutor.js";

const RAG_SOURCE_TABS = [
  { id: "PDF", label: "PDF", icon: FileText },
  { id: "Photo OCR", label: "Photo OCR", icon: Camera },
  { id: "YouTube", label: "YouTube", icon: Video },
  { id: "Audio Rec", label: "Audio", icon: Mic },
  { id: "Paste", label: "Paste Text", icon: Clipboard },
  { id: "Note", label: "StudeQ Note", icon: BookOpen },
];

const STUDIO_ACTIONS = [
  { type: "study_guide", label: "Study Guide", desc: "Structured exam notes", icon: BookOpenCheck, target: "Notes" },
  { type: "briefing", label: "Briefing Doc", desc: "Executive synthesis", icon: FileSpreadsheet, target: "Notes" },
  { type: "faq", label: "Exam FAQ", desc: "High-yield Q&A pairs", icon: HelpCircle, target: "Notes" },
  { type: "timeline", label: "Concept Timeline", desc: "Ordered progression", icon: Clock, target: "Notes" },
  { type: "flashcards", label: "Flashcard Deck", desc: "Active recall cards", icon: Layers, target: "Flashcards" },
  { type: "quiz", label: "Timed Quiz", desc: "Practice MCQs", icon: ListChecks, target: "Quizzes" },
];

const exportChatToMarkdown = (doc) => {
  if (!doc) return;
  const lines = [
    `# ${doc.title}`,
    `Course: ${doc.course || "General"} | Grounding: Strict Grounded-Only`,
    "",
    ...(doc.messages || []).map((m) => {
      const role = m.role === "user" ? "### Question" : "### Grounded Answer";
      const cites = m.citations?.length
        ? `\n_Citations: ${m.citations.map((p) => `[p. ${p}]`).join(", ")}_`
        : "";
      return `${role}\n${m.text}${cites}\n`;
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(doc.title || "rag-notebook").replace(/[^a-z0-9-_]+/gi, "_")}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export default function RagNotebookPage({ forceMode = null }) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    ragJob,
    uploadRagDocument,
    addRagSource,
    toggleRagSource,
    removeRagSource,
    renameRagDocument,
    deleteRagDocument,
    sendRagPrompt,
    clearRagChat,
    pinRagMessageToNote,
    generateRagStudioArtifact,
    saveRagStudioArtifactToWorkspace,
    generatePodcastEpisode,
    interruptPodcastHost,
  } = useWorkspace();

  // --- ALL HOOKS DECLARED UNCONDITIONALLY AT TOP (prevents React Hooks-order crashes) ---
  const [activePage, setActivePage] = useState(1);
  const [mobileSplitTab, setMobileSplitTab] = useState("chat"); // sources | chat | studio
  const [rightPaneTab, setRightPaneTab] = useState("source"); // source | studio
  const [inspectedCitation, setInspectedCitation] = useState(null);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [chatNotice, setChatNotice] = useState("");
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [tutorPersona, setTutorPersona] = useState("mentor");
  const [guidedMode, setGuidedMode] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [essayGraderOpen, setEssayGraderOpen] = useState(false);

  // Hub 6-source creator state
  const [hubSourceType, setHubSourceType] = useState("Paste");
  const [hubTitle, setHubTitle] = useState("");
  const [hubRawText, setHubRawText] = useState("");
  const [hubYoutubeUrl, setHubYoutubeUrl] = useState("");
  const [hubPdfFile, setHubPdfFile] = useState(null);
  const [hubPhotoFiles, setHubPhotoFiles] = useState([]);
  const [hubAudioFile, setHubAudioFile] = useState(null);
  const [hubNoteId, setHubNoteId] = useState("");
  const [hubSubmitting, setHubSubmitting] = useState(false);
  const [hubError, setHubError] = useState("");
  const [hubQueuedNotice, setHubQueuedNotice] = useState("");
  const [hubSearch, setHubSearch] = useState("");

  // Split Studio: Add Source drawer state
  const [addSourceOpen, setAddSourceOpen] = useState(false);
  const [addSourceType, setAddSourceType] = useState("Paste");
  const [addSourceTitle, setAddSourceTitle] = useState("");
  const [addSourceText, setAddSourceText] = useState("");
  const [addSourceYoutube, setAddSourceYoutube] = useState("");
  const [addSourcePdf, setAddSourcePdf] = useState(null);
  const [addSourcePhotos, setAddSourcePhotos] = useState([]);
  const [addSourceAudio, setAddSourceAudio] = useState(null);
  const [addSourceNoteId, setAddSourceNoteId] = useState("");
  const [addSourceSubmitting, setAddSourceSubmitting] = useState(false);
  const [addSourceError, setAddSourceError] = useState("");

  // Split Studio: Inline rename & Studio generation state
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [generatingStudioType, setGeneratingStudioType] = useState(null);
  const [savingArtifactId, setSavingArtifactId] = useState(null);
  const [expandedArtifactId, setExpandedArtifactId] = useState(null);
  const [studioError, setStudioError] = useState("");

  // Podcast view state
  const [podcastTopic, setPodcastTopic] = useState("");
  const [podcastDocId, setPodcastDocId] = useState(() => searchParams.get("docId") || "");
  const [podcastSubmitting, setPodcastSubmitting] = useState(false);
  const [podcastError, setPodcastError] = useState("");
  const [showNewPodcastForm, setShowNewPodcastForm] = useState(false);
  const [podPlaying, setPodPlaying] = useState(false);
  const [podSpeed, setPodSpeed] = useState("1x");
  const [podTimeSec, setPodTimeSec] = useState(0);
  const [hostQuestion, setHostQuestion] = useState("");
  const [hostReply, setHostReply] = useState("");
  const [hostAsking, setHostAsking] = useState(false);
  const [hostError, setHostError] = useState("");
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState(null);

  // Refs for double-send lock, audio playback & stale-doc guard
  const askInFlightRef = useRef(false);
  const activeDocIdRef = useRef(null);
  const audioRef = useRef(null);
  const podTimeSecRef = useRef(0);

  const filteredDocs = useMemo(() => {
    const q = hubSearch.trim().toLowerCase();
    return (store.ragDocs || []).filter((d) => {
      if (activeCourse !== "All Courses" && d.course !== activeCourse) return false;
      if (q) {
        const hay = `${d.title} ${d.course} ${d.summary || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [store.ragDocs, activeCourse, hubSearch]);

  const currentDoc = useMemo(() => {
    if (!id) return filteredDocs[0] || store.ragDocs?.[0] || null;
    return (store.ragDocs || []).find((d) => d.id === id) || store.ragDocs?.[0] || null;
  }, [id, filteredDocs, store.ragDocs]);

  const currentPodcast = useMemo(() => {
    return (store.podcasts || []).find((p) => p.id === id) || store.podcasts?.[0] || null;
  }, [id, store.podcasts]);

  // Normalized sources list for the active notebook (works for legacy/trial fixtures too)
  const docSources = useMemo(() => {
    if (!currentDoc) return [];
    if (Array.isArray(currentDoc.sources) && currentDoc.sources.length > 0) {
      return currentDoc.sources;
    }
    return [
      {
        sourceId: "src-primary",
        title: currentDoc.title,
        sourceType: "PDF",
        pages: currentDoc.pages || 1,
        chunkCount: Math.max(1, Object.keys(currentDoc.pageExcerpts || {}).length),
        selected: true,
      },
    ];
  }, [currentDoc]);

  const activeSources = useMemo(
    () => docSources.filter((s) => s.selected !== false),
    [docSources]
  );

  const activeSourceIds = useMemo(
    () => activeSources.map((s) => s.sourceId),
    [activeSources]
  );

  useEffect(() => {
    activeDocIdRef.current = currentDoc?.id || null;
    const raf = requestAnimationFrame(() => {
      setInspectedCitation(null);
      setChatNotice("");
      setStudioError("");
      setEditingTitle(false);
    });
    return () => cancelAnimationFrame(raf);
  }, [currentDoc?.id]);

  const isPodcastView = forceMode === "podcast";
  const isDetailView = forceMode === "detail" || (Boolean(id) && !isPodcastView);
  const podPlaybackRate = Number.parseFloat(podSpeed) || 1;

  // Reset podcast playback when switching episodes
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setPodPlaying(false);
      setPodTimeSec(0);
      setHostReply("");
      setHostError("");
    });
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speechSynthesis restrictions
      }
    }
    return () => cancelAnimationFrame(raf);
  }, [currentPodcast?.id]);

  // Pre-fill podcast generator when arriving from a specific RAG notebook (?docId=...)
  useEffect(() => {
    const qpDocId = searchParams.get("docId");
    if (!qpDocId) return;
    const matchedDoc = (store.ragDocs || []).find((d) => d.id === qpDocId);
    const raf = requestAnimationFrame(() => {
      setPodcastDocId(qpDocId);
      if (matchedDoc?.title) setPodcastTopic(matchedDoc.title);
      setShowNewPodcastForm(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [searchParams, store.ragDocs]);

  // Keep ref in sync for speech fallback start offset without re-triggering playback effect
  useEffect(() => {
    podTimeSecRef.current = podTimeSec;
  }, [podTimeSec]);

  // Sync real audio playback rate
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = podPlaybackRate;
    }
  }, [podPlaybackRate]);

  // Real playback + Web Speech fallback + live timer progression
  useEffect(() => {
    if (!isPodcastView || !currentPodcast) return undefined;
    const duration = Math.max(10, Number(currentPodcast.durationSec || 180));
    const audioEl = audioRef.current;
    const hasAudioData = Boolean(currentPodcast.audioBase64);

    if (!podPlaying) {
      if (audioEl) audioEl.pause();
      if (typeof window !== "undefined" && window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      return undefined;
    }

    if (hasAudioData && audioEl) {
      audioEl.playbackRate = podPlaybackRate;
      audioEl.play().catch(() => {});
    } else if (typeof window !== "undefined" && window.speechSynthesis) {
      const transcript = currentPodcast.transcript || [];
      const nextLine = transcript.find((l) => Number(l.timeSec || 0) >= podTimeSecRef.current) || transcript[0];
      if (nextLine?.line) {
        try {
          speakText(`${nextLine.speaker}: ${nextLine.line}`);
        } catch {
          // ignore
        }
      }
    }

    const timer = window.setInterval(() => {
      setPodTimeSec((prev) => {
        const next = Math.min(duration, prev + Math.max(1, Math.round(podPlaybackRate)));
        if (next >= duration) {
          setPodPlaying(false);
        }
        return next;
      });
    }, 1000);

    return () => {
      window.clearInterval(timer);
      if (audioEl) audioEl.pause();
    };
  }, [isPodcastView, podPlaying, podPlaybackRate, currentPodcast]);

  const handleGeneratePodcastSubmit = async (e) => {
    e.preventDefault();
    setPodcastError("");
    const topicClean = podcastTopic.trim();
    if (!topicClean && !podcastDocId) {
      setPodcastError("Enter a topic or select a notebook to generate a podcast episode.");
      return;
    }
    setPodcastSubmitting(true);
    try {
      const ep = await generatePodcastEpisode({
        topic: topicClean || undefined,
        docId: podcastDocId || undefined,
        course: activeCourse,
      });
      if (ep?.error) {
        setPodcastError(ep.error);
        return;
      }
      setPodcastTopic("");
      setPodcastDocId("");
      setShowNewPodcastForm(false);
      if (ep?.id) navigate(`/podcasts/${ep.id}`);
    } catch (err) {
      setPodcastError(err?.message || "Could not generate podcast episode right now.");
    } finally {
      setPodcastSubmitting(false);
    }
  };

  const handleHostInterruptSubmit = async (e) => {
    e.preventDefault();
    if (!currentPodcast || hostAsking) return;
    setHostError("");
    const q = hostQuestion.trim();
    if (!q) {
      setHostError("Enter a question to ask the podcast hosts.");
      return;
    }
    setHostAsking(true);
    try {
      const reply = await interruptPodcastHost(currentPodcast.id, q);
      if (reply) {
        setHostReply(reply);
        setHostQuestion("");
      } else {
        setHostError("Hosts could not respond right now. Please try again.");
      }
    } catch (err) {
      setHostError(err?.message || "Could not interrupt hosts right now.");
    } finally {
      setHostAsking(false);
    }
  };

  const handlePodcastSeek = (targetSec) => {
    const sec = Math.max(0, Number(targetSec || 0));
    setPodTimeSec(sec);
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.currentTime = Math.min(sec, audioRef.current.duration);
    }
  };

  // =========================================================================
  // VIEW 1: PODCAST STUDIO (/podcasts & /podcasts/:id)
  // =========================================================================
  if (isPodcastView && !currentPodcast) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <span className="text-xs font-code-mono text-[#7c3aed]">DUAL-HOST AI PODCAST STUDIO</span>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Audio Study <span className="italic text-[#7c3aed]">Podcasts</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Generate a dual-host spoken walkthrough from any topic or indexed notebook.
          </p>
        </div>
        <form
          noValidate
          onSubmit={handleGeneratePodcastSubmit}
          className="card-paper p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={podcastTopic}
              onChange={(e) => {
                setPodcastTopic(e.target.value);
                setPodcastError("");
              }}
              placeholder="Enter topic to generate dual-host episode..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            />
            <button
              type="submit"
              disabled={podcastSubmitting}
              className="btn-violet px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Headphones className="w-4 h-4" />
              {podcastSubmitting ? "Generating..." : "Generate Episode"}
            </button>
          </div>
          {(store.ragDocs || []).length > 0 && (
            <select
              aria-label="Link podcast to RAG notebook"
              value={podcastDocId}
              onChange={(e) => setPodcastDocId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
            >
              <option value="">Optional: Ground episode in a RAG Notebook...</option>
              {(store.ragDocs || []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.course})
                </option>
              ))}
            </select>
          )}
          {podcastError && (
            <p role="alert" className="text-xs text-rose-600 font-medium">
              {podcastError}
            </p>
          )}
        </form>
      </div>
    );
  }

  if (isPodcastView && currentPodcast) {
    const allPodcasts = store.podcasts || [];
    const linkedDocId = currentPodcast.docId || store.ragDocs?.[0]?.id || null;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/rag" className="p-2 rounded-xl bg-white border border-[#e9e4d9] shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <span className="text-xs font-code-mono text-[#7c3aed]">DUAL-HOST AI PODCAST STUDIO</span>
              <h1 className="font-display-serif text-xl sm:text-2xl font-semibold text-[#1c1926] break-words">
                {currentPodcast.title}
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowNewPodcastForm((v) => !v);
                setPodcastError("");
              }}
              className="btn-violet px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {showNewPodcastForm ? "Close Generator" : "New Episode"}
            </button>
            <Link to="/rag" className="px-3.5 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold">
              View Grounded PDFs →
            </Link>
          </div>
        </div>

        {showNewPodcastForm && (
          <form
            noValidate
            onSubmit={handleGeneratePodcastSubmit}
            className="card-paper p-5 space-y-3 border-[#d9ccf8]"
          >
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={podcastTopic}
                onChange={(e) => {
                  setPodcastTopic(e.target.value);
                  setPodcastError("");
                }}
                placeholder="Enter topic to generate a new dual-host episode..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <button
                type="submit"
                disabled={podcastSubmitting}
                className="btn-violet px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Headphones className="w-4 h-4" />
                {podcastSubmitting ? "Generating..." : "Generate Episode"}
              </button>
            </div>
            {(store.ragDocs || []).length > 0 && (
              <select
                aria-label="Link podcast to RAG notebook"
                value={podcastDocId}
                onChange={(e) => setPodcastDocId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
              >
                <option value="">Optional: Ground episode in a RAG Notebook...</option>
                {(store.ragDocs || []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.course})
                  </option>
                ))}
              </select>
            )}
            {podcastError && (
              <p role="alert" className="text-xs text-rose-600 font-medium">
                {podcastError}
              </p>
            )}
          </form>
        )}

        {allPodcasts.length > 1 && (
          <div className="flex flex-wrap items-center gap-2" aria-label="Podcast Episodes">
            {allPodcasts.map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => navigate(`/podcasts/${ep.id}`)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  ep.id === currentPodcast.id
                    ? "bg-[#efe9fd] text-[#5b21b6] border-[#d9ccf8] font-semibold"
                    : "bg-white text-[#3e3a47] border-[#e9e4d9] hover:border-[#7c3aed]"
                }`}
              >
                {ep.title}
              </button>
            ))}
          </div>
        )}

        {currentPodcast.audioBase64 && (
          <audio
            ref={audioRef}
            src={`data:${currentPodcast.audioMime || "audio/wav"};base64,${currentPodcast.audioBase64}`}
            onTimeUpdate={(e) => setPodTimeSec(Math.floor(e.currentTarget.currentTime))}
            onEnded={() => setPodPlaying(false)}
            className="hidden"
          />
        )}

        <div className="card-paper p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#686274]">Hosts: {(currentPodcast.hosts || ["Maya", "Leo"]).join(" & ")}</p>
              <p className="font-code-mono text-sm font-semibold text-[#1c1926] mt-0.5">
                {formatTimerSeconds(podTimeSec)} / {formatTimerSeconds(currentPodcast.durationSec)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {["1x", "1.5x", "2x"].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPodSpeed(spd)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-code-mono ${
                    podSpeed === spd ? "bg-[#1c1926] text-white" : "bg-[#f3efe6] text-[#3e3a47]"
                  }`}
                >
                  {spd}
                </button>
              ))}
              <button
                type="button"
                aria-label={podPlaying ? "Pause Podcast" : "Play Podcast"}
                onClick={() => setPodPlaying((p) => !p)}
                className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                {podPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {podPlaying ? "Pause" : "Listen Now"}
              </button>
            </div>
          </div>

          <div
            aria-label="Audio Waveform"
            className="h-16 px-4 rounded-xl bg-[#efe9fd]/55 border border-[#d9ccf8] flex items-end justify-center gap-1.5 py-3"
          >
            {[0.4, 0.85, 0.55, 1, 0.7, 0.9, 0.45, 0.95, 0.6, 0.8, 0.5, 0.9].map((h, i) => (
              <span
                key={i}
                className={`w-2 rounded-full bg-[#7c3aed] transition-all ${
                  podPlaying ? "animate-wave-bar" : ""
                }`}
                style={{
                  height: `${Math.round(h * 100)}%`,
                  animationDelay: `${i * 0.08}s`,
                }}
              />
            ))}
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-code-mono uppercase tracking-wider text-[#686274]">
              Synchronized Citation Transcript
            </h2>
            {(currentPodcast.transcript || []).map((line, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePodcastSeek(line.timeSec)}
                      className="text-xs font-code-mono text-[#7c3aed] font-semibold hover:underline"
                    >
                      [{formatTimerSeconds(line.timeSec)}]
                    </button>
                    <span className="text-xs font-semibold text-[#1c1926]">{line.speaker}</span>
                  </div>
                  <p className="text-sm text-[#3e3a47]">{line.line}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage(line.citationPage || 1);
                    if (linkedDocId) {
                      navigate(`/rag/${linkedDocId}`);
                    } else {
                      navigate("/rag");
                    }
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-[#fff4cb] text-xs font-code-mono font-semibold text-[#1c1926]"
                >
                  [p. {line.citationPage || 1}]
                </button>
              </div>
            ))}
          </div>

          <form
            noValidate
            onSubmit={handleHostInterruptSubmit}
            className="pt-2 border-t border-[#e9e4d9] space-y-2"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={hostQuestion}
                onChange={(e) => {
                  setHostQuestion(e.target.value);
                  setHostError("");
                }}
                disabled={hostAsking}
                placeholder="Interrupt hosts with a live follow-up question..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={hostAsking}
                className="btn-violet px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Mic className="w-3.5 h-3.5" />
                {hostAsking ? "Asking..." : "Ask Host"}
              </button>
            </div>
            {hostError && (
              <p role="alert" className="text-xs text-rose-600 font-medium">
                {hostError}
              </p>
            )}
            {hostReply && (
              <p className="p-3 rounded-xl bg-[#ecfdf5] text-xs text-[#1c1926] font-medium">
                {hostReply}
              </p>
            )}
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: 3-PANE NOTEBOOKLM SPLIT STUDIO (/rag/:id)
  // =========================================================================
  if (isDetailView && currentDoc) {
    const pages = Object.entries(currentDoc.pageExcerpts || {});
    const selectedPageNum = pages.some(([p]) => Number(p) === activePage)
      ? activePage
      : Number(pages[0]?.[0] || 1);

    const allSelected = docSources.length > 0 && activeSources.length === docSources.length;
    const starterChips =
      currentDoc.starterQuestions?.length > 0
        ? currentDoc.starterQuestions
        : [
            `Summarize the key ideas in ${currentDoc.title}`,
            "What definitions or formulas are explicitly stated?",
            "List potential exam traps from these sources",
          ];

    const handleAsk = async (e, overrideQuery = null) => {
      if (e) e.preventDefault();
      const qText = (overrideQuery !== null ? overrideQuery : question).trim();
      if (!qText || askInFlightRef.current) return;
      if (activeSourceIds.length === 0) {
        setChatNotice("Select at least one source on the left before asking a question.");
        return;
      }
      setChatNotice("");
      if (overrideQuery === null) setQuestion("");
      askInFlightRef.current = true;
      setAsking(true);
      const targetDocId = currentDoc.id;
      try {
        const preparedQuery = applyTutorCommandPrefix({
          query: qText,
          persona: tutorPersona,
          guidedMode,
        });
        const res = await sendRagPrompt(targetDocId, preparedQuery, {
          selectedSourceIds: activeSourceIds,
        });
        if (activeDocIdRef.current !== targetDocId) return;
        if (res?.error) setChatNotice(res.error);
        else if (autoSpeak && res?.message?.text) speakText(res.message.text);
      } finally {
        askInFlightRef.current = false;
        setAsking(false);
      }
    };

    const handleSelectAllToggle = async () => {
      const nextSelected = !allSelected;
      await Promise.all(
        docSources.map((src) => toggleRagSource(currentDoc.id, src.sourceId, nextSelected))
      );
    };

    const handleAddSourceSubmit = async (e) => {
      e.preventDefault();
      setAddSourceError("");

      let payload = {
        title: addSourceTitle.trim(),
        sourceType: addSourceType,
      };

      if (addSourceType === "PDF") {
        const check = validatePdfFile(addSourcePdf);
        if (!check.valid) {
          setAddSourceError(check.error);
          return;
        }
        payload = { ...payload, file: addSourcePdf };
      } else if (addSourceType === "Photo OCR") {
        if (addSourcePhotos.length === 0) {
          setAddSourceError("Upload at least one photo.");
          return;
        }
        payload = { ...payload, files: addSourcePhotos };
      } else if (addSourceType === "YouTube") {
        if (!extractYouTubeId(addSourceYoutube)) {
          setAddSourceError("Enter a valid YouTube URL.");
          return;
        }
        payload = { ...payload, sourceUrl: addSourceYoutube.trim() };
      } else if (addSourceType === "Audio Rec") {
        if (!addSourceAudio) {
          setAddSourceError("Record or upload an audio file.");
          return;
        }
        payload = { ...payload, file: addSourceAudio };
      } else if (addSourceType === "Paste") {
        if (addSourceText.trim().length < 20) {
          setAddSourceError("Paste at least 20 characters of source material.");
          return;
        }
        payload = { ...payload, rawText: addSourceText.trim() };
      } else if (addSourceType === "Note") {
        if (!addSourceNoteId) {
          setAddSourceError("Choose a saved StudeQ Note.");
          return;
        }
        payload = { ...payload, noteId: addSourceNoteId };
      }

      setAddSourceSubmitting(true);
      try {
        const res = await addRagSource(currentDoc.id, payload);
        if (res?.error) {
          setAddSourceError(res.error);
        } else {
          setAddSourceOpen(false);
          setAddSourceTitle("");
          setAddSourceText("");
          setAddSourceYoutube("");
          setAddSourcePdf(null);
          setAddSourcePhotos([]);
          setAddSourceAudio(null);
          setAddSourceNoteId("");
        }
      } finally {
        setAddSourceSubmitting(false);
      }
    };

    const handleGenerateStudio = async (type) => {
      if (activeSourceIds.length === 0) {
        setStudioError("Select at least one source before generating a Studio output.");
        return;
      }
      setStudioError("");
      setGeneratingStudioType(type);
      setRightPaneTab("studio");
      try {
        const res = await generateRagStudioArtifact(currentDoc.id, {
          type,
          selectedSourceIds: activeSourceIds,
        });
        if (res?.error) setStudioError(res.error);
        else if (res?.artifact?.id) setExpandedArtifactId(res.artifact.id);
      } finally {
        setGeneratingStudioType(null);
      }
    };

    const handleSaveArtifact = async (artifactId) => {
      setSavingArtifactId(artifactId);
      try {
        await saveRagStudioArtifactToWorkspace(currentDoc.id, artifactId);
      } finally {
        setSavingArtifactId(null);
      }
    };

    const handleCitationClick = (pageNum, detail = null) => {
      if (pageNum) setActivePage(Number(pageNum));
      setInspectedCitation(detail || null);
      setRightPaneTab("source");
      setMobileSplitTab("studio");
    };

    const inspectedSourceDeleted =
      Boolean(inspectedCitation?.sourceId) &&
      !docSources.some((s) => s.sourceId === inspectedCitation.sourceId);

    return (
      <div className="space-y-4">
        {/* Top Studio Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/rag" className="p-2 rounded-xl bg-white border border-[#e9e4d9] shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-code-mono text-[#d97706]">
                  {currentDoc.pages} PAGES · {currentDoc.vectors} VECTORS
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#efe9fd] border border-[#d9ccf8] text-[10px] font-semibold text-[#5b21b6]">
                  <ShieldCheck className="w-3 h-3" />
                  Strict Grounded-Only
                </span>
                <span className="text-[11px] font-code-mono text-[#686274]">
                  {activeSources.length} / {docSources.length} sources active
                </span>
              </div>

              {editingTitle ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (titleDraft.trim()) {
                      await renameRagDocument(currentDoc.id, { title: titleDraft.trim() });
                    }
                    setEditingTitle(false);
                  }}
                  className="flex items-center gap-1.5 mt-1"
                >
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    aria-label="Edit notebook title"
                    className="px-2.5 py-1 rounded-lg border border-[#7c3aed] bg-white text-sm font-semibold text-[#1c1926]"
                  />
                  <button
                    type="submit"
                    aria-label="Save notebook title"
                    className="p-1.5 rounded-lg bg-[#7c3aed] text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel title edit"
                    onClick={() => setEditingTitle(false)}
                    className="p-1.5 rounded-lg bg-[#f3efe6] text-[#3e3a47]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="font-display-serif text-xl md:text-2xl font-semibold text-[#1c1926] truncate max-w-[240px] sm:max-w-lg">
                    {currentDoc.title}
                  </h1>
                  <button
                    type="button"
                    aria-label="Rename notebook"
                    onClick={() => {
                      setTitleDraft(currentDoc.title);
                      setEditingTitle(true);
                    }}
                    className="p-1 rounded-lg text-[#686274] hover:bg-[#f3efe6]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportChatToMarkdown(currentDoc)}
              className="px-3 py-2 rounded-xl bg-white border border-[#e9e4d9] text-[#1c1926] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
            >
              <Download className="w-3.5 h-3.5 text-[#7c3aed]" />
              Export .md
            </button>
            <button
              type="button"
              onClick={() => clearRagChat(currentDoc.id)}
              className="px-3 py-2 rounded-xl bg-white border border-[#e9e4d9] text-[#3e3a47] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-rose-300 hover:text-rose-600"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Chat
            </button>
            <button
              type="button"
              onClick={() => {
                const linked = (store.podcasts || []).find((p) => p.docId === currentDoc.id);
                if (linked?.id) navigate(`/podcasts/${linked.id}`);
                else navigate(`/podcasts?docId=${encodeURIComponent(currentDoc.id)}`);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Headphones className="w-4 h-4" />
              Audio Overview
            </button>
          </div>
        </div>

        {/* Active Background Indexing Banner */}
        {ragJob && (
          <div
            role="status"
            aria-live="polite"
            className="card-paper p-3.5 border-[#d9ccf8] bg-[#efe9fd]/40 space-y-1.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1c1926] inline-flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5 text-[#7c3aed]" />
                Indexing Source: {ragJob.title} ({ragJob.sourceType})
              </span>
              <span className="font-code-mono font-semibold text-[#7c3aed]">
                {Math.max(8, Number(ragJob.progress || 10))}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
              <div
                className="h-full bg-[#7c3aed] rounded-full transition-all duration-300"
                style={{ width: `${Math.max(8, Number(ragJob.progress || 10))}%` }}
              />
            </div>
          </div>
        )}

        {/* Mobile Segmented Tabs */}
        <div className="lg:hidden grid grid-cols-3 bg-[#f3efe6] p-1 rounded-xl gap-1">
          {[
            { id: "sources", label: `Sources (${activeSources.length})` },
            { id: "chat", label: "Cited Chat" },
            { id: "studio", label: rightPaneTab === "studio" ? "Studio" : `Source (p.${selectedPageNum})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileSplitTab(tab.id)}
              className={`py-1.5 rounded-lg text-xs font-semibold ${
                mobileSplitTab === tab.id ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 3-Pane NotebookLM Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE: Multi-Source Manager */}
          <aside
            aria-label="Notebook Sources"
            className={`lg:col-span-3 card-paper p-4 space-y-3 ${
              mobileSplitTab === "sources" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="flex items-center justify-between border-b border-[#e9e4d9] pb-2.5">
              <span className="text-xs font-code-mono font-semibold uppercase tracking-wider text-[#1c1926]">
                Sources ({docSources.length})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAllToggle}
                  className="text-[11px] font-semibold text-[#5b21b6] hover:underline"
                >
                  {allSelected ? "Deselect All" : "Select All"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddSourceOpen((o) => !o);
                    setAddSourceError("");
                  }}
                  className="px-2 py-1 rounded-lg bg-[#efe9fd] text-[#5b21b6] text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            </div>

            {addSourceOpen && (
              <form
                noValidate
                onSubmit={handleAddSourceSubmit}
                className="p-3 rounded-xl bg-[#fbfaf6] border border-[#d9ccf8] space-y-2.5"
              >
                <div className="flex flex-wrap gap-1">
                  {RAG_SOURCE_TABS.map(({ id: tabId, label }) => (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => {
                        setAddSourceType(tabId);
                        setAddSourceError("");
                      }}
                      className={`px-2 py-1 rounded-full text-[10px] font-semibold ${
                        addSourceType === tabId
                          ? "bg-[#7c3aed] text-white"
                          : "bg-white border border-[#e9e4d9] text-[#3e3a47]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={addSourceTitle}
                  onChange={(e) => setAddSourceTitle(e.target.value)}
                  placeholder="Source title (optional)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-white text-xs"
                />
                {addSourceType === "PDF" && (
                  <PdfDropzone
                    inputId="rag-add-source-pdf"
                    file={addSourcePdf}
                    error={addSourceError}
                    onFileSelect={(picked) => {
                      const check = validatePdfFile(picked);
                      if (!check.valid) return setAddSourceError(check.error);
                      setAddSourceError("");
                      setAddSourcePdf(picked);
                      if (!addSourceTitle.trim()) setAddSourceTitle(stripPdfExtension(picked.name));
                    }}
                    onFileRemove={() => setAddSourcePdf(null)}
                  />
                )}
                {addSourceType === "Photo OCR" && (
                  <PhotoOcrCaptureInput
                    files={addSourcePhotos}
                    onFilesChange={(next) => {
                      setAddSourcePhotos(next);
                      setAddSourceError("");
                    }}
                  />
                )}
                {addSourceType === "YouTube" && (
                  <YouTubeCaptureInput
                    value={addSourceYoutube}
                    onChange={(val) => {
                      setAddSourceYoutube(val);
                      setAddSourceError("");
                    }}
                  />
                )}
                {addSourceType === "Audio Rec" && (
                  <AudioRecCaptureInput
                    file={addSourceAudio}
                    onFileSelect={(picked) => {
                      setAddSourceAudio(picked);
                      setAddSourceError("");
                    }}
                  />
                )}
                {addSourceType === "Paste" && (
                  <textarea
                    rows={3}
                    value={addSourceText}
                    onChange={(e) => {
                      setAddSourceText(e.target.value);
                      setAddSourceError("");
                    }}
                    placeholder="Paste additional notes or excerpt..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-white text-xs"
                  />
                )}
                {addSourceType === "Note" && (
                  <select
                    aria-label="Select StudeQ Note to add"
                    value={addSourceNoteId}
                    onChange={(e) => {
                      setAddSourceNoteId(e.target.value);
                      setAddSourceError("");
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-white text-xs"
                  >
                    <option value="">Choose a StudeQ Note...</option>
                    {(store.notes || []).map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                  </select>
                )}
                {addSourceError && addSourceType !== "PDF" && (
                  <p role="alert" className="text-[11px] text-rose-600 font-medium">{addSourceError}</p>
                )}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAddSourceOpen(false)}
                    className="px-2.5 py-1 rounded-lg bg-[#f3efe6] text-[11px] font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addSourceSubmitting}
                    className="btn-violet px-3 py-1 text-[11px] disabled:opacity-60"
                  >
                    {addSourceSubmitting ? "Indexing..." : "Add Source"}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
              {docSources.map((src) => {
                const isChecked = src.selected !== false;
                return (
                  <div
                    key={src.sourceId}
                    className={`p-2.5 rounded-xl border transition-colors ${
                      isChecked
                        ? "bg-white border-[#d9ccf8]"
                        : "bg-[#fbfaf6] border-[#e9e4d9] opacity-70"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        aria-label={`Toggle source ${src.title}`}
                        onClick={() => toggleRagSource(currentDoc.id, src.sourceId, !isChecked)}
                        className="mt-0.5 text-[#7c3aed] shrink-0"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-[#686274]" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#1c1926] break-words leading-snug">
                          {src.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="px-1.5 py-0.5 rounded bg-[#f3efe6] text-[10px] font-code-mono text-[#3e3a47]">
                            {src.sourceType}
                          </span>
                          <span className="text-[10px] font-code-mono text-[#686274]">
                            {src.pages || 1}p
                          </span>
                        </div>
                      </div>
                      {docSources.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove source ${src.title}`}
                          onClick={() => removeRagSource(currentDoc.id, src.sourceId)}
                          className="p-1 rounded-lg text-[#686274] hover:text-rose-600 hover:bg-rose-50 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* CENTER PANE: Strictly Grounded Cited Chat */}
          <section
            aria-label="Grounded RAG Chat"
            className={`lg:col-span-5 card-paper p-4 md:p-5 flex flex-col justify-between min-h-[460px] space-y-4 ${
              mobileSplitTab === "chat" ? "flex" : "hidden lg:flex"
            }`}
          >
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {/* Starter Question Chips when thread is short */}
              {(currentDoc.messages || []).length <= 1 && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {starterChips.map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={asking || activeSourceIds.length === 0}
                      onClick={() => handleAsk(null, chip)}
                      className="text-left px-2.5 py-1.5 rounded-xl bg-[#efe9fd]/60 border border-[#d9ccf8] text-[11px] font-medium text-[#5b21b6] hover:bg-[#efe9fd] disabled:opacity-50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {(currentDoc.messages || []).map((msg) => {
                const isAssistant = msg.role !== "user";
                const hasDetails = Array.isArray(msg.citationDetails) && msg.citationDetails.length > 0;
                return (
                  <div
                    key={msg.id}
                    className={`p-3.5 rounded-xl text-sm space-y-2 ${
                      !isAssistant
                        ? "bg-[#7c3aed] text-white ml-8"
                        : "bg-[#fbfaf6] border border-[#e9e4d9] text-[#1c1926] mr-2"
                    }`}
                  >
                    {isAssistant && (msg.grounded === false || msg.extractiveFallback) && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.grounded === false && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                            <AlertTriangle className="w-3 h-3" />
                            Outside Selected Sources
                          </span>
                        )}
                        {msg.extractiveFallback && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                            Extractive Fallback
                          </span>
                        )}
                      </div>
                    )}

                    <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

                    {/* Clickable Citation Pills */}
                    {isAssistant && (hasDetails || msg.citations?.length > 0) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {hasDetails
                          ? msg.citationDetails.map((detail, idx) => (
                              <button
                                key={`${detail.citationNum || idx}-${detail.pageNumber}`}
                                type="button"
                                onClick={() => handleCitationClick(detail.pageNumber || 1, detail)}
                                className="px-2 py-0.5 rounded-full bg-[#fff4cb] border border-[#f5d061] text-[11px] font-code-mono font-semibold text-[#1c1926] hover:border-[#d97706]"
                              >
                                [p. {detail.pageNumber || 1}]
                              </button>
                            ))
                          : msg.citations.map((pg) => (
                              <button
                                key={pg}
                                type="button"
                                onClick={() => handleCitationClick(pg, null)}
                                className="px-2 py-0.5 rounded-full bg-[#fff4cb] border border-[#f5d061] text-[11px] font-code-mono font-semibold text-[#1c1926] hover:border-[#d97706]"
                              >
                                [p. {pg}]
                              </button>
                            ))}
                      </div>
                    )}

                    {/* Assistant Actions: Pin to Notes + Copy */}
                    {isAssistant && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#e9e4d9]/70">
                        {msg.pinnedNoteId ? (
                          <Link
                            to={`/notes/${msg.pinnedNoteId}`}
                            className="text-[11px] font-semibold text-[#059669] inline-flex items-center gap-1 hover:underline"
                          >
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            Pinned to Notes
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => pinRagMessageToNote(currentDoc.id, msg.id)}
                            className="text-[11px] font-semibold text-[#5b21b6] inline-flex items-center gap-1 hover:underline"
                          >
                            <Pin className="w-3 h-3" />
                            Pin to Notes
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              navigator.clipboard?.writeText(msg.text);
                              setCopiedMsgId(msg.id);
                              setTimeout(() => setCopiedMsgId(null), 1500);
                            } catch {
                              // ignore clipboard restrictions
                            }
                          }}
                          className="text-[11px] font-medium text-[#686274] inline-flex items-center gap-1 hover:text-[#1c1926]"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedMsgId === msg.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                    )}

                    {/* Follow-up Suggested Questions */}
                    {isAssistant && msg.suggestedQuestions?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.suggestedQuestions.map((sq, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={asking || activeSourceIds.length === 0}
                            onClick={() => handleAsk(null, sq)}
                            className="text-left px-2 py-1 rounded-lg bg-white border border-[#e9e4d9] text-[11px] text-[#3e3a47] hover:border-[#7c3aed] hover:text-[#5b21b6]"
                          >
                            ↳ {sq}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 pt-3 border-t border-[#e9e4d9]">
              {activeSourceIds.length === 0 && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Select at least one source on the left to ask strictly grounded questions.</span>
                </div>
              )}
              {chatNotice && (
                <p role="alert" className="text-xs text-rose-600 font-medium">{chatNotice}</p>
              )}
              <TutorControlsBar
                persona={tutorPersona}
                onPersonaChange={setTutorPersona}
                guidedMode={guidedMode}
                onToggleGuidedMode={() => setGuidedMode((v) => !v)}
                onInsertSlashCommand={(cmd) =>
                  setQuestion((prev) => (prev.trim() ? `${cmd} ${prev.trim()}` : `${cmd} `))
                }
              />
              <VoiceTutorControls
                onTranscript={(text) =>
                  setQuestion((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                }
                autoSpeak={autoSpeak}
                onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
                disabled={asking || activeSourceIds.length === 0}
              />
              <SlashAtAutocomplete
                value={question}
                docs={store.ragDocs || []}
                onSelect={setQuestion}
              />
              <form onSubmit={handleAsk} className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  disabled={asking || activeSourceIds.length === 0}
                  placeholder={
                    activeSourceIds.length === 0
                      ? "Check at least one source to ask..."
                      : "Ask a question grounded strictly in selected sources..."
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={asking || activeSourceIds.length === 0}
                  aria-label="Send RAG query"
                  className="btn-violet px-4 py-2.5 text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </section>

          {/* RIGHT PANE: Dual-Mode Source Inspector <-> Notebook Studio */}
          <section
            aria-label="Indexed PDF Source Passage"
            className={`lg:col-span-4 card-paper p-4 md:p-5 space-y-4 ${
              mobileSplitTab === "studio" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="grid grid-cols-2 bg-[#f3efe6] p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setRightPaneTab("source")}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  rightPaneTab === "source" ? "bg-white text-[#7c3aed] shadow-xs" : "text-[#3e3a47]"
                }`}
              >
                Source Inspector
              </button>
              <button
                type="button"
                onClick={() => setRightPaneTab("studio")}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  rightPaneTab === "studio" ? "bg-white text-[#7c3aed] shadow-xs" : "text-[#3e3a47]"
                }`}
              >
                Notebook Studio ({(currentDoc.studioArtifacts || []).length})
              </button>
            </div>

            {rightPaneTab === "source" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e9e4d9] pb-2.5">
                  <span className="text-xs font-code-mono font-semibold text-[#1c1926] inline-flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#d97706]" />
                    Viewing Cited Page [p. {selectedPageNum}]
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {pages.map(([pNum]) => (
                      <button
                        key={pNum}
                        type="button"
                        onClick={() => {
                          setActivePage(Number(pNum));
                          setInspectedCitation(null);
                        }}
                        className={`px-2 py-0.5 rounded-md text-xs font-code-mono ${
                          Number(pNum) === selectedPageNum
                            ? "bg-[#7c3aed] text-white"
                            : "bg-[#f3efe6] text-[#3e3a47]"
                        }`}
                      >
                        p.{pNum}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Snapshot Card when clicking a specific citation pill (handles deleted sources gracefully!) */}
                {inspectedCitation && (
                  <div className="p-3.5 rounded-xl bg-[#efe9fd]/50 border border-[#d9ccf8] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-code-mono font-semibold text-[#5b21b6]">
                        Cited Passage · {inspectedCitation.sourceTitle || currentDoc.title} [p. {inspectedCitation.pageNumber || selectedPageNum}]
                      </span>
                      {inspectedSourceDeleted && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                          Source removed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#1c1926] leading-relaxed">
                      {inspectedCitation.snippet || "Saved citation passage."}
                    </p>
                  </div>
                )}

                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {pages.map(([pNum, text]) => {
                    const isSelected = Number(pNum) === selectedPageNum;
                    return (
                      <div
                        key={pNum}
                        className={`p-3.5 rounded-xl border transition-colors ${
                          isSelected
                            ? "bg-[#fff4cb]/65 border-[#f59e0b]"
                            : "bg-[#fbfaf6] border-[#e9e4d9]"
                        }`}
                      >
                        <p className="text-[11px] font-code-mono uppercase text-[#686274] mb-1">
                          Source Chunk · Page {pNum}
                        </p>
                        <p className="text-sm text-[#1c1926] leading-relaxed">{text}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#1c1926]">
                    Generate Grounded Study Artifacts
                  </p>
                  <p className="text-[11px] text-[#686274]">
                    Outputs stay inside this Notebook first. Click <strong>Save to Workspace</strong> to promote any artifact.
                  </p>
                </div>

                {studioError && (
                  <p role="alert" className="text-xs text-rose-600 font-medium">{studioError}</p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {STUDIO_ACTIONS.map(({ type, label, desc, icon: Icon }) => {
                    const busy = generatingStudioType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        disabled={Boolean(generatingStudioType) || activeSourceIds.length === 0}
                        onClick={() => handleGenerateStudio(type)}
                        className="p-3 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] hover:border-[#7c3aed] hover:bg-[#efe9fd]/40 text-left space-y-1 transition-colors disabled:opacity-50"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1c1926]">
                          <Icon className="w-3.5 h-3.5 text-[#7c3aed]" />
                          {busy ? "Generating..." : label}
                        </div>
                        <p className="text-[10px] text-[#686274]">{desc}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Generated Artifacts Stored in Notebook */}
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {(currentDoc.studioArtifacts || []).length === 0 ? (
                    <p className="text-xs text-[#686274] text-center py-4 bg-[#fbfaf6] rounded-xl border border-[#e9e4d9]">
                      No Studio artifacts generated yet. Pick a generator above.
                    </p>
                  ) : (
                    (currentDoc.studioArtifacts || []).map((art) => {
                      const isExpanded = expandedArtifactId === art.id;
                      const savedRoute =
                        art.savedEntityType === "deck"
                          ? `/flashcards/${art.savedEntityId}/study`
                          : art.savedEntityType === "quiz"
                          ? `/quizzes/${art.savedEntityId}/run`
                          : `/notes/${art.savedEntityId}`;
                      return (
                        <div
                          key={art.id}
                          className="p-3 rounded-xl border border-[#e9e4d9] bg-white space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-code-mono uppercase px-1.5 py-0.5 rounded bg-[#efe9fd] text-[#5b21b6]">
                                {art.type.replace("_", " ")}
                              </span>
                              <h3 className="text-xs font-semibold text-[#1c1926] mt-1">
                                {art.title}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedArtifactId(isExpanded ? null : art.id)}
                              className="text-[11px] font-semibold text-[#7c3aed] shrink-0"
                            >
                              {isExpanded ? "Hide" : "Preview"}
                            </button>
                          </div>

                          {isExpanded && (
                            <p className="text-xs text-[#3e3a47] whitespace-pre-line bg-[#fbfaf6] p-2.5 rounded-lg border border-[#e9e4d9] max-h-44 overflow-y-auto">
                              {art.content}
                            </p>
                          )}

                          <div className="flex items-center justify-end pt-1">
                            {art.savedEntityId ? (
                              <Link
                                to={savedRoute}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ecfdf5] text-[#059669] text-[11px] font-semibold"
                              >
                                <BookmarkCheck className="w-3.5 h-3.5" />
                                Saved to Workspace →
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled={savingArtifactId === art.id}
                                onClick={() => handleSaveArtifact(art.id)}
                                className="btn-violet px-3 py-1 text-[11px] inline-flex items-center gap-1 disabled:opacity-60"
                              >
                                <Sparkles className="w-3 h-3" />
                                {savingArtifactId === art.id ? "Saving..." : "Save to Workspace"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: RAG NOTEBOOKS HUB (/rag) — 6-SOURCE CREATOR & LIBRARY
  // =========================================================================
  const handleSelectHubPdf = (picked) => {
    const check = validatePdfFile(picked);
    if (!check.valid) {
      setHubError(check.error);
      return;
    }
    setHubError("");
    setHubPdfFile(picked);
    if (!hubTitle.trim()) {
      setHubTitle(stripPdfExtension(picked.name));
    }
  };

  const handleHubCreateSubmit = async (e) => {
    e.preventDefault();
    setHubError("");
    setHubQueuedNotice("");

    let payload = {
      title: hubTitle.trim(),
      sourceType: hubSourceType,
      course: activeCourse,
    };

    if (hubSourceType === "PDF") {
      const check = validatePdfFile(hubPdfFile);
      if (!check.valid) {
        setHubError(check.error);
        return;
      }
      payload = { ...payload, file: hubPdfFile };
    } else if (hubSourceType === "Photo OCR") {
      if (hubPhotoFiles.length === 0) {
        setHubError("Please upload at least one photo (up to 5 photos).");
        return;
      }
      payload = { ...payload, files: hubPhotoFiles };
    } else if (hubSourceType === "YouTube") {
      if (!extractYouTubeId(hubYoutubeUrl)) {
        setHubError("Please enter a valid YouTube lecture URL.");
        return;
      }
      payload = { ...payload, sourceUrl: hubYoutubeUrl.trim() };
    } else if (hubSourceType === "Audio Rec") {
      if (!hubAudioFile) {
        setHubError("Please record audio or upload an audio file.");
        return;
      }
      payload = { ...payload, file: hubAudioFile };
    } else if (hubSourceType === "Paste") {
      if (hubRawText.trim().length < 20) {
        setHubError("Please paste at least 20 characters of study material.");
        return;
      }
      payload = {
        ...payload,
        title: hubTitle.trim() || "Study Material",
        rawText: hubRawText.trim(),
      };
    } else if (hubSourceType === "Note") {
      if (!hubNoteId) {
        setHubError("Please select one of your StudeQ Notes.");
        return;
      }
      payload = { ...payload, noteId: hubNoteId };
    }

    setHubSubmitting(true);
    try {
      const out = await uploadRagDocument(payload);
      if (out?.queued) {
        setHubQueuedNotice(
          `"${out.title}" is indexing in the background. You can switch pages or close this tab — we'll alert you when it's ready.`
        );
        setHubTitle("");
        setHubRawText("");
        setHubYoutubeUrl("");
        setHubPdfFile(null);
        setHubPhotoFiles([]);
        setHubAudioFile(null);
      } else if (out?.error) {
        setHubError(out.error);
      } else if (out?.id) {
        setHubTitle("");
        setHubRawText("");
        setHubYoutubeUrl("");
        setHubPdfFile(null);
        setHubPhotoFiles([]);
        setHubAudioFile(null);
        navigate(`/rag/${out.id}`);
      }
    } finally {
      setHubSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Source-Cited <span className="italic text-[#7c3aed]">RAG Notebooks</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Combine PDFs, YouTube lectures, audio, photos, and notes for strictly grounded Q&amp;A and Studio synthesis.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEssayGraderOpen((v) => !v)}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
              essayGraderOpen
                ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                : "bg-white text-[#5b21b6] border-[#d9ccf8] hover:bg-[#efe9fd]"
            }`}
          >
            {essayGraderOpen ? "Hide Essay Grader" : "AI Essay Grader"}
          </button>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#efe9fd] border border-[#d9ccf8] text-xs font-semibold text-[#5b21b6]">
            <ShieldCheck className="w-4 h-4" />
            Strict Grounded-Only Mode
          </span>
        </div>
      </div>

      {essayGraderOpen && <EssayGraderPanel />}

      {/* Active Background Indexing Banner */}
      {ragJob && (
        <div
          role="status"
          aria-live="polite"
          className="card-paper p-4 border-[#d9ccf8] bg-[#efe9fd]/40 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#1c1926] inline-flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#7c3aed]" />
              Background Indexing: {ragJob.title} ({ragJob.sourceType})
            </span>
            <span className="font-code-mono font-semibold text-[#7c3aed]">
              {Math.max(8, Number(ragJob.progress || 10))}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
            <div
              className="h-full bg-[#7c3aed] rounded-full transition-all duration-300"
              style={{ width: `${Math.max(8, Number(ragJob.progress || 10))}%` }}
            />
          </div>
          <p className="text-[11px] text-[#686274]">
            {ragJob.stageMeta || "Indexing in background — safe to switch pages or close this tab."}
          </p>
        </div>
      )}

      {/* 6-Source AI Notebook Creator */}
      <form noValidate onSubmit={handleHubCreateSubmit} className="card-paper p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#7c3aed]" />
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Create Grounded Notebook
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {RAG_SOURCE_TABS.map(({ id: tabId, label, icon: Icon }) => (
              <button
                key={tabId}
                type="button"
                onClick={() => {
                  setHubSourceType(tabId);
                  setHubError("");
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  hubSourceType === tabId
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
          value={hubTitle}
          onChange={(e) => setHubTitle(e.target.value)}
          placeholder="Document title (e.g., Chapter 4 Notes.pdf)"
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
        />

        {hubSourceType === "PDF" && (
          <PdfDropzone
            inputId="rag-hub-pdf-input"
            file={hubPdfFile}
            error={hubError}
            onFileSelect={handleSelectHubPdf}
            onFileRemove={() => {
              setHubPdfFile(null);
              setHubError("");
            }}
          />
        )}

        {hubSourceType === "Photo OCR" && (
          <PhotoOcrCaptureInput
            files={hubPhotoFiles}
            onFilesChange={(next) => {
              setHubPhotoFiles(next);
              setHubError("");
            }}
          />
        )}

        {hubSourceType === "YouTube" && (
          <YouTubeCaptureInput
            value={hubYoutubeUrl}
            onChange={(val) => {
              setHubYoutubeUrl(val);
              setHubError("");
            }}
          />
        )}

        {hubSourceType === "Audio Rec" && (
          <AudioRecCaptureInput
            file={hubAudioFile}
            onFileSelect={(picked) => {
              setHubAudioFile(picked);
              setHubError("");
            }}
          />
        )}

        {hubSourceType === "Paste" && (
          <PasteCaptureInput
            value={hubRawText}
            onChange={(val) => {
              setHubRawText(val);
              setHubError("");
            }}
          />
        )}

        {hubSourceType === "Note" && (
          <div>
            {(store.notes || []).length === 0 ? (
              <p className="text-xs text-[#686274] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
                No StudeQ Notes found yet. Synthesize a Note first or pick another source tab above.
              </p>
            ) : (
              <select
                aria-label="Select StudeQ Note for RAG"
                value={hubNoteId}
                onChange={(e) => {
                  setHubNoteId(e.target.value);
                  setHubError("");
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

        {hubError && hubSourceType !== "PDF" && (
          <div role="alert" className="p-3 rounded-xl bg-[#fef2f2] border border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{hubError}</span>
          </div>
        )}

        {hubQueuedNotice && (
          <div className="p-3 rounded-xl bg-[#ecfdf5] border border-emerald-200 text-xs text-[#059669] font-medium flex items-center gap-2">
            <BellRing className="w-4 h-4 shrink-0" />
            <span>{hubQueuedNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#686274] inline-flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-[#7c3aed]" />
            Heavy sources (PDF, YouTube, Audio, OCR) index in background with push alerts
          </span>
          <button
            type="submit"
            disabled={hubSubmitting}
            className="btn-violet px-5 py-2.5 text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {hubSubmitting ? "Indexing..." : "Index Source for Cited RAG"}
          </button>
        </div>
      </form>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-2.5" />
        <input
          type="search"
          value={hubSearch}
          onChange={(e) => setHubSearch(e.target.value)}
          placeholder="Search RAG notebooks..."
          className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs text-[#1c1926]"
        />
      </div>

      {/* Notebook Cards Grid */}
      {filteredDocs.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-2">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">
            No RAG notebooks indexed yet
          </p>
          <p className="text-xs text-[#686274]">
            Index your first study source above to ask strictly grounded, page-cited questions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((doc) => {
            const sourceCount = doc.sources?.length || 1;
            const artifactCount = doc.studioArtifacts?.length || 0;
            return (
              <div key={doc.id} className="card-paper p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#fffbeb] text-[#d97706] font-semibold">
                      {doc.course}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-code-mono text-[#686274]">
                        {sourceCount} {sourceCount === 1 ? "source" : "sources"} · {doc.pages}p · {doc.vectors} vectors
                      </span>
                      {confirmDeleteDocId === doc.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Confirm delete notebook ${doc.title}`}
                            onClick={async () => {
                              await deleteRagDocument(doc.id);
                              setConfirmDeleteDocId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDocId(null)}
                            className="px-2 py-0.5 rounded bg-[#f3efe6] text-[#3e3a47] text-[10px] font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete notebook ${doc.title}`}
                          onClick={() => setConfirmDeleteDocId(doc.id)}
                          className="text-[11px] font-code-mono text-rose-600 hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] break-all">
                    {doc.title}
                  </h2>
                  {artifactCount > 0 && (
                    <p className="text-[11px] text-[#5b21b6] font-medium">
                      {artifactCount} Studio {artifactCount === 1 ? "artifact" : "artifacts"} saved inside notebook
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-3 border-t border-[#e9e4d9]">
                  <button
                    type="button"
                    onClick={() => navigate(`/rag/${doc.id}`)}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5" />
                    Open Split Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const linked = (store.podcasts || []).find((p) => p.docId === doc.id);
                      if (linked?.id) navigate(`/podcasts/${linked.id}`);
                      else navigate(`/podcasts?docId=${encodeURIComponent(doc.id)}`);
                    }}
                    className="py-2 px-3 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    Podcast
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
