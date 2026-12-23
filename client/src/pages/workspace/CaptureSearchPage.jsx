import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Sparkles, ArrowRight } from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { filterUnifiedSearch } from "../../lib/workspaceEngine.js";
import AudioDraftRecoveryPanel from "../../components/workspace/AudioDraftRecoveryPanel.jsx";

/**
 * 1C Dedicated Route Page (/capture & /search) mirroring Universal Capture & ⌘K Command Palette.
 */
export default function CaptureSearchPage() {
  const { store, activeCourse, synthesizeMaterial } = useWorkspace();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [quickTopic, setQuickTopic] = useState("");

  const results = useMemo(
    () => filterUnifiedSearch(query, store, activeCourse),
    [query, store, activeCourse]
  );

  const handleQuickSynthesize = async (e) => {
    e.preventDefault();
    if (!quickTopic.trim()) return;
    const out = await synthesizeMaterial({
      sourceType: "Topic",
      title: quickTopic.trim(),
      rawText: quickTopic.trim(),
      course: activeCourse,
    });
    if (out?.id) navigate(`/notes/${out.id}`);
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

      <form onSubmit={handleQuickSynthesize} className="card-paper p-5 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={quickTopic}
          onChange={(e) => setQuickTopic(e.target.value)}
          placeholder="Type any topic, lecture link, or paste excerpt to synthesize..."
          className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
        />
        <button type="submit" className="btn-violet px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5">
          <Sparkles className="w-4 h-4" />
          Synthesize Now
        </button>
      </form>

      <AudioDraftRecoveryPanel onSynthesizeAudio={handleSynthesizeAudioDraft} />

      <section className="card-paper p-5 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter notes, flashcard decks, RAG PDFs, quizzes..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          />
        </div>

        <div className="divide-y divide-[#e9e4d9]">
          {results.map((item) => (
            <button
              key={`${item.type}-${item.id}`}
              type="button"
              onClick={() => navigate(item.to)}
              className="w-full py-3 px-2 text-left flex items-center justify-between gap-3 hover:bg-[#fbfaf6] rounded-lg"
            >
              <div>
                <p className="text-sm font-semibold text-[#1c1926]">{item.title}</p>
                <p className="text-xs text-[#686274]">{item.course}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-code-mono text-[#7c3aed]">
                {item.type}
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
