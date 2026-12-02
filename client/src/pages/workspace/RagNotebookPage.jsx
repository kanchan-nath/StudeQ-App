import { useState, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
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
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { formatTimerSeconds } from "../../lib/workspaceEngine.js";

/**
 * Unified Batch 3 Module covering:
 * - 3A: RAG Notebook Directory (/rag, /notebook)
 * - 3B: Active Split-Screen Cited RAG Studio (/rag/:id)
 * - 3C: Dual-Host AI Study Podcast Studio (/podcasts, /podcasts/:id)
 */
export default function RagNotebookPage({ forceMode = null }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { store, activeCourse, sendRagPrompt, setCaptureOpen } = useWorkspace();

  const [activePage, setActivePage] = useState(14);
  const [mobileSplitTab, setMobileSplitTab] = useState("chat");
  const [question, setQuestion] = useState("");
  const [podPlaying, setPodPlaying] = useState(false);
  const [podSpeed, setPodSpeed] = useState("1x");
  const [podTimeSec, setPodTimeSec] = useState(12);
  const [hostQuestion, setHostQuestion] = useState("");
  const [hostReply, setHostReply] = useState("");

  const filteredDocs = useMemo(() => {
    return store.ragDocs.filter(
      (d) => activeCourse === "All Courses" || d.course === activeCourse
    );
  }, [store.ragDocs, activeCourse]);

  const currentDoc = useMemo(() => {
    if (!id) return filteredDocs[0] || store.ragDocs[0];
    return store.ragDocs.find((d) => d.id === id) || store.ragDocs[0];
  }, [id, filteredDocs, store.ragDocs]);

  const currentPodcast = useMemo(() => {
    return store.podcasts.find((p) => p.id === id) || store.podcasts[0];
  }, [id, store.podcasts]);

  const isPodcastView = forceMode === "podcast";
  const isDetailView = forceMode === "detail" || (Boolean(id) && !isPodcastView);

  if (isPodcastView && currentPodcast) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/rag" className="p-2 rounded-xl bg-white border border-[#e9e4d9]">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <span className="text-xs font-code-mono text-[#7c3aed]">DUAL-HOST AI PODCAST STUDIO</span>
              <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
                {currentPodcast.title}
              </h1>
            </div>
          </div>
          <Link to="/rag" className="px-3.5 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold">
            View Grounded PDFs →
          </Link>
        </div>

        <div className="card-paper p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#686274]">Hosts: {currentPodcast.hosts.join(" & ")}</p>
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

          {/* Animated CSS Audio Waveform Visualizer */}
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

          {/* Interactive Timestamp Script */}
          <div className="space-y-3">
            <h2 className="text-xs font-code-mono uppercase tracking-wider text-[#686274]">
              Synchronized Citation Transcript
            </h2>
            {currentPodcast.transcript.map((line, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPodTimeSec(line.timeSec)}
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
                    setActivePage(line.citationPage);
                    navigate(`/rag/${store.ragDocs[0]?.id || "rag-chem-ch7"}`);
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-[#fff4cb] text-xs font-code-mono font-semibold text-[#1c1926]"
                >
                  [p. {line.citationPage}]
                </button>
              </div>
            ))}
          </div>

          {/* Interrupt & Ask Live Host */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!hostQuestion.trim()) return;
              setHostReply(
                `Maya: Great interrupt — for "${hostQuestion.trim()}", polar aprotic solvents leave anions unsolvated so SN2 barrier drops significantly [p. 19].`
              );
              setHostQuestion("");
            }}
            className="pt-2 border-t border-[#e9e4d9] space-y-2"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={hostQuestion}
                onChange={(e) => setHostQuestion(e.target.value)}
                placeholder="Interrupt hosts with a live follow-up question..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <button type="submit" className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5" />
                Ask Host
              </button>
            </div>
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

  if (isDetailView && currentDoc) {
    const pages = Object.entries(currentDoc.pageExcerpts || {});
    const handleAsk = (e) => {
      e.preventDefault();
      if (!question.trim()) return;
      sendRagPrompt(currentDoc.id, question);
      setQuestion("");
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/rag" className="p-2 rounded-xl bg-white border border-[#e9e4d9]">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <span className="text-xs font-code-mono text-[#d97706]">
                {currentDoc.pages} PAGES · {currentDoc.vectors} VECTORS
              </span>
              <h1 className="font-display-serif text-xl md:text-2xl font-semibold text-[#1c1926] truncate max-w-[260px] sm:max-w-lg">
                {currentDoc.title}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(`/podcasts/${store.podcasts[0]?.id || "pod-chem-sn2"}`)}
            className="px-3.5 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Headphones className="w-4 h-4" />
            Audio Overview
          </button>
        </div>

        {/* Mobile Split Switcher */}
        <div className="lg:hidden grid grid-cols-2 bg-[#f3efe6] p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setMobileSplitTab("chat")}
            className={`py-1.5 rounded-lg text-xs font-semibold ${
              mobileSplitTab === "chat" ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
            }`}
          >
            Cited Q&amp;A Chat
          </button>
          <button
            type="button"
            onClick={() => setMobileSplitTab("source")}
            className={`py-1.5 rounded-lg text-xs font-semibold ${
              mobileSplitTab === "source" ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
            }`}
          >
            Source PDF (p. {activePage})
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* PDF Passage Source Pane */}
          <section
            aria-label="Indexed PDF Source Passage"
            className={`lg:col-span-6 card-paper p-5 space-y-4 ${
              mobileSplitTab === "source" ? "block" : "hidden lg:block"
            }`}
          >
            <div className="flex items-center justify-between border-b border-[#e9e4d9] pb-3">
              <span className="text-xs font-code-mono font-semibold text-[#1c1926] inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#d97706]" />
                Viewing Cited Page [p. {activePage}]
              </span>
              <div className="flex gap-1.5">
                {pages.map(([pNum]) => (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => setActivePage(Number(pNum))}
                    className={`px-2 py-0.5 rounded-md text-xs font-code-mono ${
                      Number(pNum) === activePage
                        ? "bg-[#7c3aed] text-white"
                        : "bg-[#f3efe6] text-[#3e3a47]"
                    }`}
                  >
                    p.{pNum}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {pages.map(([pNum, text]) => {
                const isSelected = Number(pNum) === activePage;
                return (
                  <div
                    key={pNum}
                    className={`p-4 rounded-xl border transition-colors ${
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
          </section>

          {/* Grounded AI Chat Pane */}
          <section
            aria-label="Grounded RAG Chat"
            className={`lg:col-span-6 card-paper p-5 flex flex-col justify-between min-h-[380px] space-y-4 ${
              mobileSplitTab === "chat" ? "flex" : "hidden lg:flex"
            }`}
          >
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {(currentDoc.messages || []).map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3.5 rounded-xl text-sm ${
                    msg.role === "user"
                      ? "bg-[#7c3aed] text-white ml-8"
                      : "bg-[#fbfaf6] border border-[#e9e4d9] text-[#1c1926] mr-4"
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.citations?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {msg.citations.map((pg) => (
                        <button
                          key={pg}
                          type="button"
                          onClick={() => {
                            setActivePage(pg);
                            setMobileSplitTab("source");
                          }}
                          className="px-2 py-0.5 rounded-full bg-[#fff4cb] border border-[#f5d061] text-[11px] font-code-mono font-semibold text-[#1c1926]"
                        >
                          [p. {pg}]
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAsk} className="flex gap-2 pt-3 border-t border-[#e9e4d9]">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question grounded strictly in this PDF..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <button
                type="submit"
                aria-label="Send RAG query"
                className="btn-violet px-4 py-2.5 text-sm inline-flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </section>
        </div>
      </div>
    );
  }

  /* 3A: RAG Notebook Directory */
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Source-Cited <span className="italic text-[#7c3aed]">RAG Notebooks</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Upload lecture PDFs for verified, page-cited Q&amp;A and dual-host audio overviews.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCaptureOpen(true)}
          className="btn-violet px-4 py-2 text-sm inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Upload PDF Source
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredDocs.map((doc) => (
          <div key={doc.id} className="card-paper p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-[#fffbeb] text-[#d97706] font-semibold">
                  {doc.course}
                </span>
                <span className="font-code-mono text-[#686274]">
                  {doc.pages} pages · {doc.vectors} vectors
                </span>
              </div>
              <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] break-all">
                {doc.title}
              </h2>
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
                onClick={() => navigate("/podcasts")}
                className="py-2 px-3 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Headphones className="w-3.5 h-3.5" />
                Podcast
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
