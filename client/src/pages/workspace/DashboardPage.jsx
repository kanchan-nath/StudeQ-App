import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FileText,
  Camera,
  Video,
  Mic,
  Clipboard,
  Tag,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Brain,
  Hourglass,
  Award,
} from "lucide-react";
import useUser from "../../ContextApi/useUser.js";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { calculateExamReadiness } from "../../lib/workspaceEngine.js";
import PdfDropzone from "../../components/workspace/PdfDropzone.jsx";
import PhotoOcrCaptureInput from "../../components/workspace/capture/PhotoOcrCaptureInput.jsx";
import YouTubeCaptureInput from "../../components/workspace/capture/YouTubeCaptureInput.jsx";
import { extractYouTubeId } from "../../lib/youtubeUrlUtils.js";
import AudioRecCaptureInput from "../../components/workspace/capture/AudioRecCaptureInput.jsx";
import PasteCaptureInput from "../../components/workspace/capture/PasteCaptureInput.jsx";
import TopicCaptureInput from "../../components/workspace/capture/TopicCaptureInput.jsx";
import { stripPdfExtension, validatePdfFile } from "../../lib/pdfFileUtils.js";
import StudyForestCard from "../../components/workspace/StudyForestCard.jsx";

const CAPTURE_SOURCES = [
  { id: "PDF", label: "PDF", icon: FileText },
  { id: "Photo OCR", label: "Photo OCR", icon: Camera },
  { id: "YouTube", label: "YouTube", icon: Video },
  { id: "Audio Rec", label: "Audio Rec", icon: Mic },
  { id: "Paste", label: "Paste", icon: Clipboard },
  { id: "Topic", label: "Topic", icon: Tag },
];

export default function DashboardPage() {
  const { user } = useUser();
  const { store, activeCourse, totalDueCards, synthesizeMaterial } = useWorkspace();
  const navigate = useNavigate();

  const [sourceType, setSourceType] = useState("PDF");
  const [moduleTitle, setModuleTitle] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [photoFiles, setPhotoFiles] = useState([]);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [audioFile, setAudioFile] = useState(null);
  const [pasteText, setPasteText] = useState("");
  const [topicText, setTopicText] = useState("");
  const [topicDepth, setTopicDepth] = useState("standard");
  const [topicFocus, setTopicFocus] = useState("");
  const [captureError, setCaptureError] = useState("");
  const [activityFilter, setActivityFilter] = useState("All");

  const firstName = (user?.name || "Student").split(" ")[0];
  const hasExamPlan = Boolean(store.examPlan?.examName || store.examPlan?.tasks?.length);
  const readiness = useMemo(
    () =>
      hasExamPlan
        ? store.examPlan?.readiness ?? calculateExamReadiness(store.examPlan?.tasks, store.examPlan?.daysRemaining)
        : 0,
    [store.examPlan, hasExamPlan]
  );

  const activityItems = useMemo(() => {
    const raw = [
      ...store.notes.map((n) => ({
        id: n.id,
        kind: "Notes",
        title: n.title,
        course: n.course,
        time: n.updatedAt,
        summary: n.summary,
        metricLabel: "Retention Score",
        metricValue: `${n.retentionScore}% retention`,
        to: `/notes/${n.id}`,
        badgeClass: "bg-[#eff6ff] text-[#2563eb]",
      })),
      ...store.quizzes.map((q) => ({
        id: q.id,
        kind: "Quizzes",
        title: q.title,
        course: q.course,
        time: "Recent",
        summary: `${q.questions.length} Bloom-leveled checkpoint questions with rationales.`,
        metricLabel: "Last Score",
        metricValue: q.lastScore !== null ? `${q.lastScore}%` : "Ready",
        to: `/quizzes/${q.id}/run`,
        badgeClass: "bg-[#ecfdf5] text-[#059669]",
      })),
      ...store.decks.map((d) => ({
        id: d.id,
        kind: "Flashcards",
        title: d.title,
        course: d.course,
        time: "Active",
        summary: `${d.cards.length} ${d.cards.length === 1 ? "card" : "cards"} synchronized with FSRS spacing.`,
        metricLabel: "Deck Status",
        metricValue: `${d.dueCount} ${d.dueCount === 1 ? "card" : "cards"} due`,
        to: `/flashcards/${d.id}/study`,
        badgeClass: "bg-[#efe9fd] text-[#7c3aed]",
      })),
      ...store.ragDocs.map((r) => ({
        id: r.id,
        kind: "Notebooks",
        title: r.title,
        course: r.course,
        time: r.updatedAt,
        summary: `${r.pages} indexed pages with interactive [p.N] citation chips.`,
        metricLabel: "Vectors",
        metricValue: `${r.vectors} chunks`,
        to: `/rag/${r.id}`,
        badgeClass: "bg-[#fffbeb] text-[#d97706]",
      })),
    ];

    return raw.filter((item) => {
      const courseMatch = activeCourse === "All Courses" || item.course === activeCourse;
      const filterMatch = activityFilter === "All" || item.kind === activityFilter;
      return courseMatch && filterMatch;
    });
  }, [store, activeCourse, activityFilter]);

  const handleSelectPdf = (picked) => {
    const check = validatePdfFile(picked);
    if (!check.valid) {
      setCaptureError(check.error);
      return;
    }
    setCaptureError("");
    setPdfFile(picked);
    if (!moduleTitle.trim()) {
      setModuleTitle(stripPdfExtension(picked.name));
    }
  };

  const resetInputs = () => {
    setModuleTitle("");
    setPdfFile(null);
    setPhotoFiles([]);
    setYoutubeUrl("");
    setAudioFile(null);
    setPasteText("");
    setTopicText("");
    setTopicFocus("");
    setCaptureError("");
  };

  const handleSynthesize = async (e) => {
    e.preventDefault();
    setCaptureError("");

    let payload = { sourceType, title: moduleTitle, course: activeCourse };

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
      if (pasteText.trim().length < 20) {
        setCaptureError("Please paste at least 20 characters of study material.");
        return;
      }
      payload = { ...payload, rawText: pasteText };
    } else if (sourceType === "Topic") {
      if (topicText.trim().length < 3) {
        setCaptureError("Please enter a topic (at least 3 characters).");
        return;
      }
      payload = {
        ...payload,
        title: moduleTitle.trim() || topicText.trim(),
        rawText: topicText.trim(),
        depth: topicDepth,
        focusNotes: topicFocus.trim(),
      };
    }

    const out = await synthesizeMaterial(payload);
    if (out?.queued) {
      resetInputs();
    } else if (out?.id) {
      resetInputs();
      navigate(`/notes/${out.id}`);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 space-y-6">
        <div className="space-y-1">
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            What are we mastering today, <span className="italic text-[#7c3aed]">{firstName}?</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Select a source format or drop materials below to generate notes, FSRS cards, and quizzes.
          </p>
        </div>

        <form onSubmit={handleSynthesize} noValidate className="card-paper p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {CAPTURE_SOURCES.map(({ id, label, icon: Icon }) => (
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
                    : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9] hover:border-[#d9d2c2]"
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
              value={moduleTitle}
              onChange={(e) => setModuleTitle(e.target.value)}
              placeholder={`Title for ${sourceType} module (e.g., Quantum Chemistry Chapter 4)...`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926] placeholder:text-[#686274] focus:outline-none focus:border-[#7c3aed]"
            />
          )}

          {sourceType === "PDF" && (
            <PdfDropzone
              compact
              inputId="dashboard-pdf-input"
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
              compact
              files={photoFiles}
              onFilesChange={(next) => {
                setPhotoFiles(next);
                setCaptureError("");
              }}
            />
          )}

          {sourceType === "YouTube" && (
            <YouTubeCaptureInput
              compact
              value={youtubeUrl}
              onChange={(val) => {
                setYoutubeUrl(val);
                setCaptureError("");
              }}
            />
          )}

          {sourceType === "Audio Rec" && (
            <AudioRecCaptureInput
              compact
              file={audioFile}
              onFileSelect={(picked) => {
                setAudioFile(picked);
                setCaptureError("");
              }}
            />
          )}

          {sourceType === "Paste" && (
            <PasteCaptureInput
              compact
              value={pasteText}
              onChange={(val) => {
                setPasteText(val);
                setCaptureError("");
              }}
            />
          )}

          {sourceType === "Topic" && (
            <TopicCaptureInput
              compact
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

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#686274]">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
                AI Auto-Tagging Enabled
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                Source citations active
              </span>
            </div>

            <button type="submit" className="btn-violet px-5 py-2.5 text-sm inline-flex items-center gap-2">
              Synthesize
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
              Recent Activity
            </h2>
            <div className="flex flex-wrap gap-1.5 bg-[#f3efe6] p-1 rounded-xl">
              {["All", "Notes", "Quizzes", "Flashcards", "Notebooks"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActivityFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    activityFilter === tab
                      ? "bg-white text-[#1c1926] shadow-xs font-semibold"
                      : "text-[#686274] hover:text-[#1c1926]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {activityItems.length === 0 ? (
            <div className="card-paper p-8 text-center space-y-2">
              <p className="font-display-serif text-base font-semibold text-[#1c1926]">
                Your study studio is clean and ready
              </p>
              <p className="text-xs text-[#686274]">
                Synthesize your first note, quiz, flashcard deck, or RAG document above to see live activity here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activityItems.map((item) => (
                <Link
                  key={`${item.kind}-${item.id}`}
                  to={item.to}
                  className="card-paper p-5 flex flex-col justify-between gap-4 hover:border-[#d9ccf8] transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`px-2.5 py-0.5 rounded-full font-semibold ${item.badgeClass}`}>
                        {item.kind}
                      </span>
                      <span className="text-[#686274]">{item.time}</span>
                    </div>
                    <h3 className="font-display-serif text-base font-semibold text-[#1c1926] line-clamp-1">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#3e3a47] line-clamp-2">{item.summary}</p>
                  </div>
                  <div className="pt-3 border-t border-[#e9e4d9] flex items-center justify-between text-xs">
                    <span className="text-[#686274]">{item.metricLabel}</span>
                    <span className="font-code-mono font-semibold text-[#1c1926]">
                      {item.metricValue}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <aside className="lg:col-span-4 space-y-5">
        <div className="card-paper p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display-serif text-base font-semibold text-[#1c1926] inline-flex items-center gap-2">
              <Brain className="w-4 h-4 text-[#7c3aed]" />
              Flashcards Due Today
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#7c3aed] text-white text-xs font-code-mono font-semibold">
              {totalDueCards} due
            </span>
          </div>
          <div className="flex justify-between text-xs text-[#686274]">
            <span>FSRS Queue Optimized</span>
            <span className="font-code-mono">{totalDueCards > 0 ? "100% Ready" : "All caught up"}</span>
          </div>
          <div className="h-2 rounded-full bg-[#efe9fd] overflow-hidden">
            <div className="h-full bg-[#7c3aed] rounded-full" style={{ width: totalDueCards > 0 ? "100%" : "0%" }} />
          </div>
          <p className="text-xs text-[#3e3a47]">
            {totalDueCards > 0
              ? "Your spaced repetition interval scheduler predicts peak memory gain right now."
              : "Create your first flashcard deck to start FSRS spaced repetition."}
          </p>
          <button
            type="button"
            onClick={() => navigate(totalDueCards > 0 ? "/flashcards" : "/flashcards/new")}
            className="w-full py-2.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] font-semibold text-sm hover:bg-[#d9ccf8]/50 inline-flex items-center justify-center gap-1.5"
          >
            {totalDueCards > 0 ? "Start Review" : "Create First Deck"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl p-5 bg-[#fff4cb]/70 border border-[#f5d061] space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display-serif text-base font-semibold text-[#1c1926] inline-flex items-center gap-2">
              <Hourglass className="w-4 h-4 text-[#d97706]" />
              {store.examPlan?.examName || "No Exam Plan Yet"}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white text-[#1c1926] text-xs font-code-mono font-semibold">
              {hasExamPlan ? `${store.examPlan?.daysRemaining} ${store.examPlan?.daysRemaining === 1 ? "Day" : "Days"}` : "Setup"}
            </span>
          </div>
          <div className="bg-white/80 rounded-xl p-3 space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-[#1c1926]">
              <span>Study Readiness Score</span>
              <span className="font-code-mono text-[#7c3aed]">{readiness}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[#efe9fd] overflow-hidden">
              <div className="h-full bg-[#7c3aed] rounded-full" style={{ width: `${readiness}%` }} />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#3e3a47]">
              {hasExamPlan ? `Target: ${store.examPlan?.targetScore}%+` : "Plan your syllabus tasks"}
            </span>
            <Link to="/exam-plan" className="font-semibold text-[#7c3aed] hover:underline">
              {hasExamPlan ? "View Exam Plan →" : "Create Exam Plan →"}
            </Link>
          </div>
        </div>

        <div className="card-paper p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-code-mono uppercase tracking-wider text-[#686274]">
                Scholar Level
              </p>
              <p className="font-display-serif text-lg font-bold text-[#1c1926]">
                {store.xp.toLocaleString()} XP · Level {store.level}
              </p>
            </div>
            <span className="w-9 h-9 rounded-full bg-[#efe9fd] text-[#7c3aed] inline-flex items-center justify-center">
              <Award className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#686274]">
            <span>7-Day Activity Heatmap</span>
            <span>Streak: {store.streakDays} {store.streakDays === 1 ? "day" : "days"}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {["M", "T", "W", "T", "F", "S", "S"].map((dayLabel, i) => {
              const activeCount = Math.min(7, Number(store.streakDays || 0));
              const isActiveDay = i >= 7 - activeCount;
              const tone = !isActiveDay
                ? "bg-[#f3efe6]"
                : i === 6
                  ? "bg-[#7c3aed]"
                  : "bg-emerald-300";
              return (
                <div key={i} className="text-center space-y-1">
                  <div className={`h-7 rounded-md ${tone}`} />
                  <span className="text-[10px] font-code-mono text-[#686274] block">{dayLabel}</span>
                </div>
              );
            })}
          </div>
        </div>

        <StudyForestCard
          tasks={store.examPlan?.tasks || []}
          timetableEvents={store.timetableEvents || []}
          notes={store.notes || []}
          decks={store.decks || []}
        />
      </aside>
    </div>
  );
}
