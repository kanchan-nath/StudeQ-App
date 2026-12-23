import React, { useState, useMemo, useEffect, useCallback } from "react";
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
  Calendar,
  Maximize2,
  Minimize2,
  History,
  RotateCcw,
  ArrowUpDown,
  X,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { transformToBionicReading } from "../../lib/workspaceEngine.js";
import MathText from "../../components/ui/MathText.jsx";
import FolderSidebarStrip from "../../components/workspace/FolderSidebarStrip.jsx";
import NoteActionMenu from "../../components/workspace/NoteActionMenu.jsx";
import CuratedCatalogPanel from "../../components/library/CuratedCatalogPanel.jsx";
import SlideDeckStudioPanel from "../../components/studio/SlideDeckStudioPanel.jsx";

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

const SORT_OPTIONS = [
  { id: "lastAccessedAt", label: "Last accessed" },
  { id: "title", label: "Title" },
  { id: "sourceType", label: "File type" },
  { id: "createdAt", label: "Newest" },
];

export default function NotesStudioPage({ forceView = null }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    setCaptureOpen,
    togglePinNote,
    deleteNote,
    generateNoteMindMap,
    createFolder,
    renameFolder,
    deleteFolder,
    moveNoteToFolder,
    renameNote,
    shareNoteLink,
    openDailyNote,
    fetchNoteVersions,
    restoreNoteVersion,
    createDeck,
  } = useWorkspace();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFolderId, setSelectedFolderId] = useState("all");
  const [sortBy, setSortBy] = useState("lastAccessedAt");
  const [sortDir, setSortDir] = useState("desc");
  const [formatTab, setFormatTab] = useState(
    store.preferences?.preferredFormat || "cornell"
  );
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [focusedReading, setFocusedReading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [shareToast, setShareToast] = useState("");
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [slidesOpen, setSlidesOpen] = useState(false);

  useEffect(() => {
    if (!focusedReading) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setFocusedReading(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusedReading]);

  const filteredNotes = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return (store.notes || [])
      .filter((n) => {
        const courseOk = activeCourse === "All Courses" || n.course === activeCourse;
        const folderOk =
          selectedFolderId === "all"
            ? true
            : selectedFolderId === "unfiled"
            ? !n.folderId
            : String(n.folderId || "") === String(selectedFolderId);
        const queryOk =
          !searchTerm.trim() ||
          `${n.title} ${n.summary} ${n.course} ${n.sourceType || ""}`
            .toLowerCase()
            .includes(searchTerm.toLowerCase());
        return courseOk && folderOk && queryOk;
      })
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
          return a.isPinned ? -1 : 1;
        }
        if (sortBy === "title") {
          return String(a.title || "").localeCompare(String(b.title || "")) * dir;
        }
        if (sortBy === "sourceType") {
          return String(a.sourceType || "Manual").localeCompare(String(b.sourceType || "Manual")) * dir;
        }
        const aTime = new Date(a[sortBy] || a.updatedAtIso || a.createdAt || 0).getTime() || 0;
        const bTime = new Date(b[sortBy] || b.updatedAtIso || b.createdAt || 0).getTime() || 0;
        return (aTime - bTime) * dir;
      });
  }, [store.notes, activeCourse, selectedFolderId, searchTerm, sortBy, sortDir]);

  const currentNote = useMemo(() => {
    if (!id) return filteredNotes[0] || store.notes[0];
    return store.notes.find((n) => n.id === id) || store.notes[0];
  }, [id, filteredNotes, store.notes]);

  const handleOpenDailyNote = useCallback(async () => {
    if (typeof openDailyNote !== "function") return;
    const note = await openDailyNote();
    if (note?.id) {
      navigate(`/notes/${note.id}`);
    }
  }, [openDailyNote, navigate]);

  const handleOpenHistory = useCallback(async () => {
    if (!currentNote) return;
    setHistoryOpen(true);
    setLoadingHistory(true);
    try {
      const list = typeof fetchNoteVersions === "function" ? await fetchNoteVersions(currentNote.id) : currentNote.versions || [];
      setVersions(Array.isArray(list) ? list : []);
    } finally {
      setLoadingHistory(false);
    }
  }, [currentNote, fetchNoteVersions]);

  const handleRestoreVersion = useCallback(
    async (versionIndex) => {
      if (!currentNote || typeof restoreNoteVersion !== "function") return;
      await restoreNoteVersion(currentNote.id, versionIndex);
      const refreshed = typeof fetchNoteVersions === "function" ? await fetchNoteVersions(currentNote.id) : [];
      setVersions(Array.isArray(refreshed) ? refreshed : []);
    },
    [currentNote, restoreNoteVersion, fetchNoteVersions]
  );

  const handleShareNote = useCallback(
    async (noteId) => {
      if (typeof shareNoteLink !== "function") return;
      const res = await shareNoteLink(noteId);
      const token = res?.shareToken || noteId;
      const shareUrl = `${window.location.origin}/notes/${noteId}?share=${token}`;
      try {
        await navigator.clipboard?.writeText(shareUrl);
      } catch {
        // clipboard unavailable in test env
      }
      setShareToast(`Share link copied (${token.slice(0, 8)})`);
      setTimeout(() => setShareToast(""), 3000);
    },
    [shareNoteLink]
  );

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
      <div
        className={
          focusedReading
            ? "fixed inset-0 z-50 overflow-y-auto bg-[#fbfaf6] px-4 py-8 md:px-12"
            : "space-y-6"
        }
      >
        <div className={focusedReading ? "max-w-3xl mx-auto space-y-6" : "space-y-6"}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {!focusedReading && (
                <Link
                  to="/notes"
                  className="p-2 rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6]"
                  aria-label="All Notes"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Link>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-code-mono text-[#686274]">{currentNote.course}</span>
                  {currentNote.isDailyNote && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold">
                      Daily Note {currentNote.dailyDate || ""}
                    </span>
                  )}
                </div>
                <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
                  {currentNote.title}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFocusedReading((v) => !v)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  focusedReading
                    ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                    : "bg-white border-[#e9e4d9] text-[#1c1926] hover:border-[#7c3aed]"
                }`}
              >
                {focusedReading ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5 text-[#7c3aed]" />}
                {focusedReading ? "Exit Focused Reading (Esc)" : "Focused Reading"}
              </button>

              {!focusedReading && (
                <>
                  <button
                    type="button"
                    onClick={handleOpenHistory}
                    className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
                  >
                    <History className="w-3.5 h-3.5 text-[#7c3aed]" />
                    Version History
                  </button>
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
                </>
              )}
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
                        <MathText text={cue} />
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
                        <MathText text={sec.body} />{" "}
                        {sec.highlight && (
                          <span className="highlight-butter font-medium text-[#1c1926]">
                            Key focus: <MathText text={sec.highlight} />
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
                <p className="text-sm text-[#1c1926] mt-1">
                  <MathText text={currentNote.keyTakeaway} />
                </p>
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
                    <p className="text-xs text-[#3e3a47]">
                      <MathText text={sec.body} />
                    </p>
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

        {historyOpen && (
          <div className="fixed inset-0 z-50 bg-[#1c1926]/30 flex justify-end" role="dialog" aria-label="Note Version History">
            <div className="w-full max-w-md bg-[#fbfaf6] h-full border-l border-[#e9e4d9] p-6 overflow-y-auto space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-code-mono uppercase text-[#7c3aed]">Snapshots</span>
                  <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
                    Version History
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Close version history"
                  className="p-2 rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {loadingHistory ? (
                <p className="text-xs text-[#686274]">Loading snapshots...</p>
              ) : versions.length === 0 ? (
                <div className="card-paper p-4 text-xs text-[#686274]">
                  No earlier snapshots saved yet. Future edits to this note will automatically save restore points here.
                </div>
              ) : (
                <ul className="space-y-3">
                  {versions.map((ver, idx) => (
                    <li key={`${ver.savedAt || idx}-${idx}`} className="card-paper p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1c1926]">{ver.title || currentNote.title}</span>
                        <span className="text-[11px] font-code-mono text-[#7c3aed] bg-[#efe9fd] px-2 py-0.5 rounded-full">
                          {ver.reason || "snapshot"}
                        </span>
                      </div>
                      {ver.summary && (
                        <p className="text-xs text-[#686274] line-clamp-2">{ver.summary}</p>
                      )}
                      <div className="flex items-center justify-between pt-2 border-t border-[#e9e4d9]">
                        <span className="text-[11px] font-code-mono text-[#686274]">
                          {ver.savedAt ? new Date(ver.savedAt).toLocaleString() : `Revision #${idx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(idx)}
                          className="px-2.5 py-1 rounded-lg bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#d9ccf8]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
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
            Structured Cornell studios, Bionic reading drafts, daily notes, and visual knowledge graphs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCatalogOpen((v) => !v)}
            className={`px-3.5 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
              catalogOpen
                ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                : "bg-white border-[#e9e4d9] text-[#1c1926] hover:border-[#7c3aed]"
            }`}
          >
            {catalogOpen ? "Hide Catalog" : "Curated Library"}
          </button>
          <button
            type="button"
            onClick={() => setSlidesOpen((v) => !v)}
            className={`px-3.5 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
              slidesOpen
                ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                : "bg-[#efe9fd] border-[#d9ccf8] text-[#5b21b6] hover:border-[#7c3aed]"
            }`}
          >
            {slidesOpen ? "Hide Slides" : "Slide Studio"}
          </button>
          <button
            type="button"
            onClick={handleOpenDailyNote}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-sm font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
          >
            <Calendar className="w-4 h-4 text-[#7c3aed]" />
            Today&apos;s Note
          </button>
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="btn-violet px-4 py-2 text-sm inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Synthesized Note
          </button>
        </div>
      </div>

      {catalogOpen && (
        <CuratedCatalogPanel
          onClonePack={async (pack) => {
            if (typeof createDeck === "function") {
              await createDeck({
                title: pack.title,
                course: pack.subject,
                cards: pack.cards || [],
              });
            }
          }}
        />
      )}

      {slidesOpen && <SlideDeckStudioPanel />}

      {shareToast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-semibold text-[#059669]">
          {shareToast}
        </div>
      )}

      <FolderSidebarStrip
        folders={(store.folders || []).map((f) => ({
          ...f,
          noteCount: (store.notes || []).filter((n) => String(n.folderId || "") === String(f.id)).length,
        }))}
        counts={{
          all: (store.notes || []).length,
          unfiled: (store.notes || []).filter((n) => !n.folderId).length,
        }}
        selectedFolderId={selectedFolderId}
        onSelectFolder={setSelectedFolderId}
        onCreateFolder={createFolder}
        onRenameFolder={(folderId, name) => renameFolder(folderId, { name })}
        onDeleteFolder={deleteFolder}
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-3" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter notes by title or topic..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#e9e4d9] bg-white text-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="notes-sort-select" className="text-xs font-code-mono text-[#686274]">
            Sort:
          </label>
          <select
            id="notes-sort-select"
            aria-label="Sort notes by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs font-semibold text-[#1c1926]"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={`Sort direction ${sortDir}`}
            onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
            className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1 hover:border-[#7c3aed]"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#7c3aed]" />
            {sortDir === "asc" ? "Asc" : "Desc"}
          </button>
        </div>
      </div>

      {filteredNotes.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-3">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">No notes yet</p>
          <p className="text-xs text-[#686274]">
            Synthesize your first Cornell note or open Today&apos;s Note to start capturing ideas.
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
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#eff6ff] text-[#2563eb] font-medium">
                      {note.course}
                    </span>
                    {note.isDailyNote && (
                      <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold text-[10px]">
                        Daily
                      </span>
                    )}
                    {note.isPinned && (
                      <span className="px-2 py-0.5 rounded-full bg-[#fff4cb] text-[#1c1926] font-semibold text-[10px]">
                        Pinned
                      </span>
                    )}
                  </div>
                  <NoteActionMenu
                    note={note}
                    folders={store.folders || []}
                    onTogglePin={togglePinNote}
                    onRename={renameNote}
                    onMove={moveNoteToFolder}
                    onShare={handleShareNote}
                    onDelete={deleteNote}
                  />
                </div>
                <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">{note.title}</h2>
                <p className="text-xs text-[#3e3a47] line-clamp-2">
                  <MathText text={note.summary} />
                </p>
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
