import { useState, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  HelpCircle,
  Plus,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Sparkles,
  RotateCcw,
  Layers,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { scoreQuizSubmission } from "../../lib/workspaceEngine.js";

/**
 * Unified Batch 5 Module covering:
 * - 5A: Adaptive Quiz Configurator & Directory (/quizzes, /quizzes/new, /quiz*)
 * - 5B: Timed Exam Simulator & Rationale Reveal (/quizzes/:id/run, /quiz/take/:id)
 * - 5C: Quiz Diagnostics & Weakness Remediation (/quizzes/:id/results, /quiz/results/:id)
 */
export default function QuizzesStudioPage({ forceView = null }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    lastQuizResult,
    createQuizAndSubmit,
    addCustomQuiz,
  } = useWorkspace();

  const [newTitle, setNewTitle] = useState("");
  const [bloomLevel, setBloomLevel] = useState("Apply");
  const [questionCount, setQuestionCount] = useState(3);
  const [answers, setAnswers] = useState({});
  const [showRationaleFor, setShowRationaleFor] = useState({});

  const filteredQuizzes = useMemo(
    () =>
      store.quizzes.filter(
        (q) => activeCourse === "All Courses" || q.course === activeCourse
      ),
    [store.quizzes, activeCourse]
  );

  const activeQuiz = useMemo(
    () => store.quizzes.find((q) => q.id === id) || filteredQuizzes[0] || store.quizzes[0],
    [id, filteredQuizzes, store.quizzes]
  );

  const isRunner = forceView === "run";
  const isResults = forceView === "results";
  const isConfigurator = forceView === "create";

  if (isRunner && activeQuiz) {
    const handleSubmitQuiz = (e) => {
      e.preventDefault();
      createQuizAndSubmit(activeQuiz.id, answers);
      navigate(`/quizzes/${activeQuiz.id}/results`);
    };

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/quizzes" className="text-xs font-semibold text-[#686274] hover:text-[#1c1926] inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit Simulator
          </Link>
          <span className="px-3 py-1 rounded-full bg-[#ecfdf5] text-[#059669] text-xs font-code-mono font-semibold">
            {activeQuiz.durationMinutes} min · Exam Mode
          </span>
        </div>

        <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
          {activeQuiz.title}
        </h1>

        <form onSubmit={handleSubmitQuiz} className="space-y-5">
          {activeQuiz.questions.map((q, idx) => {
            const picked = answers[q.id];
            const revealed = Boolean(showRationaleFor[q.id]);
            return (
              <div key={q.id} className="card-paper p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-code-mono font-semibold text-[#7c3aed]">
                    Question {idx + 1} · {q.topic}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-medium">
                    Bloom: {q.bloomLevel}
                  </span>
                </div>

                <p className="font-medium text-[#1c1926] text-base">{q.prompt}</p>

                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = picked === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors ${
                          selected
                            ? "bg-[#efe9fd] border-[#7c3aed] text-[#1c1926] font-semibold"
                            : "bg-[#fbfaf6] border-[#e9e4d9] text-[#3e3a47] hover:border-[#d9ccf8]"
                        }`}
                      >
                        <span className="font-code-mono mr-2 text-xs text-[#686274]">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        {opt}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowRationaleFor((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                    }
                    className="text-xs font-semibold text-[#7c3aed] hover:underline"
                  >
                    {revealed ? "Hide Rationale" : "Check Grounded Rationale"}
                  </button>
                  {q.citation && (
                    <span className="text-[11px] font-code-mono text-[#686274]">{q.citation}</span>
                  )}
                </div>

                {revealed && (
                  <div className="p-3.5 rounded-xl bg-[#fff4cb]/60 border border-[#f5d061] text-xs text-[#1c1926]">
                    <strong>Rationale:</strong> {q.explanation}
                  </div>
                )}
              </div>
            );
          })}

          <button type="submit" className="btn-violet w-full py-3 text-sm">
            Submit Exam &amp; View Diagnostics →
          </button>
        </form>
      </div>
    );
  }

  if (isResults && activeQuiz) {
    const summary =
      lastQuizResult?.quizId === activeQuiz.id
        ? lastQuizResult
        : scoreQuizSubmission(activeQuiz.questions, { [activeQuiz.questions[0]?.id]: activeQuiz.questions[0]?.correctOption });

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="card-paper p-6 md:p-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-code-mono uppercase text-[#059669] font-semibold">
              Quiz Diagnostics Report
            </span>
            <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
              {activeQuiz.title}
            </h1>
            <p className="text-sm text-[#686274]">
              {summary.correctCount} of {summary.totalQuestions} questions answered correctly.
            </p>
          </div>
          <div className="w-24 h-24 rounded-full bg-[#efe9fd] border-4 border-[#7c3aed] flex flex-col items-center justify-center">
            <span className="font-display-serif text-2xl font-bold text-[#1c1926]">
              {summary.percentage}%
            </span>
            <span className="text-[10px] font-code-mono text-[#5b21b6]">SCORE</span>
          </div>
        </div>

        <section className="card-paper p-6 space-y-4">
          <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
            Topic Mastery &amp; Weakness Remediation
          </h2>
          <div className="space-y-3">
            {summary.topicBreakdown.map((t) => (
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

          <div className="flex flex-wrap gap-3 pt-4 border-t border-[#e9e4d9]">
            <button
              type="button"
              onClick={() => navigate("/flashcards")}
              className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Layers className="w-4 h-4" />
              Drill Weak Topics in FSRS
            </button>
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                navigate(`/quizzes/${activeQuiz.id}/run`);
              }}
              className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake Missed Questions
            </button>
          </div>
        </section>

        <section className="space-y-3">
          {summary.results.map((r, idx) => (
            <div key={r.questionId} className="card-paper p-4 flex items-start gap-3">
              {r.isCorrect ? (
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-[#1c1926]">
                  Q{idx + 1} · {r.topic} ({r.bloomLevel})
                </p>
                <p className="text-[#3e3a47]">{r.explanation}</p>
              </div>
            </div>
          ))}
        </section>
      </div>
    );
  }

  const handleLaunchCustom = async (e) => {
    e.preventDefault();
    const quiz = await addCustomQuiz({
      title: newTitle.trim() || "Adaptive Bloom Practice Set",
      topic: newTitle.trim() || "Core Concepts",
      course: activeCourse,
      questionCount,
      difficulty: bloomLevel,
    });
    if (quiz?.id) {
      setNewTitle("");
      navigate(`/quizzes/${quiz.id}/run`);
    }
  };

  /* 5A: Adaptive Quiz Configurator & Library */
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Adaptive <span className="italic text-[#7c3aed]">Quizzes &amp; Simulator</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Configure Bloom-leveled exams grounded strictly in your indexed coursework.
          </p>
        </div>
      </div>

      <form onSubmit={handleLaunchCustom} className="card-paper p-5 space-y-4">
        <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#7c3aed]" />
          {isConfigurator ? "Configure New Adaptive Quiz" : "Quick Quiz Configurator"}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Quiz title (e.g., Ch.7 Elimination Mock)..."
            className="px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          />
          <select
            aria-label="Bloom Taxonomy Level"
            value={bloomLevel}
            onChange={(e) => setBloomLevel(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          >
            <option value="Remember">Bloom: Remember</option>
            <option value="Understand">Bloom: Understand</option>
            <option value="Apply">Bloom: Apply</option>
            <option value="Analyze">Bloom: Analyze</option>
          </select>
          <div className="flex gap-2">
            <select
              aria-label="Question Count"
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
            >
              <option value={2}>2 Questions</option>
              <option value={3}>3 Questions</option>
              <option value={5}>5 Questions</option>
            </select>
            <button type="submit" className="btn-violet flex-1 px-4 py-2 text-xs inline-flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Launch Exam
            </button>
          </div>
        </div>
      </form>

      {filteredQuizzes.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-2">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">No quizzes yet</p>
          <p className="text-xs text-[#686274]">
            Enter a topic above and click &ldquo;Launch Exam&rdquo; to generate an adaptive Bloom-leveled quiz from the server.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredQuizzes.map((quiz) => (
            <div key={quiz.id} className="card-paper p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669] font-semibold">
                    {quiz.course}
                  </span>
                  <span className="font-code-mono text-[#686274]">
                    {quiz.questions.length} Qs · {quiz.lastScore !== null ? `${quiz.lastScore}% best` : "New"}
                  </span>
                </div>
                <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                  {quiz.title}
                </h3>
              </div>
              <div className="flex gap-2 pt-3 border-t border-[#e9e4d9]">
                <button
                  type="button"
                  onClick={() => navigate(`/quizzes/${quiz.id}/run`)}
                  className="flex-1 btn-violet py-2 px-3 text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Start Simulator
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/quizzes/${quiz.id}/results`)}
                  className="py-2 px-3 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926]"
                >
                  Diagnostics
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
