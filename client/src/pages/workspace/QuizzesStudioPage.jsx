import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  HelpCircle,
  Plus,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Sparkles,
  RotateCcw,
  Layers,
  Clock,
  Pause,
  Play,
  Flag,
  Eraser,
  Trash2,
  AlertTriangle,
  FileText,
  Video,
  Mic,
  ClipboardPaste,
  BookOpen,
  Tag,
  ChevronLeft,
  ChevronRight,
  Award,
  History,
  ShieldAlert,
  Loader2,
  MinusCircle,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import {
  buildLocalQuizCoaching,
  formatTimerSeconds,
} from "../../lib/workspaceEngine.js";
import PdfDropzone from "../../components/workspace/PdfDropzone.jsx";
import YouTubeCaptureInput from "../../components/workspace/capture/YouTubeCaptureInput.jsx";
import AudioRecCaptureInput from "../../components/workspace/capture/AudioRecCaptureInput.jsx";
import PasteCaptureInput from "../../components/workspace/capture/PasteCaptureInput.jsx";
import { validatePdfFile, stripPdfExtension } from "../../lib/pdfFileUtils.js";
import { extractYouTubeId } from "../../lib/youtubeUrlUtils.js";

const SOURCE_TABS = [
  { id: "Topic", label: "Topic", icon: Tag },
  { id: "PDF", label: "PDF", icon: FileText },
  { id: "YouTube", label: "YouTube", icon: Video },
  { id: "Audio Rec", label: "Audio", icon: Mic },
  { id: "Paste", label: "Paste Text", icon: ClipboardPaste },
  { id: "Note", label: "StudeQ Note", icon: BookOpen },
];

const QUESTION_COUNT_PRESETS = [3, 5, 10, 15, 20];

const MARKING_PRESETS = [
  { id: "standard", label: "Standard (+1 / 0)", positiveMarks: 1, negativeMarkingEnabled: false, negativeMarks: 0 },
  { id: "comp", label: "Competitive (+1 / -0.25)", positiveMarks: 1, negativeMarkingEnabled: true, negativeMarks: 0.25 },
  { id: "jee", label: "JEE / NEET (+4 / -1)", positiveMarks: 4, negativeMarkingEnabled: true, negativeMarks: 1 },
];

const formatMarkingBadge = (scheme) => {
  const pos = Number(scheme?.positiveMarks ?? 1);
  if (scheme?.negativeMarkingEnabled && Number(scheme?.negativeMarks || 0) > 0) {
    return `+${pos} / -${Number(scheme.negativeMarks)}`;
  }
  return `+${pos} / No Neg`;
};

const formatTimerBadge = (quiz) => {
  if (quiz?.timerMode === "untimed") return "Untimed";
  if (quiz?.timerMode === "per_question") return `${quiz.secondsPerQuestion || 60}s / Q`;
  return `${quiz?.durationMinutes || 10}m total`;
};

/**
 * Renders markdown inline code (`...`) cleanly as styled monospace pills
 * without leaking raw backticks into question stems, options, or rationales.
 */
const renderInlineCode = (text) => {
  if (typeof text !== "string" || !text.includes("`")) return text;
  const segments = text.split(/(`[^`]+`)/g);
  return segments.map((part, idx) => {
    if (part.length >= 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-[#f3efe6] border border-[#e9e4d9] font-code-mono text-[0.9em] text-[#5b21b6]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
};

/**
 * Timed Exam Simulator (5B)
 */
function QuizRunnerView({ activeQuiz, mode, onSubmit, onExit }) {
  const runQuestions = useMemo(() => {
    if (mode === "missed_only" && activeQuiz?.lastAttempt?.missedQuestionIds?.length) {
      const missedSet = new Set(activeQuiz.lastAttempt.missedQuestionIds);
      const subset = (activeQuiz.questions || []).filter((q) => missedSet.has(q.id));
      if (subset.length > 0) return subset;
    }
    return activeQuiz?.questions || [];
  }, [activeQuiz, mode]);

  const timerMode = activeQuiz?.timerMode || "total";
  const initialTotalSeconds = useMemo(() => {
    if (timerMode === "untimed") return 0;
    if (timerMode === "per_question") {
      return Math.max(15, Number(activeQuiz?.secondsPerQuestion || 60));
    }
    const baseMins = Math.max(1, Number(activeQuiz?.durationMinutes || Math.max(5, runQuestions.length * 2)));
    return baseMins * 60;
  }, [timerMode, activeQuiz?.secondsPerQuestion, activeQuiz?.durationMinutes, runQuestions.length]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [flaggedIds, setFlaggedIds] = useState({});
  const [showRationaleFor, setShowRationaleFor] = useState({});
  const [remainingSec, setRemainingSec] = useState(initialTotalSeconds);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  const elapsedRef = useRef(elapsedSec);
  const currentIdxRef = useRef(currentIdx);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    elapsedRef.current = elapsedSec;
  }, [elapsedSec]);

  useEffect(() => {
    currentIdxRef.current = currentIdx;
  }, [currentIdx]);

  // Reset state if quiz changes
  useEffect(() => {
    submittedRef.current = false;
    setCurrentIdx(0);
    setAnswers({});
    setFlaggedIds({});
    setShowRationaleFor({});
    setRemainingSec(initialTotalSeconds);
    setElapsedSec(0);
    setIsPaused(false);
    setConfirmOpen(false);
    setSubmitting(false);
  }, [activeQuiz?.id, mode, initialTotalSeconds]);

  const finalizeSubmission = useCallback(
    async ({ timedOut = false } = {}) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setConfirmOpen(false);
      await onSubmit(answersRef.current, {
        timeSpentSec: elapsedRef.current,
        timedOut,
        mode,
      });
    },
    [onSubmit, mode]
  );

  // Live timer tick (pure state decrement — side effects handled in separate effect for React StrictMode safety)
  useEffect(() => {
    if (isPaused || submitting || runQuestions.length === 0) return undefined;
    const id = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      if (timerMode === "untimed") return;
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isPaused, submitting, timerMode, runQuestions.length]);

  // Handle timer expiration outside state updater so StrictMode never double-skips questions
  useEffect(() => {
    if (timerMode === "untimed" || isPaused || submitting || runQuestions.length === 0) return;
    if (remainingSec > 0) return;

    if (timerMode === "per_question" && currentIdx < runQuestions.length - 1) {
      setCurrentIdx((idx) => Math.min(runQuestions.length - 1, idx + 1));
      setRemainingSec(Math.max(15, Number(activeQuiz?.secondsPerQuestion || 60)));
    } else {
      finalizeSubmission({ timedOut: true });
    }
  }, [
    remainingSec,
    timerMode,
    isPaused,
    submitting,
    runQuestions.length,
    currentIdx,
    activeQuiz?.secondsPerQuestion,
    finalizeSubmission,
  ]);

  const activeQuestion = runQuestions[currentIdx] || runQuestions[0];
  const answeredCount = useMemo(
    () =>
      runQuestions.filter(
        (q) => answers[q.id] !== undefined && answers[q.id] !== null && answers[q.id] !== ""
      ).length,
    [runQuestions, answers]
  );
  const unattemptedCount = runQuestions.length - answeredCount;
  const flaggedCount = useMemo(
    () => runQuestions.filter((q) => Boolean(flaggedIds[q.id])).length,
    [runQuestions, flaggedIds]
  );

  const isLowTime =
    timerMode !== "untimed" &&
    ((timerMode === "per_question" && remainingSec <= 10) ||
      (timerMode === "total" && remainingSec <= 60));

  const handleJumpQuestion = (nextIdx) => {
    if (nextIdx < 0 || nextIdx >= runQuestions.length) return;
    setCurrentIdx(nextIdx);
    if (timerMode === "per_question") {
      setRemainingSec(Math.max(15, Number(activeQuiz?.secondsPerQuestion || 60)));
    }
  };

  const handleClearAnswer = (questionId) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  if (!activeQuestion) {
    return (
      <div className="max-w-2xl mx-auto card-paper p-8 text-center space-y-3">
        <p className="font-display-serif text-xl font-semibold text-[#1c1926]">
          This quiz has no questions to run.
        </p>
        <button type="button" onClick={onExit} className="btn-violet px-4 py-2 text-xs">
          Back to Quizzes
        </button>
      </div>
    );
  }

  const picked = answers[activeQuestion.id];
  const hasPicked = picked !== undefined && picked !== null && picked !== "";
  const isFlagged = Boolean(flaggedIds[activeQuestion.id]);
  const revealed = Boolean(showRationaleFor[activeQuestion.id]);

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Top Exam Control Bar */}
      <div className="card-paper p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="text-xs font-semibold text-[#686274] hover:text-[#1c1926] inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit
          </button>
          <div className="min-w-0">
            <h1 className="font-display-serif text-lg md:text-xl font-semibold text-[#1c1926] truncate">
              {activeQuiz.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-code-mono text-[#686274]">
              <span>{activeQuiz.course}</span>
              <span>·</span>
              <span>{formatMarkingBadge(activeQuiz.markingScheme)}</span>
              {mode === "missed_only" && (
                <span className="px-2 py-0.5 rounded-full bg-[#fffbeb] text-[#d97706] font-semibold">
                  Missed-Only Retake
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="quiz-timer-display"
            className={`px-3 py-1.5 rounded-xl border text-xs font-code-mono font-semibold inline-flex items-center gap-1.5 ${
              isLowTime
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : timerMode === "untimed"
                ? "bg-[#efe9fd] border-[#d9ccf8] text-[#5b21b6]"
                : "bg-[#ecfdf5] border-[#a7f3d0] text-[#059669]"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {timerMode === "untimed"
              ? `Elapsed ${formatTimerSeconds(elapsedSec)}`
              : `${timerMode === "per_question" ? "Q Timer" : "Time Left"} ${formatTimerSeconds(remainingSec)}`}
          </div>

          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            disabled={submitting}
            className="px-3 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] hover:bg-[#f3efe6] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
          >
            {isPaused ? <Play className="w-3.5 h-3.5 text-[#059669]" /> : <Pause className="w-3.5 h-3.5 text-[#7c3aed]" />}
            {isPaused ? "Resume" : "Pause"}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => setConfirmOpen(true)}
            className="btn-violet px-4 py-1.5 text-xs"
          >
            {submitting ? "Submitting..." : "Finish & Submit"}
          </button>
        </div>
      </div>

      {/* Pause Curtain */}
      {isPaused ? (
        <div className="card-paper p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#efe9fd] text-[#7c3aed] mx-auto flex items-center justify-center">
            <Pause className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
              Exam Paused
            </h2>
            <p className="text-sm text-[#686274]">
              Questions are hidden while your timer is paused. Resume whenever you&apos;re ready.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsPaused(false)}
            className="btn-violet px-6 py-2.5 text-sm inline-flex items-center gap-2"
          >
            <Play className="w-4 h-4" />
            Resume Exam
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Main Question Card */}
          <div className="lg:col-span-8 card-paper p-5 md:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-code-mono font-semibold text-[#7c3aed]">
                Question {currentIdx + 1} of {runQuestions.length} · {activeQuestion.topic}
              </span>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-medium">
                  Bloom: {activeQuestion.bloomLevel}
                </span>
                {activeQuiz.markingScheme?.negativeMarkingEnabled && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#fffbeb] text-[#d97706] font-code-mono font-medium">
                    +{activeQuiz.markingScheme.positiveMarks} / -{activeQuiz.markingScheme.negativeMarks}
                  </span>
                )}
              </div>
            </div>

            <p className="font-medium text-[#1c1926] text-base md:text-lg leading-relaxed">
              {renderInlineCode(activeQuestion.prompt)}
            </p>

            <div className="space-y-2.5">
              {(activeQuestion.options || []).map((opt, optIdx) => {
                const selected = hasPicked && Number(picked) === optIdx;
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({ ...prev, [activeQuestion.id]: optIdx }))
                    }
                    className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm transition-colors ${
                      selected
                        ? "bg-[#efe9fd] border-[#7c3aed] text-[#1c1926] font-semibold"
                        : "bg-[#fbfaf6] border-[#e9e4d9] text-[#3e3a47] hover:border-[#d9ccf8]"
                    }`}
                  >
                    <span className="font-code-mono mr-2.5 text-xs text-[#686274]">
                      {String.fromCharCode(65 + optIdx)}.
                    </span>
                    {renderInlineCode(opt)}
                  </button>
                );
              })}
            </div>

            {/* Per-Question Actions: Clear/Unattempt, Flag, Rationale */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#e9e4d9]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!hasPicked}
                  onClick={() => handleClearAnswer(activeQuestion.id)}
                  className="px-3 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] hover:bg-[#f3efe6] disabled:opacity-45 text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
                >
                  <Eraser className="w-3.5 h-3.5 text-[#d97706]" />
                  Clear / Unattempt
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFlaggedIds((prev) => ({
                      ...prev,
                      [activeQuestion.id]: !prev[activeQuestion.id],
                    }))
                  }
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    isFlagged
                      ? "bg-[#fffbeb] border-[#f5d061] text-[#d97706]"
                      : "bg-[#fbfaf6] border-[#e9e4d9] text-[#686274] hover:text-[#1c1926]"
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {isFlagged ? "Flagged" : "Flag for Review"}
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  setShowRationaleFor((prev) => ({
                    ...prev,
                    [activeQuestion.id]: !prev[activeQuestion.id],
                  }))
                }
                className="text-xs font-semibold text-[#7c3aed] hover:underline"
              >
                {revealed ? "Hide Rationale" : "Check Grounded Rationale"}
              </button>
            </div>

            {revealed && (
              <div className="p-3.5 rounded-xl bg-[#fffbeb] border border-[#f5d061] text-xs text-[#1c1926] space-y-1">
                <p>
                  <strong>Rationale:</strong> {activeQuestion.explanation || "No rationale recorded."}
                </p>
                {activeQuestion.citation && (
                  <p className="font-code-mono text-[11px] text-[#686274]">
                    Source: {activeQuestion.citation}
                  </p>
                )}
              </div>
            )}

            {/* Prev / Next Bar */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => handleJumpQuestion(currentIdx - 1)}
                className="px-4 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] hover:bg-[#f3efe6] disabled:opacity-45 text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous
              </button>

              {currentIdx < runQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => handleJumpQuestion(currentIdx + 1)}
                  className="btn-violet px-5 py-2 text-xs inline-flex items-center gap-1"
                >
                  Next Question
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="btn-violet px-5 py-2 text-xs"
                >
                  Review &amp; Submit Exam →
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Palette */}
          <aside className="lg:col-span-4 card-paper p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="font-display-serif text-base font-semibold text-[#1c1926]">
                Question Navigator
              </h2>
              <span className="text-xs font-code-mono text-[#686274]">
                {answeredCount}/{runQuestions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {runQuestions.map((q, idx) => {
                const isCurr = idx === currentIdx;
                const isAns =
                  answers[q.id] !== undefined && answers[q.id] !== null && answers[q.id] !== "";
                const isFlg = Boolean(flaggedIds[q.id]);

                let tone = "bg-[#fbfaf6] border-[#e9e4d9] text-[#686274]";
                if (isFlg) tone = "bg-[#fffbeb] border-[#f5d061] text-[#d97706]";
                else if (isAns) tone = "bg-[#ecfdf5] border-[#a7f3d0] text-[#059669]";

                return (
                  <button
                    key={q.id}
                    type="button"
                    aria-label={`Jump to question ${idx + 1}`}
                    onClick={() => handleJumpQuestion(idx)}
                    className={`h-9 rounded-lg border text-xs font-code-mono font-semibold transition-all ${tone} ${
                      isCurr ? "ring-2 ring-[#7c3aed] border-[#7c3aed]" : ""
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#e9e4d9] text-center">
              <div className="rounded-xl bg-[#ecfdf5] p-2">
                <p className="font-code-mono text-sm font-bold text-[#059669]">{answeredCount}</p>
                <p className="text-[10px] text-[#059669] font-medium">Answered</p>
              </div>
              <div className="rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] p-2">
                <p className="font-code-mono text-sm font-bold text-[#1c1926]">{unattemptedCount}</p>
                <p className="text-[10px] text-[#686274] font-medium">Unattempted</p>
              </div>
              <div className="rounded-xl bg-[#fffbeb] p-2">
                <p className="font-code-mono text-sm font-bold text-[#d97706]">{flaggedCount}</p>
                <p className="text-[10px] text-[#d97706] font-medium">Flagged</p>
              </div>
            </div>

            {activeQuiz.markingScheme?.negativeMarkingEnabled && (
              <p className="text-[11px] text-[#686274] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3">
                Negative marking is active (<strong>-{activeQuiz.markingScheme.negativeMarks}</strong>{" "}
                per wrong answer). Use <strong>Clear / Unattempt</strong> to skip for 0 marks.
              </p>
            )}
          </aside>
        </div>
      )}

      {/* Pre-Submit Review Modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm quiz submission"
          className="fixed inset-0 z-50 bg-[#1c1926]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="card-paper max-w-md w-full p-6 space-y-4">
            <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
              Ready to submit your exam?
            </h2>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#ecfdf5] p-3">
                <p className="font-code-mono text-lg font-bold text-[#059669]">{answeredCount}</p>
                <p className="text-[11px] text-[#059669]">Attempted</p>
              </div>
              <div className="rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] p-3">
                <p className="font-code-mono text-lg font-bold text-[#1c1926]">{unattemptedCount}</p>
                <p className="text-[11px] text-[#686274]">Unattempted</p>
              </div>
              <div className="rounded-xl bg-[#fffbeb] p-3">
                <p className="font-code-mono text-lg font-bold text-[#d97706]">{flaggedCount}</p>
                <p className="text-[11px] text-[#d97706]">Flagged</p>
              </div>
            </div>
            {unattemptedCount > 0 && (
              <p className="text-xs text-[#686274]">
                {unattemptedCount} question{unattemptedCount > 1 ? "s are" : " is"} unattempted and
                will be scored as <strong>0 marks</strong> (no negative deduction).
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-semibold text-[#1c1926]"
              >
                Return to Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => finalizeSubmission({ timedOut: false })}
                className="btn-violet px-5 py-2 text-xs"
              >
                Confirm &amp; Submit Exam
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Diagnostics, AI Coaching & Attempt History (5C)
 */
function QuizResultsView({
  activeQuiz,
  lastQuizResult,
  onRetakeFull,
  onRetakeMissed,
  onResetUnattempted,
  onRemediateFsrs,
  onBackToLibrary,
}) {
  const attemptsList = useMemo(() => {
    if (Array.isArray(activeQuiz?.attempts) && activeQuiz.attempts.length > 0) {
      return activeQuiz.attempts;
    }
    if (activeQuiz?.lastAttempt) return [activeQuiz.lastAttempt];
    if (lastQuizResult?.quizId === activeQuiz?.id) return [lastQuizResult];
    return [];
  }, [activeQuiz, lastQuizResult]);

  const [selectedAttemptId, setSelectedAttemptId] = useState(null);
  const [remediating, setRemediating] = useState(false);

  const summary = useMemo(() => {
    if (!attemptsList.length) return null;
    if (selectedAttemptId) {
      const found = attemptsList.find((a) => a.attemptId === selectedAttemptId);
      if (found) return found;
    }
    return attemptsList[0];
  }, [attemptsList, selectedAttemptId]);

  if (!summary) {
    return (
      <div className="max-w-2xl mx-auto card-paper p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#efe9fd] text-[#7c3aed] mx-auto flex items-center justify-center">
          <HelpCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
            {activeQuiz.title}
          </h1>
          <p className="text-sm text-[#686274]">
            No attempt recorded yet for this quiz. Complete an exam session to unlock diagnostics
            and AI performance coaching.
          </p>
        </div>
        <div className="flex justify-center gap-3">
          <button type="button" onClick={onRetakeFull} className="btn-violet px-5 py-2.5 text-xs">
            Start Exam Simulator →
          </button>
          <button
            type="button"
            onClick={onBackToLibrary}
            className="px-4 py-2.5 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926]"
          >
            Back to Library
          </button>
        </div>
      </div>
    );
  }

  const aiAdvice =
    summary.aiAdvice ||
    buildLocalQuizCoaching({
      graded: summary,
      markingScheme: activeQuiz.markingScheme,
      timeSpentSec: summary.timeSpentSec || 0,
      timedOut: Boolean(summary.timedOut),
    });

  const handleDrillFsrs = async () => {
    setRemediating(true);
    try {
      await onRemediateFsrs(activeQuiz.id);
    } finally {
      setRemediating(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToLibrary}
          className="text-xs font-semibold text-[#686274] hover:text-[#1c1926] inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Quizzes Library
        </button>

        {attemptsList.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-code-mono text-[#686274] inline-flex items-center gap-1 mr-1">
              <History className="w-3.5 h-3.5" />
              Attempts:
            </span>
            {attemptsList.slice(0, 6).map((att, idx) => {
              const isSelected = att.attemptId === summary.attemptId;
              return (
                <button
                  key={att.attemptId || idx}
                  type="button"
                  onClick={() => setSelectedAttemptId(att.attemptId)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-code-mono font-semibold border transition-colors ${
                    isSelected
                      ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                      : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9] hover:border-[#d9ccf8]"
                  }`}
                >
                  #{att.attemptNumber || attemptsList.length - idx} · {att.percentage}%
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Hero Score Card */}
      <div className="card-paper p-6 md:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-code-mono uppercase text-[#059669] font-semibold">
                Quiz Diagnostics Report
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-code-mono font-semibold">
                {activeQuiz.sourceType || "Topic"}
              </span>
              {summary.timedOut && (
                <span className="px-2 py-0.5 rounded-full bg-[#fffbeb] text-[#d97706] text-[11px] font-code-mono font-semibold">
                  Auto-Submitted (Time Up)
                </span>
              )}
              {summary.mode === "missed_only" && (
                <span className="px-2 py-0.5 rounded-full bg-[#fffbeb] text-[#d97706] text-[11px] font-code-mono font-semibold">
                  Missed-Only Retake
                </span>
              )}
            </div>
            <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
              {activeQuiz.title}
            </h1>
            <p className="text-sm text-[#686274]">
              Net Marks:{" "}
              <strong className="text-[#1c1926] font-code-mono">
                {summary.rawMarks} / {summary.maxMarks}
              </strong>{" "}
              · {formatMarkingBadge(activeQuiz.markingScheme)}
              {summary.timeSpentSec > 0 && (
                <> · Time: <span className="font-code-mono">{formatTimerSeconds(summary.timeSpentSec)}</span></>
              )}
            </p>
          </div>

          <div className="w-24 h-24 rounded-full bg-[#efe9fd] border-4 border-[#7c3aed] flex flex-col items-center justify-center shrink-0">
            <span className="font-display-serif text-2xl font-bold text-[#1c1926]">
              {summary.percentage}%
            </span>
            <span className="text-[10px] font-code-mono text-[#5b21b6]">SCORE</span>
          </div>
        </div>

        {/* Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-[#e9e4d9]">
          <div className="rounded-xl bg-[#ecfdf5] p-3">
            <p className="font-code-mono text-lg font-bold text-[#059669]">{summary.correctCount}</p>
            <p className="text-[11px] text-[#059669] font-medium">Correct</p>
          </div>
          <div className="rounded-xl bg-rose-50 p-3">
            <p className="font-code-mono text-lg font-bold text-rose-700">{summary.wrongCount ?? 0}</p>
            <p className="text-[11px] text-rose-700 font-medium">Wrong</p>
          </div>
          <div className="rounded-xl bg-[#fffbeb] p-3">
            <p className="font-code-mono text-lg font-bold text-[#d97706]">{summary.unattemptedCount ?? 0}</p>
            <p className="text-[11px] text-[#d97706] font-medium">Unattempted</p>
          </div>
          <div className="rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] p-3">
            <p className="font-code-mono text-lg font-bold text-[#1c1926]">
              {summary.negativeMarksDeducted > 0 ? `-${summary.negativeMarksDeducted}` : "0"}
            </p>
            <p className="text-[11px] text-[#686274] font-medium">Neg. Deducted</p>
          </div>
          <div className="rounded-xl bg-[#efe9fd]/60 p-3">
            <p className="font-code-mono text-lg font-bold text-[#5b21b6]">
              {summary.accuracyOnAttempted ?? summary.percentage}%
            </p>
            <p className="text-[11px] text-[#5b21b6] font-medium">Attempt Accuracy</p>
          </div>
        </div>
      </div>

      {/* AI Performance Coach Card */}
      <section className="card-paper p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#7c3aed]" />
            AI Performance Analysis &amp; Coaching
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-code-mono font-semibold">
            {aiAdvice.source === "llm" ? "AI Coach" : "Grounded Rule Analysis"}
          </span>
        </div>

        <p className="text-sm text-[#1c1926] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
          {aiAdvice.summary}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#ecfdf5]/70 border border-[#a7f3d0] p-4 space-y-2.5">
            <h3 className="text-xs font-code-mono uppercase font-semibold text-[#059669] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              What You Should Do (Do&apos;s)
            </h3>
            <ul className="space-y-2 text-xs text-[#1c1926]">
              {(aiAdvice.dos || []).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-[#059669] font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#fffbeb] border border-[#f5d061] p-4 space-y-2.5">
            <h3 className="text-xs font-code-mono uppercase font-semibold text-[#d97706] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              What to Avoid (Don&apos;ts)
            </h3>
            <ul className="space-y-2 text-xs text-[#1c1926]">
              {(aiAdvice.donts || []).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-[#d97706] font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {aiAdvice.focusPlan && (
          <div className="rounded-xl bg-[#efe9fd]/50 border border-[#d9ccf8] p-3.5 text-xs text-[#1c1926]">
            <strong className="text-[#5b21b6] font-code-mono uppercase mr-2">Next Focus Plan:</strong>
            {aiAdvice.focusPlan}
          </div>
        )}
      </section>

      {/* Topic Mastery & Remediation Actions */}
      <section className="card-paper p-6 space-y-4">
        <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
          Topic Mastery &amp; Weakness Remediation
        </h2>
        <div className="space-y-3">
          {(summary.topicBreakdown || []).map((t) => (
            <div key={t.topic} className="space-y-1">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-[#1c1926]">{t.topic}</span>
                <span className="font-code-mono text-[#686274]">
                  {t.correct}/{t.total} ({t.accuracy}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#f3efe6] overflow-hidden">
                <div
                  className={`h-full rounded-full ${t.accuracy >= 70 ? "bg-[#059669]" : "bg-[#d97706]"}`}
                  style={{ width: `${t.accuracy}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2.5 pt-4 border-t border-[#e9e4d9]">
          <button
            type="button"
            disabled={remediating}
            onClick={handleDrillFsrs}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Layers className="w-4 h-4" />
            {remediating ? "Creating FSRS Deck..." : "Drill Weak Topics in FSRS"}
          </button>

          <button
            type="button"
            onClick={onRetakeFull}
            className="px-4 py-2 rounded-xl bg-[#efe9fd] text-xs font-semibold text-[#5b21b6] inline-flex items-center gap-1.5 hover:bg-[#e5dbfc]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reattempt Full Quiz
          </button>

          {(summary.missedQuestionIds?.length || 0) > 0 && (
            <button
              type="button"
              onClick={onRetakeMissed}
              className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:bg-[#ebe4d6]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake Missed ({summary.missedQuestionIds.length})
            </button>
          )}

          <button
            type="button"
            onClick={onResetUnattempted}
            className="px-4 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-semibold text-[#686274] hover:text-rose-600 hover:border-rose-200 inline-flex items-center gap-1.5"
          >
            <Eraser className="w-3.5 h-3.5" />
            Reset to Unattempted
          </button>
        </div>
      </section>

      {/* Question-by-Question Review */}
      <section className="space-y-3">
        <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
          Question-by-Question Breakdown
        </h2>
        {(summary.results || []).map((r, idx) => {
          const origQ = (activeQuiz.questions || []).find((q) => q.id === r.questionId);
          const selectedLabel =
            r.selectedOption !== null && r.selectedOption !== undefined && origQ?.options?.[r.selectedOption]
              ? `${String.fromCharCode(65 + Number(r.selectedOption))}. ${origQ.options[r.selectedOption]}`
              : "Unattempted";
          const correctLabel =
            origQ?.options?.[r.correctOption] !== undefined
              ? `${String.fromCharCode(65 + Number(r.correctOption))}. ${origQ.options[r.correctOption]}`
              : `Option ${String.fromCharCode(65 + Number(r.correctOption || 0))}`;

          return (
            <div key={r.questionId || idx} className="card-paper p-4 flex items-start gap-3">
              {r.isCorrect ? (
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
              ) : r.isUnattempted ? (
                <MinusCircle className="w-5 h-5 text-[#d97706] shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5 text-xs flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#1c1926]">
                    Q{idx + 1} · {r.topic} ({r.bloomLevel})
                  </p>
                  <span
                    className={`font-code-mono font-semibold px-2 py-0.5 rounded-full ${
                      r.marksAwarded > 0
                        ? "bg-[#ecfdf5] text-[#059669]"
                        : r.marksAwarded < 0
                        ? "bg-rose-50 text-rose-700"
                        : "bg-[#f3efe6] text-[#686274]"
                    }`}
                  >
                    {r.marksAwarded > 0 ? `+${r.marksAwarded}` : r.marksAwarded} marks
                  </span>
                </div>
                {(r.prompt || origQ?.prompt) && (
                  <p className="text-[#1c1926] font-medium">
                    {renderInlineCode(r.prompt || origQ?.prompt)}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <span className="text-[#686274]">
                    Your answer: <strong className="text-[#1c1926]">{renderInlineCode(selectedLabel)}</strong>
                  </span>
                  {!r.isCorrect && (
                    <span className="text-[#059669]">
                      Correct: <strong>{renderInlineCode(correctLabel)}</strong>
                    </span>
                  )}
                </div>
                {r.explanation && <p className="text-[#3e3a47]">{renderInlineCode(r.explanation)}</p>}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

/**
 * Unified Batch 5 Module covering:
 * - 5A: Multi-Source Quiz Configurator & Library (/quizzes, /quizzes/new, /quiz*)
 * - 5B: Timed Exam Simulator with Pause/Resume, Auto-Submit & Clear/Unattempt (/quizzes/:id/run)
 * - 5C: Diagnostics, AI Coaching & Attempt History (/quizzes/:id/results)
 */
export default function QuizzesStudioPage({ forceView = null }) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    lastQuizResult,
    createQuizAndSubmit,
    addCustomQuiz,
    resetQuizAttempts,
    deleteQuiz,
    remediateQuizMissed,
  } = useWorkspace();

  // Configurator state
  const [sourceType, setSourceType] = useState("Topic");
  const [newTitle, setNewTitle] = useState("");
  const [topicInput, setTopicInput] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfError, setPdfError] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [audioFile, setAudioFile] = useState(null);
  const [pasteText, setPasteText] = useState("");
  const [selectedNoteId, setSelectedNoteId] = useState("");

  const [bloomLevel, setBloomLevel] = useState("Apply");
  const [questionCount, setQuestionCount] = useState(5);
  const [timerMode, setTimerMode] = useState("total");
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState(60);
  const [positiveMarks, setPositiveMarks] = useState(1);
  const [negativeMarkingEnabled, setNegativeMarkingEnabled] = useState(false);
  const [negativeMarks, setNegativeMarks] = useState(0.25);
  const [formError, setFormError] = useState("");
  const [generating, setGenerating] = useState(false);

  // Library filter
  const [statusFilter, setStatusFilter] = useState("all"); // all | unattempted | attempted

  const courseQuizzes = useMemo(
    () =>
      (store.quizzes || []).filter(
        (q) => activeCourse === "All Courses" || q.course === activeCourse
      ),
    [store.quizzes, activeCourse]
  );

  const filteredQuizzes = useMemo(() => {
    if (statusFilter === "all") return courseQuizzes;
    return courseQuizzes.filter((q) => {
      const isAttempted =
        q.attemptStatus === "attempted" || (q.attemptCount || 0) > 0 || q.lastScore !== null;
      return statusFilter === "attempted" ? isAttempted : !isAttempted;
    });
  }, [courseQuizzes, statusFilter]);

  const attemptedCountTotal = useMemo(
    () =>
      courseQuizzes.filter(
        (q) => q.attemptStatus === "attempted" || (q.attemptCount || 0) > 0 || q.lastScore !== null
      ).length,
    [courseQuizzes]
  );
  const unattemptedCountTotal = courseQuizzes.length - attemptedCountTotal;

  const activeQuiz = useMemo(
    () =>
      (store.quizzes || []).find((q) => q.id === id) ||
      courseQuizzes[0] ||
      (store.quizzes || [])[0],
    [id, courseQuizzes, store.quizzes]
  );

  const isRunner = forceView === "run";
  const isResults = forceView === "results";
  const isConfigurator = forceView === "create";

  if (isRunner && activeQuiz) {
    const runMode = searchParams.get("mode") === "missed_only" ? "missed_only" : "full";
    return (
      <QuizRunnerView
        activeQuiz={activeQuiz}
        mode={runMode}
        onExit={() => navigate("/quizzes")}
        onSubmit={async (submittedAnswers, meta) => {
          const result = await createQuizAndSubmit(activeQuiz.id, submittedAnswers, meta);
          if (result) {
            navigate(`/quizzes/${activeQuiz.id}/results`);
          }
        }}
      />
    );
  }

  if (isResults && activeQuiz) {
    return (
      <QuizResultsView
        activeQuiz={activeQuiz}
        lastQuizResult={lastQuizResult}
        onBackToLibrary={() => navigate("/quizzes")}
        onRetakeFull={() => navigate(`/quizzes/${activeQuiz.id}/run`)}
        onRetakeMissed={() => navigate(`/quizzes/${activeQuiz.id}/run?mode=missed_only`)}
        onResetUnattempted={async () => {
          const ok = await resetQuizAttempts?.(activeQuiz.id);
          if (ok) navigate("/quizzes");
        }}
        onRemediateFsrs={async (quizId) => {
          await remediateQuizMissed?.(quizId);
          navigate("/flashcards");
        }}
      />
    );
  }

  const handleSelectPdf = (picked) => {
    const check = validatePdfFile(picked);
    if (!check.valid) {
      setPdfError(check.error);
      setPdfFile(null);
      return;
    }
    setPdfError("");
    setFormError("");
    setPdfFile(picked);
    if (!newTitle.trim()) {
      setNewTitle(stripPdfExtension(picked.name));
    }
  };

  const applyMarkingPreset = (preset) => {
    setPositiveMarks(preset.positiveMarks);
    setNegativeMarkingEnabled(preset.negativeMarkingEnabled);
    setNegativeMarks(preset.negativeMarks);
  };

  const handleLaunchCustom = async (e) => {
    e.preventDefault();
    setFormError("");

    const safeCount = Math.max(1, Math.min(30, Number(questionCount) || 5));

    if (sourceType === "Topic" && (topicInput.trim().length < 2 && newTitle.trim().length < 2)) {
      setFormError("Enter a topic or quiz title (at least 2 characters).");
      return;
    }
    if (sourceType === "PDF" && !pdfFile) {
      setFormError("Please upload a PDF file first.");
      return;
    }
    if (sourceType === "YouTube" && !extractYouTubeId(youtubeUrl)) {
      setFormError("Please enter a valid YouTube video URL.");
      return;
    }
    if (sourceType === "Audio Rec" && !audioFile) {
      setFormError("Please record or upload an audio file first.");
      return;
    }
    if (sourceType === "Paste" && pasteText.trim().length < 20) {
      setFormError("Please paste at least 20 characters of study material.");
      return;
    }
    if (sourceType === "Note" && !selectedNoteId) {
      setFormError("Please select one of your existing StudeQ Notes.");
      return;
    }

    setGenerating(true);
    try {
      const quiz = await addCustomQuiz({
        title: newTitle.trim() || (sourceType === "Topic" ? topicInput.trim() : ""),
        sourceType,
        topic: topicInput.trim() || newTitle.trim(),
        rawText: pasteText.trim(),
        sourceUrl: youtubeUrl.trim(),
        noteId: selectedNoteId,
        file: sourceType === "PDF" ? pdfFile : sourceType === "Audio Rec" ? audioFile : null,
        course: activeCourse,
        questionCount: safeCount,
        difficulty: bloomLevel,
        timerMode,
        durationMinutes: Math.max(1, Number(durationMinutes || 10)),
        secondsPerQuestion: Math.max(15, Number(secondsPerQuestion || 60)),
        positiveMarks: Math.max(0.5, Number(positiveMarks || 1)),
        negativeMarkingEnabled,
        negativeMarks: negativeMarkingEnabled ? Math.max(0, Number(negativeMarks || 0)) : 0,
      });

      if (quiz?.id) {
        setNewTitle("");
        setTopicInput("");
        setPdfFile(null);
        setYoutubeUrl("");
        setAudioFile(null);
        setPasteText("");
        navigate(`/quizzes/${quiz.id}/run`);
      }
    } finally {
      setGenerating(false);
    }
  };

  /* 5A: Multi-Source Quiz Configurator & Library */
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Adaptive <span className="italic text-[#7c3aed]">Quizzes &amp; Simulator</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Build timed exams from topics, PDFs, YouTube lectures, audio, pasted notes, or your StudeQ library.
          </p>
        </div>
      </div>

      {/* Multi-Source Quiz Builder */}
      <form onSubmit={handleLaunchCustom} className="card-paper p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#7c3aed]" />
            {isConfigurator ? "Configure New Adaptive Quiz" : "Create Timed Exam"}
          </h2>

          {/* Source Selector Tabs */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Quiz source type">
            {SOURCE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = sourceType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSourceType(tab.id);
                    setFormError("");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                    active
                      ? "bg-[#efe9fd] border-[#7c3aed] text-[#5b21b6]"
                      : "bg-[#fbfaf6] border-[#e9e4d9] text-[#686274] hover:text-[#1c1926]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Title + Source Input */}
        <div className="space-y-3">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => {
              setNewTitle(e.target.value);
              if (formError) setFormError("");
            }}
            placeholder="Custom quiz title (optional — auto-named from source)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />

          {sourceType === "Topic" && (
            <input
              type="text"
              value={topicInput}
              onChange={(e) => {
                setTopicInput(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="Enter topic or syllabus chapter (e.g., SN1 vs SN2 Reaction Kinetics, Cell Cycle Checkpoints)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
            />
          )}

          {sourceType === "PDF" && (
            <PdfDropzone
              file={pdfFile}
              onFileSelect={handleSelectPdf}
              onFileRemove={() => {
                setPdfFile(null);
                setPdfError("");
              }}
              error={pdfError}
              compact
              inputId="quiz-pdf-input"
            />
          )}

          {sourceType === "YouTube" && (
            <YouTubeCaptureInput
              value={youtubeUrl}
              onChange={(val) => {
                setYoutubeUrl(val);
                if (formError) setFormError("");
              }}
              disabled={generating}
              compact
            />
          )}

          {sourceType === "Audio Rec" && (
            <AudioRecCaptureInput
              file={audioFile}
              onFileSelect={(f) => {
                setAudioFile(f);
                if (formError) setFormError("");
              }}
              disabled={generating}
              compact
            />
          )}

          {sourceType === "Paste" && (
            <PasteCaptureInput
              value={pasteText}
              onChange={(val) => {
                setPasteText(val);
                if (formError) setFormError("");
              }}
              disabled={generating}
              compact
            />
          )}

          {sourceType === "Note" && (
            <div className="space-y-2">
              {(store.notes || []).length === 0 ? (
                <p className="text-xs text-[#686274] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl p-3.5">
                  You don&apos;t have any StudeQ Notes yet. Synthesize a note on the Dashboard or pick another source tab above.
                </p>
              ) : (
                <select
                  aria-label="Select existing StudeQ Note"
                  value={selectedNoteId}
                  onChange={(e) => {
                    setSelectedNoteId(e.target.value);
                    if (formError) setFormError("");
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
                >
                  <option value="">Choose a note from your workspace...</option>
                  {(store.notes || []).map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title} ({n.course})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        {/* Exam Format: Questions, Bloom, Timer, Marking Scheme */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-3 border-t border-[#e9e4d9]">
          {/* Question Count & Bloom */}
          <div className="space-y-2.5">
            <label className="text-xs font-code-mono font-semibold text-[#686274] uppercase block">
              Questions &amp; Rigor
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUESTION_COUNT_PRESETS.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    setQuestionCount(cnt);
                    if (timerMode === "total") setDurationMinutes(Math.max(5, cnt * 2));
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-code-mono font-semibold border ${
                    questionCount === cnt
                      ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                      : "bg-[#fbfaf6] text-[#3e3a47] border-[#e9e4d9]"
                  }`}
                >
                  {cnt}Q
                </button>
              ))}
              <input
                type="number"
                aria-label="Custom question count"
                min={1}
                max={30}
                value={questionCount}
                onChange={(e) => setQuestionCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                className="w-16 px-2 py-1 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono text-center"
              />
            </div>

            <select
              aria-label="Bloom Taxonomy Level"
              value={bloomLevel}
              onChange={(e) => setBloomLevel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
            >
              <option value="Remember">Bloom: Remember</option>
              <option value="Understand">Bloom: Understand</option>
              <option value="Apply">Bloom: Apply</option>
              <option value="Analyze">Bloom: Analyze</option>
            </select>
          </div>

          {/* Timer Controls */}
          <div className="space-y-2.5">
            <label className="text-xs font-code-mono font-semibold text-[#686274] uppercase block">
              Timer Control
            </label>
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: "total", label: "Total" },
                { id: "per_question", label: "Per Q" },
                { id: "untimed", label: "Untimed" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTimerMode(m.id)}
                  className={`py-1.5 rounded-lg text-xs font-semibold border ${
                    timerMode === m.id
                      ? "bg-[#efe9fd] border-[#7c3aed] text-[#5b21b6]"
                      : "bg-[#fbfaf6] border-[#e9e4d9] text-[#686274]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {timerMode === "total" && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  aria-label="Total exam duration in minutes"
                  min={1}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 px-2.5 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
                />
                <span className="text-xs text-[#686274]">minutes (auto-submits at 00:00)</span>
              </div>
            )}

            {timerMode === "per_question" && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  aria-label="Seconds per question"
                  min={15}
                  max={300}
                  value={secondsPerQuestion}
                  onChange={(e) => setSecondsPerQuestion(Math.max(15, Number(e.target.value) || 15))}
                  className="w-20 px-2.5 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
                />
                <span className="text-xs text-[#686274]">seconds / question</span>
              </div>
            )}

            {timerMode === "untimed" && (
              <p className="text-xs text-[#686274]">
                No countdown cutoff — elapsed time is still tracked for coaching.
              </p>
            )}
          </div>

          {/* Marking Scheme & Negative Marking */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-code-mono font-semibold text-[#686274] uppercase">
                Marking Scheme
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1c1926] cursor-pointer">
                <input
                  type="checkbox"
                  checked={negativeMarkingEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setNegativeMarkingEnabled(checked);
                    if (checked && Number(negativeMarks) === 0) setNegativeMarks(0.25);
                  }}
                  className="accent-[#7c3aed]"
                />
                Negative Marking
              </label>
            </div>

            <div className="flex flex-wrap gap-1">
              {MARKING_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyMarkingPreset(preset)}
                  className="px-2 py-1 rounded-lg bg-[#fbfaf6] hover:bg-[#efe9fd] border border-[#e9e4d9] text-[11px] font-code-mono text-[#3e3a47]"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1 text-[#059669] font-code-mono">
                +
                <input
                  type="number"
                  aria-label="Positive marks per correct answer"
                  step="0.5"
                  min={0.5}
                  max={20}
                  value={positiveMarks}
                  onChange={(e) => setPositiveMarks(Math.max(0.5, Number(e.target.value) || 1))}
                  className="w-16 px-2 py-1 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-[#1c1926]"
                />
              </label>
              <label className="flex items-center gap-1 text-rose-700 font-code-mono">
                -
                <input
                  type="number"
                  aria-label="Negative marks per wrong answer"
                  step="0.25"
                  min={0}
                  max={10}
                  disabled={!negativeMarkingEnabled}
                  value={negativeMarkingEnabled ? negativeMarks : 0}
                  onChange={(e) => setNegativeMarks(Math.max(0, Number(e.target.value) || 0))}
                  className="w-16 px-2 py-1 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-[#1c1926] disabled:opacity-45"
                />
              </label>
              <span className="text-[11px] text-[#686274]">Skipped = 0</span>
            </div>
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={generating}
            className="btn-violet px-6 py-2.5 text-xs inline-flex items-center gap-2 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating Quiz...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Generate &amp; Launch Exam
              </>
            )}
          </button>
        </div>
      </form>

      {/* Library Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#e9e4d9] bg-[#f3efe6] p-1">
          {[
            { id: "all", label: `All (${courseQuizzes.length})` },
            { id: "unattempted", label: `Unattempted (${unattemptedCountTotal})` },
            { id: "attempted", label: `Attempted (${attemptedCountTotal})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? "bg-[#ffffff] text-[#5b21b6] border border-[#d9ccf8]"
                  : "text-[#686274] hover:text-[#1c1926]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quiz Cards */}
      {filteredQuizzes.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-2">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">
            {courseQuizzes.length === 0
              ? "No quizzes yet"
              : `No ${statusFilter} quizzes in this course`}
          </p>
          <p className="text-xs text-[#686274]">
            Choose a source above and click &ldquo;Generate &amp; Launch Exam&rdquo; to create your first timed quiz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredQuizzes.map((quiz) => {
            const isAttempted =
              quiz.attemptStatus === "attempted" ||
              (quiz.attemptCount || 0) > 0 ||
              quiz.lastScore !== null;

            return (
              <div key={quiz.id} className="card-paper p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669] font-semibold">
                        {quiz.course}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-code-mono font-medium">
                        {quiz.sourceType || "Topic"}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-code-mono font-semibold ${
                        isAttempted
                          ? "bg-[#ecfdf5] text-[#059669]"
                          : "bg-[#fffbeb] text-[#d97706]"
                      }`}
                    >
                      {isAttempted ? "Attempted" : "Unattempted"}
                    </span>
                  </div>

                  <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                    {quiz.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-code-mono text-[#686274]">
                    <span>{quiz.questions?.length || 0} Qs</span>
                    <span>·</span>
                    <span>{formatTimerBadge(quiz)}</span>
                    <span>·</span>
                    <span>{formatMarkingBadge(quiz.markingScheme)}</span>
                  </div>

                  {isAttempted && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#1c1926] bg-[#fbfaf6] border border-[#e9e4d9] rounded-xl px-3 py-2">
                      <Award className="w-3.5 h-3.5 text-[#7c3aed]" />
                      <span className="font-code-mono">
                        Best: <strong>{quiz.bestScore ?? quiz.lastScore}%</strong> · Last:{" "}
                        <strong>{quiz.lastScore}%</strong> · {quiz.attemptCount || 1} attempt
                        {(quiz.attemptCount || 1) > 1 ? "s" : ""}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#e9e4d9]">
                  <button
                    type="button"
                    onClick={() => navigate(`/quizzes/${quiz.id}/run`)}
                    className="flex-1 btn-violet py-2 px-3 text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    {isAttempted ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reattempt
                      </>
                    ) : (
                      <>
                        <HelpCircle className="w-3.5 h-3.5" />
                        Start Quiz
                      </>
                    )}
                  </button>

                  {isAttempted && (
                    <button
                      type="button"
                      onClick={() => navigate(`/quizzes/${quiz.id}/results`)}
                      className="py-2 px-3 rounded-xl bg-[#f3efe6] hover:bg-[#ebe4d6] text-xs font-semibold text-[#1c1926]"
                    >
                      Results
                    </button>
                  )}

                  {isAttempted && (
                    <button
                      type="button"
                      aria-label={`Reset ${quiz.title} to unattempted`}
                      title="Reset to Unattempted"
                      onClick={() => resetQuizAttempts?.(quiz.id)}
                      className="p-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-[#686274] hover:text-[#d97706] hover:border-[#f5d061]"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={`Delete ${quiz.title}`}
                    title="Delete Quiz"
                    onClick={() => deleteQuiz?.(quiz.id)}
                    className="p-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-[#686274] hover:text-rose-600 hover:border-rose-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
