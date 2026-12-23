import { useState, useEffect, useMemo } from "react";
import { Timer, CheckCircle2, X } from "lucide-react";
import {
  buildKnowledgeCheckQuestions,
  scoreKnowledgeCheck,
} from "../../lib/studyPlanModes.js";

export default function KnowledgeCheckModal({
  open,
  onClose,
  tasks = [],
  decks = [],
  onComplete,
}) {
  const questions = useMemo(() => buildKnowledgeCheckQuestions(tasks, decks), [tasks, decks]);
  const [secondsLeft, setSecondsLeft] = useState(180);
  const [ratings, setRatings] = useState({});
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    if (!open || summary) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [open, summary]);

  if (!open) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const handleSubmit = () => {
    const res = scoreKnowledgeCheck(questions, ratings);
    setSummary(res);
    onComplete?.(res);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3-Minute Knowledge Check"
      className="fixed inset-0 z-50 bg-[#1c1926]/45 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#e9e4d9] rounded-2xl max-w-xl w-full p-6 space-y-4 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-code-mono uppercase text-[#7c3aed]">
              RAPID DIAGNOSTIC
            </span>
            <h3 className="font-display-serif text-xl font-semibold text-[#1c1926]">
              3-Minute Knowledge Check
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#efe9fd] text-[#5b21b6] text-xs font-code-mono font-semibold inline-flex items-center gap-1">
              <Timer className="w-3.5 h-3.5" />
              {mins}:{secs}
            </span>
            <button type="button" aria-label="Close knowledge check" onClick={onClose}>
              <X className="w-4 h-4 text-[#686274]" />
            </button>
          </div>
        </div>

        {summary ? (
          <div className="p-5 rounded-xl bg-[#ecfdf5] border border-emerald-200 space-y-3 text-center">
            <CheckCircle2 className="w-10 h-10 text-[#059669] mx-auto" />
            <p className="font-display-serif text-2xl font-bold text-[#1c1926]">
              Baseline Mastery: {summary.masteryPct}%
            </p>
            <p className="text-xs text-[#3e3a47]">
              Recommended Study Plan Mode:{" "}
              <strong className="uppercase text-[#5b21b6]">{summary.recommendedMode}</strong>
            </p>
            <button type="button" onClick={onClose} className="btn-violet px-5 py-2 text-xs">
              Apply &amp; Return to Plan
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[#686274]">
              Rate your instant recall confidence on each checkpoint to calibrate your Mastery % and study mode.
            </p>
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className="p-3.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-2"
              >
                <p className="text-[11px] font-code-mono text-[#7c3aed]">
                  Q{idx + 1} · {q.topic}
                </p>
                <p className="text-sm font-medium text-[#1c1926]">{q.prompt}</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "confident", label: "Know It (100%)" },
                    { id: "partial", label: "Partially (65%)" },
                    { id: "unsure", label: "Need Review (25%)" },
                  ].map((opt) => {
                    const active = ratings[q.id] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRatings((r) => ({ ...r, [q.id]: opt.id }))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          active
                            ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                            : "bg-white text-[#3e3a47] border-[#e9e4d9]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="button" onClick={handleSubmit} className="btn-violet px-4 py-2 text-xs">
                Calculate Mastery %
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
