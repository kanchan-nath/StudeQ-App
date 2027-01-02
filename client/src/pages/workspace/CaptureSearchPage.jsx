import { useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Search, Sparkles, ArrowRight } from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { filterUnifiedSearch } from "../../lib/workspaceEngine.js";
import AudioDraftRecoveryPanel from "../../components/workspace/AudioDraftRecoveryPanel.jsx";

const SEARCH_TABS = [
  { id: "all", label: "All", matchType: null },
  { id: "notes", label: "Notes", matchType: "Notes" },
  { id: "flashcards", label: "Flashcards", matchType: "Flashcards" },
  { id: "quizzes", label: "Quizzes", matchType: "Quizzes" },
  { id: "rag", label: "RAG Notebook", matchType: "RAG Notebook" },
];

const resolveTabId = (rawTab) => {
  const normalized = String(rawTab || "").trim().toLowerCase();
  const found = SEARCH_TABS.find((t) => t.id === normalized);
  return found ? found.id : "all";
};

/**
 * 1C Dedicated Route Page (/capture & /search) mirroring Universal Capture & ⌘K Command Palette.
 */
export default function CaptureSearchPage() {
  const { store, activeCourse, synthesizeMaterial } = useWorkspace();
  const navigate = useNavigate();
  const { tab } = useParams();

  const [query, setQuery] = useState("");
  const [tabOverride, setTabOverride] = useState(null);
  const activeTab = tabOverride && tabOverride.param === tab ? tabOverride.id : resolveTabId(tab);
  const setActiveTab = (id) => setTabOverride({ param: tab, id });
  const [quickTopic, setQuickTopic] = useState("");
  const [quickError, setQuickError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const allResults = useMemo(
    () => filterUnifiedSearch(query, store, activeCourse),
    [query, store, activeCourse]
  );

  const results = useMemo(() => {
    const selected = SEARCH_TABS.find((t) => t.id === activeTab);
    if (!selected?.matchType) return allResults;
    return allResults.filter((item) => item.type === selected.matchType);
  }, [allResults, activeTab]);

  const handleQuickSynthesize = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const clean = quickTopic.trim();
    if (clean.length < 3) {
      setQuickError("Please enter at least 3 characters to synthesize a topic.");
      return;
    }
    setQuickError("");
    setSubmitting(true);
    try {
      const out = await synthesizeMaterial({
        sourceType: "Topic",
        title: clean,
        rawText: clean,
        course: activeCourse,
      });
      if (out?.queued) {
        setQuickTopic("");
      } else if (out?.id) {
        setQuickTopic("");
        navigate(`/notes/${out.id}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSynthesizeAudioDraft = async (file, title) => {
    const out = await synthesizeMaterial({
      sourceType: "Audio Rec",
      title: title || "Recovered Lecture Audio",
      file,
      course: activeCourse,
    });
    if (out?.id) navigate(`/notes/${out.id}`);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <span className="text-xs font-code-mono text-[#7c3aed]">1C · UNIVERSAL CAPTURE &amp; SEARCH</span>
        <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
          Search Knowledge or <span className="italic text-[#7c3aed]">Synthesize Anything</span>
        </h1>
      </div>

      <form onSubmit={handleQuickSynthesize} className="card-paper p-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Quick synthesize topic"
            value={quickTopic}
            onChange={(e) => {
              setQuickTopic(e.target.value);
              if (quickError) setQuickError("");
            }}
            placeholder="Type any topic, lecture link, or paste excerpt to synthesize..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926] focus:outline-none focus:border-[#7c3aed]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="btn-violet px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {submitting ? "Synthesizing..." : "Synthesize Now"}
          </button>
        </div>
        {quickError && (
          <p
            role="alert"
            className="text-xs font-medium text-[#b91c1c] bg-[#fef2f2] border border-[#b91c1c]/20 rounded-xl px-3 py-2"
          >
            {quickError}
          </p>
        )}
      </form>

      <AudioDraftRecoveryPanel onSynthesize={handleSynthesizeAudioDraft} />

      <section className="card-paper p-5 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-3" />
          <input
            type="search"
            aria-label="Search workspace modules"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter notes, flashcard decks, RAG PDFs, quizzes..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926] focus:outline-none focus:border-[#7c3aed]"
          />
        </div>

        <div role="tablist" aria-label="Search category filter" className="flex flex-wrap gap-1.5 bg-[#f3efe6] p-1 rounded-xl">
          {SEARCH_TABS.map((t) => {
            const count = t.matchType
              ? allResults.filter((r) => r.type === t.matchType).length
              : allResults.length;
            const selected = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  selected
                    ? "bg-white text-[#1c1926] shadow-xs font-semibold"
                    : "text-[#686274] hover:text-[#1c1926]"
                }`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>

        {results.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-2 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
            <p className="text-sm font-semibold text-[#1c1926]">No matching study modules found</p>
            <p className="text-xs text-[#686274]">
              Try a different search term, switch tabs, or synthesize a new topic above.
            </p>
            {(query || activeTab !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveTab("all");
                }}
                className="mt-1 px-3 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-xs font-semibold text-[#5b21b6] hover:bg-[#efe9fd]/40"
              >
                Reset Search
              </button>
            )}
          </div>
        ) : (
          <div data-testid="search-results" className="divide-y divide-[#e9e4d9]">
            {results.map((item) => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                onClick={() => navigate(item.to)}
                className="w-full py-3 px-2 text-left flex items-center justify-between gap-3 hover:bg-[#fbfaf6] rounded-lg"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1c1926] truncate">{item.title}</p>
                  <p className="text-xs text-[#686274] truncate">{item.course}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-code-mono text-[#7c3aed] shrink-0">
                  {item.type}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
