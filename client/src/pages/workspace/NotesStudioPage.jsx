import React, { useState, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  FileText,
  Network,
  Sparkles,
  Eye,
  Plus,
  Search,
  ZoomIn,
  ZoomOut,
  ArrowLeft,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { transformToBionicReading } from "../../lib/workspaceEngine.js";

function BionicParagraph({ text }) {
  const tokens = useMemo(() => transformToBionicReading(text), [text]);
  return (
    <p className="text-sm leading-relaxed text-[#3e3a47]">
      {tokens.map((tk, i) => (
        <React.Fragment key={i}>
          <strong className="font-bold text-[#1c1926]">{tk.lead}</strong>
          <span>{tk.tail} </span>
        </React.Fragment>
      ))}
    </p>
  );
}

export default function NotesStudioPage({ forceView = null }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { store, activeCourse, setCaptureOpen, togglePinNote, deleteNote, generateNoteMindMap } = useWorkspace();

  const [searchTerm, setSearchTerm] = useState("");
  const [formatTab, setFormatTab] = useState(
    store.preferences?.preferredFormat || "cornell"
  );
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [zoomPct, setZoomPct] = useState(100);

  const filteredNotes = useMemo(() => {
    return store.notes.filter((n) => {
      const courseOk = activeCourse === "All Courses" || n.course === activeCourse;
      const queryOk =
        !searchTerm.trim() ||
        `${n.title} ${n.summary} ${n.course}`.toLowerCase().includes(searchTerm.toLowerCase());
      return courseOk && queryOk;
    });
  }, [store.notes, activeCourse, searchTerm]);

  const currentNote = useMemo(() => {
    if (!id) return filteredNotes[0] || store.notes[0];
    return store.notes.find((n) => n.id === id) || store.notes[0];
  }, [id, filteredNotes, store.notes]);

  const isMindMapView = forceView === "mindmap";
  const isDetailView = forceView === "detail" || Boolean(id && !isMindMapView);

  if (isMindMapView && currentNote) {
    const nodes = currentNote.mindMap?.nodes || [];
    const selectedNode =
      nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null;
    const coords = [
      { x: 130, y: 75 },
      { x: 470, y: 75 },
      { x: 130, y: 245 },
      { x: 470, y: 245 },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={`/notes/${currentNote.id}`}
              className="p-2 rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6]"
              aria-label="Back to Note Studio"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <span className="text-xs font-code-mono text-[#7c3aed]">CONCEPT MIND MAP</span>
              <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926]">
                {currentNote.mindMap?.center || currentNote.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => generateNoteMindMap(currentNote.id)}
              className="px-3 py-1.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold"
            >
              Regenerate Map
            </button>
            <button
              type="button"
              aria-label="Zoom out mind map"
              onClick={() => setZoomPct((z) => Math.max(80, z - 10))}
              className="p-2 rounded-xl bg-white border border-[#e9e4d9]"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-code-mono px-2">{zoomPct}%</span>
            <button
              type="button"
              aria-label="Zoom in mind map"
              onClick={() => setZoomPct((z) => Math.min(130, z + 10))}
              className="p-2 rounded-xl bg-white border border-[#e9e4d9]"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 card-paper p-4 overflow-x-auto">
            <div
              className="transition-transform origin-center"
              style={{ transform: `scale(${zoomPct / 100})` }}
            >
              <svg viewBox="0 0 600 320" className="w-full h-72 md:h-80" aria-label="Concept Mind Map">
                {nodes.map((node, idx) => {
                  const pt = coords[idx % coords.length];
                  return (
                    <line
                      key={`edge-${node.id}`}
                      x1="300"
                      y1="160"
                      x2={pt.x}
                      y2={pt.y}
                      stroke="#d9ccf8"
                      strokeWidth="2.5"
                    />
                  );
                })}

                <rect x="210" y="132" width="180" height="56" rx="14" fill="#7c3aed" />
                <text x="300" y="164" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="600">
                  {(currentNote.mindMap?.center || currentNote.title).slice(0, 24)}
                </text>

                {nodes.map((node, idx) => {
                  const pt = coords[idx % coords.length];
                  const isSelected = selectedNode?.id === node.id;
                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") setSelectedNodeId(node.id);
                      }}
                      className="cursor-pointer"
                    >
                      <rect
                        x={pt.x - 85}
                        y={pt.y - 24}
                        width="170"
                        height="48"
                        rx="12"
                        fill={isSelected ? "#efe9fd" : "#ffffff"}
                        stroke={isSelected ? "#7c3aed" : "#e9e4d9"}
                        strokeWidth={isSelected ? "2.5" : "1.5"}
                      />
                      <text x={pt.x} y={pt.y + 4} textAnchor="middle" fill="#1c1926" fontSize="12" fontWeight="600">
                        {node.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <aside className="lg:col-span-4 card-paper p-5 space-y-4">
            <span className="text-xs font-code-mono uppercase tracking-wider text-[#7c3aed]">
              Node Concept Drawer
            </span>
            {selectedNode ? (
              <>
                <div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#fff4cb] text-[#1c1926] font-medium">
                    {selectedNode.branch}
                  </span>
                  <h2 className="font-display-serif text-xl font-semibold text-[#1c1926] mt-2">
                    {selectedNode.label}
                  </h2>
                </div>
                <p className="text-sm text-[#3e3a47] leading-relaxed">{selectedNode.detail}</p>
                <div className="pt-3 border-t border-[#e9e4d9] flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/notes/${currentNote.id}`)}
                    className="btn-violet py-2 px-4 text-sm"
                  >
                    Open Source Cornell Note
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/quizzes/new")}
                    className="py-2 px-4 rounded-xl bg-[#f3efe6] text-sm font-medium text-[#1c1926]"
                  >
                    Quiz on {selectedNode.label}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#686274]">Tap any concept node to inspect source reasoning.</p>
            )}
          </aside>
        </div>
      </div>
    );
  }

  if (isDetailView && currentNote) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/notes"
              className="p-2 rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6]"
              aria-label="All Notes"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <span className="text-xs font-code-mono text-[#686274]">{currentNote.course}</span>
              <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
                {currentNote.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                if (!currentNote.mindMap?.nodes?.length) {
                  await generateNoteMindMap(currentNote.id);
                }
                navigate(`/notes/${currentNote.id}/mindmap`);
              }}
              className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
            >
              <Network className="w-4 h-4 text-[#7c3aed]" />
              Mind Map View
            </button>
            <button
              type="button"
              onClick={() => navigate("/quizzes/new")}
              className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Convert to Quiz
            </button>
          </div>
        </div>

        <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1" role="tablist">
          {[
            { id: "cornell", label: "Cornell View" },
            { id: "outline", label: "Outline" },
            { id: "bionic", label: "Bionic Reading" },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={formatTab === tab.id}
              type="button"
              onClick={() => setFormatTab(tab.id)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                formatTab === tab.id
                  ? "bg-white text-[#7c3aed] shadow-xs"
                  : "text-[#3e3a47] hover:text-[#1c1926]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {formatTab === "cornell" && (
          <div className="card-paper overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#e9e4d9]">
              <div className="md:col-span-4 p-5 bg-[#fbfaf6] space-y-3">
                <p className="text-xs font-code-mono uppercase tracking-wider text-[#7c3aed] font-semibold">
                  Recall Cues
                </p>
                <ul className="space-y-3">
                  {(currentNote.cues || []).map((cue, idx) => (
                    <li key={idx} className="p-3 rounded-xl bg-white border border-[#e9e4d9] text-xs font-medium text-[#1c1926]">
                      {cue}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="md:col-span-8 p-6 space-y-5">
                {(currentNote.sections || []).map((sec, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                      {sec.heading}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#3e3a47]">
                      {sec.body}{" "}
                      {sec.highlight && (
                        <span className="highlight-butter font-medium text-[#1c1926]">
                          Key focus: {sec.highlight}
                        </span>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-5 bg-[#efe9fd]/45 border-t border-[#d9ccf8]">
              <p className="text-xs font-code-mono uppercase text-[#5b21b6] font-semibold">
                Summary Synthesis
              </p>
              <p className="text-sm text-[#1c1926] mt-1">{currentNote.keyTakeaway}</p>
            </div>
          </div>
        )}

        {formatTab === "outline" && (
          <div className="card-paper p-6 space-y-4">
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Hierarchical Study Outline
            </h2>
            <ul className="space-y-3 list-disc pl-5 text-sm text-[#3e3a47]">
              {(currentNote.sections || []).map((sec, i) => (
                <li key={i} className="space-y-1">
                  <span className="font-semibold text-[#1c1926]">{sec.heading}</span>
                  <p className="text-xs text-[#3e3a47]">{sec.body}</p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {formatTab === "bionic" && (
          <div className="card-paper p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#7c3aed]" />
                Bionic Reading Mode (45% Fixation Anchors)
              </h2>
              <span className="text-xs font-code-mono text-[#059669]">+28% Reading Speed</span>
            </div>
            {(currentNote.sections || []).map((sec, i) => (
              <div key={i} className="space-y-1">
                <h3 className="text-sm font-semibold text-[#7c3aed]">{sec.heading}</h3>
                <BionicParagraph text={sec.body} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Notes &amp; <span className="italic text-[#7c3aed]">Concept Maps</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Structured Cornell studios, Bionic reading drafts, and visual knowledge graphs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCaptureOpen(true)}
          className="btn-violet px-4 py-2 text-sm inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          New Synthesized Note
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-3" />
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Filter notes by title or topic..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#e9e4d9] bg-white text-sm"
        />
      </div>

      {filteredNotes.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-3">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">No notes yet</p>
          <p className="text-xs text-[#686274]">
            Synthesize your first Cornell note or paste lecture material to generate interactive concept maps.
          </p>
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Your First Note
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredNotes.map((note) => (
            <div key={note.id} className="card-paper p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#eff6ff] text-[#2563eb] font-medium">
                    {note.course}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePinNote(note.id)}
                      className="text-[11px] font-code-mono text-[#7c3aed] hover:underline"
                    >
                      {note.isPinned ? "Pinned" : "Pin"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNote(note.id)}
                      className="text-[11px] font-code-mono text-rose-600 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">{note.title}</h2>
                <p className="text-xs text-[#3e3a47] line-clamp-2">{note.summary}</p>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-[#e9e4d9]">
                <button
                  type="button"
                  onClick={() => navigate(`/notes/${note.id}`)}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Open Studio
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!note.mindMap?.nodes?.length) {
                      await generateNoteMindMap(note.id);
                    }
                    navigate(`/notes/${note.id}/mindmap`);
                  }}
                  className="py-2 px-3 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Network className="w-3.5 h-3.5" />
                  Map
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
