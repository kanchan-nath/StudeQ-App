import React, { useState, useMemo, useEffect, useCallback } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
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
  Pencil,
  Share2,
  Download,
  Printer,
  Trash2,
  Layers,
  ChevronDown,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import { transformToBionicSegments } from "../../lib/workspaceEngine.js";
import MathText from "../../components/ui/MathText.jsx";
import UnifiedBrandLogo from "../../components/BrandLogo.jsx";
import FolderSidebarStrip from "../../components/workspace/FolderSidebarStrip.jsx";
import NoteActionMenu from "../../components/workspace/NoteActionMenu.jsx";
import CuratedCatalogPanel from "../../components/library/CuratedCatalogPanel.jsx";
import SlideDeckStudioPanel from "../../components/studio/SlideDeckStudioPanel.jsx";

function BionicParagraph({ text }) {
  const segments = useMemo(() => transformToBionicSegments(text), [text]);
  if (!segments.length) return null;

  return (
    <p className="text-sm leading-relaxed text-[#3e3a47]">
      {segments.map((seg, sIdx) => {
        if (seg.type === "inline-math") {
          return <MathText key={`m-${sIdx}`} text={`$${seg.value}$`} className="mx-0.5" />;
        }
        if (seg.type === "block-math") {
          return <MathText key={`m-${sIdx}`} text={`$$${seg.value}$$`} />;
        }
        return (
          <React.Fragment key={`t-${sIdx}`}>
            {(seg.tokens || []).map((tk, i) => (
              <React.Fragment key={i}>
                <strong className="font-bold text-[#1c1926]">{tk.lead}</strong>
                <span>{tk.tail} </span>
              </React.Fragment>
            ))}
          </React.Fragment>
        );
      })}
    </p>
  );
}

const SORT_OPTIONS = [
  { id: "lastAccessedAt", label: "Last accessed" },
  { id: "title", label: "Title" },
  { id: "sourceType", label: "File type" },
  { id: "createdAt", label: "Newest" },
];

function wrapSvgLabel(text = "", maxChars = 20, maxLines = 2) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return ["Untitled"];
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else if (!current) {
      lines.push(word.slice(0, maxChars - 1) + "…");
    } else {
      lines.push(current);
      current = word;
    }
    if (lines.length === maxLines) {
      current = "";
      break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    const full = words.join(" ");
    if (full.length > joined.length && !lines[maxLines - 1].endsWith("…")) {
      lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(4, maxChars - 1))}…`;
    }
  }
  return lines;
}

function computeMindMapLayout(nodes = []) {
  const count = nodes.length;
  const width = 760;
  const rows = Math.max(2, Math.ceil(Math.max(1, count) / 2));
  const rowGap = 96;
  const height = Math.max(360, rows * rowGap + 120);
  const cx = width / 2;
  const cy = height / 2;

  const leftNodes = [];
  const rightNodes = [];
  nodes.forEach((node, idx) => {
    if (idx % 2 === 0) leftNodes.push({ node, idx });
    else rightNodes.push({ node, idx });
  });

  const positioned = new Array(count);
  const assignColumn = (items, xPos) => {
    const total = items.length;
    if (!total) return;
    const span = Math.max(0, (total - 1) * rowGap);
    const startY = cy - span / 2;
    items.forEach(({ node, idx }, colIdx) => {
      positioned[idx] = {
        node,
        x: xPos,
        y: total === 1 ? cy : startY + colIdx * rowGap,
      };
    });
  };

  assignColumn(leftNodes, 128);
  assignColumn(rightNodes, width - 128);
  return { width, height, cx, cy, positioned };
}

function compileNoteTextForAi(note) {
  if (!note) return "";
  return [
    note.summary,
    note.content,
    ...(note.cues || []).map((c) => `Cue: ${c}`),
    ...(note.sections || []).map((s) => `${s.heading}: ${s.body}`),
    note.keyTakeaway ? `Key Takeaway: ${note.keyTakeaway}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildNoteMarkdown(note) {
  if (!note) return "";
  const lines = [
    `# ${note.title || "Untitled Note"}`,
    "",
    `**Course:** ${note.course || "General"}  `,
    `**Source:** ${note.sourceType || "Manual"}`,
    "",
  ];
  if (note.summary) {
    lines.push("## Summary", "", note.summary, "");
  }
  if (Array.isArray(note.cues) && note.cues.length > 0) {
    lines.push("## Recall Cues", "");
    note.cues.forEach((cue) => lines.push(`- ${cue}`));
    lines.push("");
  }
  if (Array.isArray(note.sections) && note.sections.length > 0) {
    lines.push("## Detailed Notes", "");
    note.sections.forEach((sec) => {
      lines.push(`### ${sec.heading}`, "", sec.body, "");
      if (sec.highlight) {
        lines.push(`> **Key Focus:** ${sec.highlight}`, "");
      }
    });
  }
  if (note.content) {
    lines.push("## Additional Notes", "", note.content, "");
  }
  if (note.keyTakeaway) {
    lines.push("## Summary Synthesis", "", note.keyTakeaway, "");
  }
  return lines.join("\n");
}

function NoteEditorForm({
  mode = "create",
  initialNote = null,
  courses = [],
  folders = [],
  defaultCourse = "General",
  defaultFolderId = null,
  onSubmit,
  cancelTo = "/notes",
}) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(initialNote?.title || "");
  const [course, setCourse] = useState(
    initialNote?.course || (defaultCourse && defaultCourse !== "All Courses" ? defaultCourse : "General")
  );
  const [folderId, setFolderId] = useState(
    initialNote?.folderId
      ? String(initialNote.folderId)
      : defaultFolderId && defaultFolderId !== "all" && defaultFolderId !== "unfiled"
      ? String(defaultFolderId)
      : ""
  );
  const [summary, setSummary] = useState(initialNote?.summary || "");
  const [cues, setCues] = useState(
    Array.isArray(initialNote?.cues) && initialNote.cues.length > 0 ? initialNote.cues : [""]
  );
  const [sections, setSections] = useState(
    Array.isArray(initialNote?.sections) && initialNote.sections.length > 0
      ? initialNote.sections.map((s) => ({
          heading: s.heading || "",
          body: s.body || "",
          highlight: s.highlight || "",
        }))
      : [{ heading: "", body: "", highlight: "" }]
  );
  const [content, setContent] = useState(initialNote?.content || "");
  const [keyTakeaway, setKeyTakeaway] = useState(initialNote?.keyTakeaway || "");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const courseOptions = useMemo(() => {
    const set = new Set(["General", ...(Array.isArray(courses) ? courses : [])]);
    if (course) set.add(course);
    return Array.from(set);
  }, [courses, course]);

  const handleSave = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError("Please enter a note title.");
      return;
    }

    for (let i = 0; i < sections.length; i += 1) {
      const h = sections[i].heading.trim();
      const b = sections[i].body.trim();
      if ((h && !b) || (!h && b)) {
        setFormError(`Section #${i + 1} needs both a heading and body text (or leave both blank).`);
        return;
      }
    }

    setFormError("");
    setSaving(true);
    try {
      const payload = {
        title: cleanTitle,
        course: course.trim() || "General",
        folderId: folderId || null,
        summary: summary.trim(),
        content: content.trim(),
        cues: cues.map((c) => c.trim()).filter(Boolean),
        sections: sections
          .map((s) => ({
            heading: s.heading.trim(),
            body: s.body.trim(),
            highlight: s.highlight.trim(),
          }))
          .filter((s) => s.heading && s.body),
        keyTakeaway: keyTakeaway.trim(),
      };
      const res = await onSubmit(payload);
      if (res?.ok === false) {
        setFormError(res.error || "Could not save note. Please try again.");
      }
    } catch (err) {
      setFormError(err?.message || "Could not save note. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={cancelTo}
            aria-label="Back"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <span className="block text-xs font-code-mono text-[#7c3aed]">
              {mode === "edit" ? "EDIT NOTE STUDIO" : "MANUAL NOTE CREATOR"}
            </span>
            <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
              {mode === "edit" ? "Edit Cornell Note" : "Create New Note"}
            </h1>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="card-paper p-5 sm:p-6 space-y-5" noValidate>
        {formError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6 space-y-1.5">
            <label htmlFor="note-title-input" className="block text-xs font-code-mono uppercase text-[#686274] font-semibold">
              Note Title *
            </label>
            <input
              id="note-title-input"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="e.g., Enzyme Kinetics & Lineweaver-Burk Plots"
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="note-course-input" className="block text-xs font-code-mono uppercase text-[#686274] font-semibold">
              Course
            </label>
            <input
              id="note-course-input"
              type="text"
              maxLength={80}
              list="note-course-options"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder="General"
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
            />
            <datalist id="note-course-options">
              {courseOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="note-folder-select" className="block text-xs font-code-mono uppercase text-[#686274] font-semibold">
              Folder
            </label>
            <select
              id="note-folder-select"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
            >
              <option value="">Unfiled</option>
              {folders.map((f) => {
                const fid = String(f.id || f._id);
                return (
                  <option key={fid} value={fid}>
                    {f.name}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="note-summary-input" className="block text-xs font-code-mono uppercase text-[#686274] font-semibold">
            Summary Overview
          </label>
          <textarea
            id="note-summary-input"
            rows={2}
            maxLength={1000}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Concise overview of what this note covers (supports inline $LaTeX$ math)..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
          />
        </div>

        {/* Cornell Recall Cues */}
        <div className="space-y-2.5 pt-2 border-t border-[#e9e4d9]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display-serif text-base font-semibold text-[#1c1926]">
                Recall Cues
              </h2>
              <p className="text-xs text-[#686274]">
                Left-column active recall prompts and exam questions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCues((prev) => [...prev, ""])}
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#e4d7fb]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Cue
            </button>
          </div>

          <div className="space-y-2">
            {cues.map((cue, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={cue}
                  aria-label={`Recall cue ${idx + 1}`}
                  onChange={(e) =>
                    setCues((prev) => prev.map((c, i) => (i === idx ? e.target.value : c)))
                  }
                  placeholder={`Cue question #${idx + 1}...`}
                  className="flex-1 min-h-[38px] px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
                />
                {cues.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove recall cue ${idx + 1}`}
                    onClick={() => setCues((prev) => prev.filter((_, i) => i !== idx))}
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl border border-[#e9e4d9] bg-white text-[#686274] hover:text-rose-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Cornell Structured Sections */}
        <div className="space-y-3 pt-2 border-t border-[#e9e4d9]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display-serif text-base font-semibold text-[#1c1926]">
                Cornell Sections
              </h2>
              <p className="text-xs text-[#686274]">
                Structured topic headings, detailed explanations, and butter-highlighted key phrases.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setSections((prev) => [...prev, { heading: "", body: "", highlight: "" }])
              }
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#e4d7fb]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Section
            </button>
          </div>

          <div className="space-y-3">
            {sections.map((sec, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-code-mono uppercase text-[#7c3aed] font-semibold">
                    Section {idx + 1}
                  </span>
                  {sections.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove section ${idx + 1}`}
                      onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                      className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg text-[#686274] hover:text-rose-600 hover:bg-white"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  value={sec.heading}
                  aria-label={`Section ${idx + 1} heading`}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSections((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, heading: val } : s))
                    );
                    if (formError) setFormError("");
                  }}
                  placeholder="Section heading..."
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-sm font-medium text-[#1c1926]"
                />
                <textarea
                  rows={3}
                  value={sec.body}
                  aria-label={`Section ${idx + 1} body`}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSections((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, body: val } : s))
                    );
                    if (formError) setFormError("");
                  }}
                  placeholder="Detailed notes, mechanisms, or derivations (supports $...$ math)..."
                  className="w-full px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs text-[#1c1926]"
                />
                <input
                  type="text"
                  value={sec.highlight}
                  aria-label={`Section ${idx + 1} key focus highlight`}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSections((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, highlight: val } : s))
                    );
                  }}
                  placeholder="Optional butter highlight (key formula or exam rule)..."
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fff4cb]/35 text-xs text-[#1c1926]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#e9e4d9]">
          <div className="space-y-1.5">
            <label htmlFor="note-takeaway-input" className="block text-xs font-code-mono uppercase text-[#5b21b6] font-semibold">
              Summary Synthesis (Key Takeaway)
            </label>
            <textarea
              id="note-takeaway-input"
              rows={3}
              value={keyTakeaway}
              onChange={(e) => setKeyTakeaway(e.target.value)}
              placeholder="One crisp bottom-line takeaway for rapid review..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d9ccf8] bg-[#efe9fd]/30 text-sm text-[#1c1926]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="note-content-input" className="block text-xs font-code-mono uppercase text-[#686274] font-semibold">
              Additional Freeform Notes (Optional)
            </label>
            <textarea
              id="note-content-input"
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Freeform markdown, examples, or extra lecture notes..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm text-[#1c1926]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#e9e4d9]">
          <p className="text-xs text-[#686274]">
            {mode === "edit"
              ? "Saving edits automatically records a restore point in Version History."
              : "Manual notes appear immediately in your Notes directory."}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(cancelTo)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs font-semibold text-[#3e3a47] hover:bg-[#f3efe6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-violet min-h-[40px] px-5 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : mode === "edit"
                ? "Save Changes"
                : "Create Note"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function SharedPublicNoteViewer({ token, fetchSharedNote }) {
  const [result, setResult] = useState({ token: null, note: null, error: "" });
  const [tab, setTab] = useState("cornell");

  useEffect(() => {
    let active = true;
    Promise.resolve(
      typeof fetchSharedNote === "function"
        ? fetchSharedNote(token)
        : { ok: false, error: "Shared note viewer unavailable" }
    )
      .then((res) => {
        if (!active) return;
        if (res?.ok && res.note) {
          setResult({ token, note: res.note, error: "" });
        } else {
          setResult({
            token,
            note: null,
            error: res?.error || "Shared note not found or link has expired.",
          });
        }
      })
      .catch((err) => {
        if (active) {
          setResult({
            token,
            note: null,
            error: err?.message || "Could not load shared note.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [token, fetchSharedNote]);

  const loading = result.token !== token;
  const note = loading ? null : result.note;
  const error = loading ? "" : result.error;

  return (
    <div className="min-h-screen bg-[#fbfaf6] text-[#3e3a47] flex flex-col">
      <header className="sticky top-0 z-20 h-14 px-4 sm:px-8 bg-[#fbfaf6]/95 backdrop-blur-md border-b border-[#e9e4d9] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <UnifiedBrandLogo to="/dashboard" size="sm" />
          <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] text-[11px] font-code-mono font-semibold shrink-0">
            Shared Note
          </span>
        </div>
        <Link
          to="/notes"
          className="btn-violet min-h-[36px] px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 shrink-0"
        >
          Open StudeQ Workspace
        </Link>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {loading ? (
          <div className="card-paper p-6 space-y-4" aria-busy="true">
            <div className="h-5 w-36 rounded animate-shimmer-card" />
            <div className="h-8 w-2/3 rounded animate-shimmer-card" />
            <div className="h-28 w-full rounded animate-shimmer-card" />
          </div>
        ) : error || !note ? (
          <div className="card-paper p-8 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-[#d97706] mx-auto" />
            <h1 className="font-display-serif text-xl font-semibold text-[#1c1926]">
              Shared Note Unavailable
            </h1>
            <p className="text-sm text-[#686274]">
              {error || "This shared note link is invalid or no longer available."}
            </p>
            <div className="pt-2">
              <Link to="/login" className="btn-violet inline-flex items-center px-4 py-2 text-xs">
                Sign In to StudeQ
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-code-mono text-[#686274]">{note.course}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#eff6ff] text-[#2563eb] text-[11px] font-medium">
                    Read-Only View
                  </span>
                </div>
                <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926] mt-1">
                  {note.title}
                </h1>
                {note.summary && (
                  <p className="text-sm text-[#686274] mt-1">
                    <MathText text={note.summary} />
                  </p>
                )}
              </div>

              <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1" role="tablist">
                {[
                  { id: "cornell", label: "Cornell View" },
                  { id: "outline", label: "Outline" },
                  { id: "bionic", label: "Bionic Reading" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                      tab === t.id ? "bg-white text-[#7c3aed] shadow-xs" : "text-[#3e3a47]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {tab === "cornell" && (
              <div className="card-paper overflow-hidden">
                <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#e9e4d9]">
                  <div className="md:col-span-4 p-5 bg-[#fbfaf6] space-y-3">
                    <p className="text-xs font-code-mono uppercase tracking-wider text-[#7c3aed] font-semibold">
                      Recall Cues
                    </p>
                    {!(note.cues || []).length ? (
                      <p className="text-xs text-[#686274]">No recall cues added.</p>
                    ) : (
                      <ul className="space-y-3">
                        {note.cues.map((cue, idx) => (
                          <li key={idx} className="p-3 rounded-xl bg-white border border-[#e9e4d9] text-xs font-medium text-[#1c1926]">
                            <MathText text={cue} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="md:col-span-8 p-6 space-y-5">
                    {(note.sections || []).map((sec, idx) => (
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
                    {note.content && (
                      <div className="text-sm leading-relaxed text-[#3e3a47] whitespace-pre-wrap">
                        <MathText text={note.content} />
                      </div>
                    )}
                  </div>
                </div>
                {note.keyTakeaway && (
                  <div className="p-5 bg-[#efe9fd]/45 border-t border-[#d9ccf8]">
                    <p className="text-xs font-code-mono uppercase text-[#5b21b6] font-semibold">
                      Summary Synthesis
                    </p>
                    <p className="text-sm text-[#1c1926] mt-1">
                      <MathText text={note.keyTakeaway} />
                    </p>
                  </div>
                )}
              </div>
            )}

            {tab === "outline" && (
              <div className="card-paper p-6 space-y-4">
                <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                  Hierarchical Study Outline
                </h2>
                <ul className="space-y-3 list-disc pl-5 text-sm text-[#3e3a47]">
                  {(note.sections || []).map((sec, i) => (
                    <li key={i} className="space-y-1">
                      <span className="font-semibold text-[#1c1926]">{sec.heading}</span>
                      <p className="text-xs text-[#3e3a47]">
                        <MathText text={sec.body} />
                      </p>
                    </li>
                  ))}
                  {note.content && (
                    <li>
                      <span className="font-semibold text-[#1c1926]">Notes</span>
                      <p className="text-xs text-[#3e3a47]">
                        <MathText text={note.content} />
                      </p>
                    </li>
                  )}
                </ul>
              </div>
            )}

            {tab === "bionic" && (
              <div className="card-paper p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display-serif text-lg font-semibold text-[#1c1926] inline-flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#7c3aed]" />
                    Bionic Reading Mode (45% Fixation Anchors)
                  </h2>
                  <span className="text-xs font-code-mono text-[#059669]">+28% Reading Speed</span>
                </div>
                {(note.sections || []).map((sec, i) => (
                  <div key={i} className="space-y-1">
                    <h3 className="text-sm font-semibold text-[#7c3aed]">{sec.heading}</h3>
                    <BionicParagraph text={sec.body} />
                  </div>
                ))}
                {note.content && <BionicParagraph text={note.content} />}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default function NotesStudioPage({ forceView = null }) {
  const { id, token } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    setCaptureOpen,
    createManualNote,
    updateNote,
    togglePinNote,
    deleteNote,
    generateNoteMindMap,
    createFolder,
    renameFolder,
    deleteFolder,
    moveNoteToFolder,
    renameNote,
    shareNoteLink,
    fetchSharedNote,
    openDailyNote,
    fetchNoteVersions,
    restoreNoteVersion,
    createDeck,
    cloneCuratedPack,
    generateSlideDeck,
    latestSlideDeck,
    setLatestSlideDeck,
    addCustomQuiz,
    generateAiFlashcardDeck,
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
  const [restoringVersionKey, setRestoringVersionKey] = useState(null);
  const [restoreFeedback, setRestoreFeedback] = useState(null);
  const [banner, setBanner] = useState(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [slidesOpen, setSlidesOpen] = useState(false);
  const [turnIntoOpen, setTurnIntoOpen] = useState(false);
  const [convertingQuiz, setConvertingQuiz] = useState(false);
  const [convertingDeck, setConvertingDeck] = useState(false);
  const [generatingMindMap, setGeneratingMindMap] = useState(false);
  const [confirmDeleteNote, setConfirmDeleteNote] = useState(false);
  const [deletingNote, setDeletingNote] = useState(false);

  const showBanner = useCallback((type, text, link = null, linkLabel = null) => {
    setBanner({ type, text, link, linkLabel });
  }, []);

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), 5000);
    return () => clearTimeout(t);
  }, [banner]);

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
    if (id) {
      return (store.notes || []).find((n) => n.id === id) || null;
    }
    if (forceView === "detail" || forceView === "mindmap") {
      return filteredNotes[0] || store.notes?.[0] || null;
    }
    return null;
  }, [id, forceView, filteredNotes, store.notes]);

  const pathname = location.pathname || "";
  const isSharedView = forceView === "shared" || pathname.startsWith("/shared/notes/");
  const isNewView = forceView === "new" || pathname === "/notes/new";
  const isEditView = forceView === "edit" || (Boolean(id) && pathname.endsWith("/edit"));
  const isMindMapView = forceView === "mindmap" || (Boolean(id) && pathname.endsWith("/mindmap"));
  const isDetailView =
    !isSharedView &&
    !isNewView &&
    !isEditView &&
    !isMindMapView &&
    (forceView === "detail" || Boolean(id));

  const handleOpenDailyNote = useCallback(async () => {
    if (typeof openDailyNote !== "function") return;
    const note = await openDailyNote();
    if (note?.id) {
      navigate(`/notes/${note.id}`);
    } else {
      showBanner("error", "Could not open Today's Note. Please try again.");
    }
  }, [openDailyNote, navigate, showBanner]);

  const handleOpenHistory = useCallback(async () => {
    if (!currentNote) return;
    setHistoryOpen(true);
    setRestoreFeedback(null);
    setLoadingHistory(true);
    try {
      const list =
        typeof fetchNoteVersions === "function"
          ? await fetchNoteVersions(currentNote.id)
          : currentNote.versions || [];
      setVersions(Array.isArray(list) ? list : []);
    } finally {
      setLoadingHistory(false);
    }
  }, [currentNote, fetchNoteVersions]);

  const handleRestoreVersion = useCallback(
    async (versionKey) => {
      if (!currentNote || typeof restoreNoteVersion !== "function") return;
      setRestoringVersionKey(versionKey);
      setRestoreFeedback(null);
      try {
        const updated = await restoreNoteVersion(currentNote.id, versionKey);
        if (!updated) {
          setRestoreFeedback({ type: "error", text: "Could not restore this snapshot." });
          return;
        }
        const refreshed =
          typeof fetchNoteVersions === "function" ? await fetchNoteVersions(currentNote.id) : [];
        setVersions(Array.isArray(refreshed) ? refreshed : []);
        setRestoreFeedback({ type: "success", text: "Snapshot restored." });
      } catch (err) {
        setRestoreFeedback({ type: "error", text: err?.message || "Could not restore snapshot." });
      } finally {
        setRestoringVersionKey(null);
      }
    },
    [currentNote, restoreNoteVersion, fetchNoteVersions]
  );

  const handleShareNote = useCallback(
    async (noteId) => {
      if (typeof shareNoteLink !== "function") return null;
      const res = await shareNoteLink(noteId);
      if (!res || !res.shareToken) {
        showBanner("error", "Could not generate share link.");
        return null;
      }
      const sharePath = res.sharePath || `/shared/notes/${res.shareToken}`;
      const shareUrl = `${window.location.origin}${sharePath}`;
      try {
        await navigator.clipboard?.writeText(shareUrl);
      } catch {
        // clipboard unavailable in test env
      }
      showBanner("success", `Share link copied (${res.shareToken.slice(0, 8)})`, sharePath, "Open Shared View");
      return { shareToken: res.shareToken, sharePath };
    },
    [shareNoteLink, showBanner]
  );

  const handleExportMarkdown = useCallback((note) => {
    if (!note) return;
    const md = buildNoteMarkdown(note);
    try {
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(note.title || "studeq-note").replace(/[^a-z0-9-_]+/gi, "_")}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showBanner("success", "Markdown file exported.");
    } catch {
      showBanner("error", "Could not export Markdown file.");
    }
  }, [showBanner]);

  const handleConvertToQuiz = useCallback(
    async (note, focusNode = null) => {
      if (!note || convertingQuiz) return;
      if (typeof addCustomQuiz !== "function") {
        navigate("/quizzes/new");
        return;
      }
      setConvertingQuiz(true);
      setTurnIntoOpen(false);
      try {
        const rawText = focusNode
          ? `${focusNode.label} (${focusNode.branch || "Concept"}): ${focusNode.detail || ""}\n\n${compileNoteTextForAi(note)}`
          : compileNoteTextForAi(note);
        const quiz = await addCustomQuiz({
          title: focusNode ? `${focusNode.label} Quiz` : `${note.title} Quiz`,
          sourceType: "Note",
          noteId: note.id,
          topic: focusNode ? focusNode.label : note.title,
          rawText,
          course: note.course || activeCourse,
          questionCount: 5,
          difficulty: "Apply",
        });
        if (quiz?.id) {
          navigate(`/quizzes/${quiz.id}/run`);
        } else {
          showBanner("error", "Could not convert note into a quiz.");
        }
      } catch (err) {
        showBanner("error", err?.message || "Could not convert note into a quiz.");
      } finally {
        setConvertingQuiz(false);
      }
    },
    [addCustomQuiz, activeCourse, convertingQuiz, navigate, showBanner]
  );

  const handleConvertToFlashcards = useCallback(
    async (note) => {
      if (!note || convertingDeck) return;
      if (typeof generateAiFlashcardDeck !== "function") {
        navigate("/flashcards/new");
        return;
      }
      setConvertingDeck(true);
      setTurnIntoOpen(false);
      try {
        const res = await generateAiFlashcardDeck({
          title: `${note.title} Deck`,
          sourceType: "Note",
          noteId: note.id,
          topic: note.title,
          rawText: compileNoteTextForAi(note),
          course: note.course || activeCourse,
          count: 8,
        });
        if (res?.id) {
          navigate(`/flashcards/${res.id}/study`);
        } else if (res?.queued) {
          showBanner("success", `Generating "${note.title}" flashcards in background.`);
        } else if (!res?.blockedByQuota) {
          showBanner("error", res?.error || "Could not create flashcards from this note.");
        }
      } catch (err) {
        showBanner("error", err?.message || "Could not create flashcards from this note.");
      } finally {
        setConvertingDeck(false);
      }
    },
    [generateAiFlashcardDeck, activeCourse, convertingDeck, navigate, showBanner]
  );

  const handleOpenMindMap = useCallback(
    async (note) => {
      if (!note) return;
      if (!note.mindMap?.nodes?.length && typeof generateNoteMindMap === "function") {
        setGeneratingMindMap(true);
        try {
          await generateNoteMindMap(note.id);
        } finally {
          setGeneratingMindMap(false);
        }
      }
      navigate(`/notes/${note.id}/mindmap`);
    },
    [generateNoteMindMap, navigate]
  );

  if (isSharedView) {
    return <SharedPublicNoteViewer token={token} fetchSharedNote={fetchSharedNote} />;
  }

  if (isNewView) {
    return (
      <NoteEditorForm
        key="new-note"
        mode="create"
        courses={store.preferences?.courses || []}
        folders={store.folders || []}
        defaultCourse={activeCourse}
        defaultFolderId={selectedFolderId}
        cancelTo="/notes"
        onSubmit={async (payload) => {
          if (typeof createManualNote !== "function") {
            return { ok: false, error: "Note creation is unavailable." };
          }
          const res = await createManualNote(payload);
          if (res?.ok && res.id) {
            navigate(`/notes/${res.id}`);
          }
          return res;
        }}
      />
    );
  }

  if (isEditView) {
    if (store.hydrating && !currentNote) {
      return (
        <div className="max-w-4xl mx-auto card-paper p-6 space-y-4" aria-busy="true">
          <div className="h-6 w-44 rounded animate-shimmer-card" />
          <div className="h-10 w-full rounded animate-shimmer-card" />
          <div className="h-32 w-full rounded animate-shimmer-card" />
        </div>
      );
    }
    if (!currentNote) {
      return (
        <div className="max-w-xl mx-auto card-paper p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-[#d97706] mx-auto" />
          <h1 className="font-display-serif text-xl font-semibold text-[#1c1926]">
            Note Not Found
          </h1>
          <p className="text-sm text-[#686274]">
            We couldn&apos;t find the note you tried to edit.
          </p>
          <Link to="/notes" className="btn-violet inline-flex items-center px-4 py-2 text-xs">
            Back to Notes
          </Link>
        </div>
      );
    }
    return (
      <NoteEditorForm
        key={`edit-${currentNote.id}`}
        mode="edit"
        initialNote={currentNote}
        courses={store.preferences?.courses || []}
        folders={store.folders || []}
        cancelTo={`/notes/${currentNote.id}`}
        onSubmit={async (payload) => {
          if (typeof updateNote !== "function") {
            return { ok: false, error: "Note editing is unavailable." };
          }
          const res = await updateNote(currentNote.id, payload);
          if (res?.ok) {
            navigate(`/notes/${currentNote.id}`);
          }
          return res;
        }}
      />
    );
  }

  if ((isDetailView || isMindMapView) && !currentNote) {
    if (store.hydrating) {
      return (
        <div className="space-y-4" aria-busy="true" aria-label="Loading note">
          <div className="h-8 w-64 rounded animate-shimmer-card" />
          <div className="card-paper p-6 space-y-3">
            <div className="h-5 w-40 rounded animate-shimmer-card" />
            <div className="h-24 w-full rounded animate-shimmer-card" />
            <div className="h-24 w-full rounded animate-shimmer-card" />
          </div>
        </div>
      );
    }
    return (
      <div className="max-w-xl mx-auto card-paper p-8 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-[#d97706] mx-auto" />
        <h1 className="font-display-serif text-xl font-semibold text-[#1c1926]">
          {store.hydrationError ? "Could Not Load Note" : "Note Not Found"}
        </h1>
        <p className="text-sm text-[#686274]">
          {store.hydrationError || "This note may have been deleted or belongs to another account."}
        </p>
        <Link to="/notes" className="btn-violet inline-flex items-center px-4 py-2 text-xs">
          Back to All Notes
        </Link>
      </div>
    );
  }

  if (isMindMapView && currentNote) {
    const nodes = currentNote.mindMap?.nodes || [];
    const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null;
    const centerTitle = currentNote.mindMap?.center || currentNote.title;
    const centerLines = wrapSvgLabel(centerTitle, 20, 2);
    const layout = computeMindMapLayout(nodes);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={`/notes/${currentNote.id}`}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6] shrink-0"
              aria-label="Back to Note Studio"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <span className="block text-xs font-code-mono text-[#7c3aed]">CONCEPT MIND MAP</span>
              <h1 className="font-display-serif text-2xl font-semibold text-[#1c1926] break-words">
                {centerTitle}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={generatingMindMap}
              onClick={async () => {
                setGeneratingMindMap(true);
                try {
                  await generateNoteMindMap(currentNote.id);
                } finally {
                  setGeneratingMindMap(false);
                }
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold disabled:opacity-60"
            >
              {generatingMindMap ? "Regenerating..." : "Regenerate Map"}
            </button>
            <button
              type="button"
              aria-label="Zoom out mind map"
              onClick={() => setZoomPct((z) => Math.max(80, z - 10))}
              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl bg-white border border-[#e9e4d9]"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-code-mono px-1.5">{zoomPct}%</span>
            <button
              type="button"
              aria-label="Zoom in mind map"
              onClick={() => setZoomPct((z) => Math.min(130, z + 10))}
              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl bg-white border border-[#e9e4d9]"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>

        {banner && (
          <div
            role={banner.type === "error" ? "alert" : "status"}
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              banner.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : "bg-[#ecfdf5] border-[#a7f3d0] text-[#059669]"
            }`}
          >
            <span>{banner.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 card-paper p-3 sm:p-4 space-y-3">
            <div className="overflow-auto rounded-xl">
              <div
                style={{
                  width: zoomPct > 100 ? `${zoomPct}%` : "100%",
                  minWidth: zoomPct > 100 ? `${Math.round(560 * (zoomPct / 100))}px` : undefined,
                }}
              >
                <svg
                  viewBox={`0 0 ${layout.width} ${layout.height}`}
                  className="w-full h-auto block"
                  aria-label="Concept Mind Map"
                >
                  {layout.positioned.map(({ node, x, y }) => (
                    <line
                      key={`edge-${node.id}`}
                      x1={layout.cx}
                      y1={layout.cy}
                      x2={x}
                      y2={y}
                      stroke="#d9ccf8"
                      strokeWidth="2.5"
                    />
                  ))}

                  <rect
                    x={layout.cx - 112}
                    y={layout.cy - 34}
                    width="224"
                    height="68"
                    rx="16"
                    fill="#7c3aed"
                  />
                  <title>{centerTitle}</title>
                  <text
                    x={layout.cx}
                    y={centerLines.length > 1 ? layout.cy - 5 : layout.cy + 5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="14"
                    fontWeight="600"
                  >
                    {centerLines.map((line, idx) => (
                      <tspan key={idx} x={layout.cx} dy={idx === 0 ? 0 : 17}>
                        {line}
                      </tspan>
                    ))}
                  </text>

                  {layout.positioned.map(({ node, x, y }) => {
                    const isSelected = selectedNode?.id === node.id;
                    const lines = wrapSvgLabel(node.label, 22, 2);
                    return (
                      <g
                        key={node.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect concept: ${node.label}`}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedNodeId(node.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedNodeId(node.id);
                          }
                        }}
                        className="cursor-pointer [&:focus-visible_rect]:stroke-[#5b21b6] [&:focus-visible_rect]:stroke-[3]"
                      >
                        <title>{node.label}</title>
                        <rect
                          x={x - 102}
                          y={y - 29}
                          width="204"
                          height="58"
                          rx="12"
                          fill={isSelected ? "#efe9fd" : "#ffffff"}
                          stroke={isSelected ? "#7c3aed" : "#e9e4d9"}
                          strokeWidth={isSelected ? "2.5" : "1.5"}
                        />
                        <text
                          x={x}
                          y={lines.length > 1 ? y - 4 : y + 5}
                          textAnchor="middle"
                          fill="#1c1926"
                          fontSize="13"
                          fontWeight="600"
                        >
                          {lines.map((line, lIdx) => (
                            <tspan key={lIdx} x={x} dy={lIdx === 0 ? 0 : 16}>
                              {line}
                            </tspan>
                          ))}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {nodes.length > 0 && (
              <div className="pt-3 border-t border-[#e9e4d9] space-y-1.5">
                <p className="text-[11px] font-code-mono uppercase text-[#686274]">
                  Concept Nodes ({nodes.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {nodes.map((node) => {
                    const active = selectedNode?.id === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? "bg-[#efe9fd] border-[#7c3aed] text-[#5b21b6]"
                            : "bg-[#fbfaf6] border-[#e9e4d9] text-[#3e3a47] hover:border-[#7c3aed]"
                        }`}
                      >
                        {node.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4 card-paper p-5 space-y-4">
            <span className="block text-xs font-code-mono uppercase tracking-wider text-[#7c3aed]">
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
                    className="btn-violet min-h-[40px] py-2 px-4 text-sm"
                  >
                    Open Source Cornell Note
                  </button>
                  <button
                    type="button"
                    disabled={convertingQuiz}
                    onClick={() => handleConvertToQuiz(currentNote, selectedNode)}
                    className="min-h-[40px] py-2 px-4 rounded-xl bg-[#f3efe6] text-sm font-medium text-[#1c1926] hover:bg-[#ebe4d6] disabled:opacity-60"
                  >
                    {convertingQuiz ? "Generating Quiz..." : `Quiz on ${selectedNode.label}`}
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
            : "space-y-5"
        }
      >
        <div className={focusedReading ? "max-w-3xl mx-auto space-y-6" : "space-y-5"}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {!focusedReading && (
                <Link
                  to="/notes"
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6] shrink-0"
                  aria-label="All Notes"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Link>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-code-mono text-[#686274]">{currentNote.course}</span>
                  {currentNote.isDailyNote && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold">
                      Daily Note {currentNote.dailyDate || ""}
                    </span>
                  )}
                </div>
                <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926] break-words">
                  {currentNote.title}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFocusedReading((v) => !v)}
                className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  focusedReading
                    ? "bg-[#7c3aed] text-white border-[#7c3aed]"
                    : "bg-white border-[#e9e4d9] text-[#1c1926] hover:border-[#7c3aed]"
                }`}
              >
                {focusedReading ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-[#7c3aed]" />
                )}
                {focusedReading ? (
                  <>
                    Exit Focused Reading<span className="hidden sm:inline"> (Esc)</span>
                  </>
                ) : (
                  "Focused Reading"
                )}
              </button>

              {!focusedReading && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate(`/notes/${currentNote.id}/edit`)}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#7c3aed]" />
                    Edit Note
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenHistory}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
                  >
                    <History className="w-3.5 h-3.5 text-[#7c3aed]" />
                    Version History
                  </button>
                  <button
                    type="button"
                    disabled={generatingMindMap}
                    onClick={() => handleOpenMindMap(currentNote)}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed] disabled:opacity-60"
                  >
                    <Network className="w-4 h-4 text-[#7c3aed]" />
                    {generatingMindMap ? "Building Map..." : "Mind Map View"}
                  </button>
                  <button
                    type="button"
                    disabled={convertingQuiz}
                    onClick={() => handleConvertToQuiz(currentNote)}
                    className="btn-violet min-h-[38px] px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {convertingQuiz ? "Generating Quiz..." : "Convert to Quiz"}
                  </button>
                </>
              )}
            </div>
          </div>

          {!focusedReading && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap sm:inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1" role="tablist">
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
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      formatTab === tab.id
                        ? "bg-white text-[#7c3aed] shadow-xs"
                        : "text-[#3e3a47] hover:text-[#1c1926]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 relative">
                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={turnIntoOpen}
                    onClick={() => setTurnIntoOpen((v) => !v)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#efe9fd] border border-[#d9ccf8] text-xs font-semibold text-[#5b21b6] inline-flex items-center gap-1.5"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Turn Into</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  {turnIntoOpen && (
                    <div
                      role="menu"
                      aria-label="Turn note into study format"
                      className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-52 rounded-xl bg-white border border-[#e9e4d9] shadow-lg p-1.5 z-40 space-y-0.5 text-xs"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={convertingQuiz}
                        onClick={() => handleConvertToQuiz(currentNote)}
                        className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#7c3aed]" />
                        <span>Practice Quiz</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={convertingDeck}
                        onClick={() => handleConvertToFlashcards(currentNote)}
                        className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#7c3aed]" />
                        <span>{convertingDeck ? "Creating Deck..." : "FSRS Flashcards"}</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setTurnIntoOpen(false);
                          handleOpenMindMap(currentNote);
                        }}
                        className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
                      >
                        <Network className="w-3.5 h-3.5 text-[#7c3aed]" />
                        <span>Concept Mind Map</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleShareNote(currentNote.id)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#7c3aed]" />
                  <span>Share</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportMarkdown(currentNote)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
                >
                  <Download className="w-3.5 h-3.5 text-[#7c3aed]" />
                  <span>Export .md</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print?.()}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
                >
                  <Printer className="w-3.5 h-3.5 text-[#7c3aed]" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteNote(true)}
                  aria-label="Delete note"
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          )}

          {focusedReading && (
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
                  className={`min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    formatTab === tab.id
                      ? "bg-white text-[#7c3aed] shadow-xs"
                      : "text-[#3e3a47] hover:text-[#1c1926]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {confirmDeleteNote && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs">
              <span className="text-rose-800 font-medium">
                Delete &ldquo;{currentNote.title}&rdquo; permanently?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deletingNote}
                  onClick={() => setConfirmDeleteNote(false)}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-[#3e3a47] font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingNote}
                  onClick={async () => {
                    setDeletingNote(true);
                    try {
                      const ok = await deleteNote(currentNote.id);
                      if (ok) {
                        setConfirmDeleteNote(false);
                        navigate("/notes");
                      } else {
                        showBanner("error", "Could not delete note.");
                      }
                    } finally {
                      setDeletingNote(false);
                    }
                  }}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-60"
                >
                  {deletingNote ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            </div>
          )}

          {banner && (
            <div
              role={banner.type === "error" ? "alert" : "status"}
              className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
                banner.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-700"
                  : "bg-[#ecfdf5] border-[#a7f3d0] text-[#059669]"
              }`}
            >
              <span>{banner.text}</span>
              {banner.link && (
                <Link to={banner.link} className="inline-flex items-center gap-1 underline">
                  <span>{banner.linkLabel || "Open"}</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>
          )}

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
                  {currentNote.content && (
                    <div className="space-y-1.5">
                      {(currentNote.sections || []).length > 0 && (
                        <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                          Additional Notes
                        </h2>
                      )}
                      <p className="text-sm leading-relaxed text-[#3e3a47] whitespace-pre-wrap">
                        <MathText text={currentNote.content} />
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <div className="p-5 bg-[#efe9fd]/45 border-t border-[#d9ccf8]">
                <p className="text-xs font-code-mono uppercase text-[#5b21b6] font-semibold">
                  Summary Synthesis
                </p>
                <p className="text-sm text-[#1c1926] mt-1">
                  <MathText text={currentNote.keyTakeaway || currentNote.summary} />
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
                {currentNote.content && (
                  <li className="space-y-1">
                    <span className="font-semibold text-[#1c1926]">Notes</span>
                    <p className="text-xs text-[#3e3a47] whitespace-pre-wrap">
                      <MathText text={currentNote.content} />
                    </p>
                  </li>
                )}
              </ul>
            </div>
          )}

          {formatTab === "bionic" && (
            <div className="card-paper p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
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
              {currentNote.content && <BionicParagraph text={currentNote.content} />}
            </div>
          )}
        </div>

        {historyOpen && (
          <div className="fixed inset-0 z-50 bg-[#1c1926]/30 flex justify-end" role="dialog" aria-label="Note Version History">
            <div className="w-full max-w-md bg-[#fbfaf6] h-full border-l border-[#e9e4d9] p-5 sm:p-6 pb-10 overflow-y-auto space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div>
                  <span className="block text-[11px] font-code-mono uppercase text-[#7c3aed]">Snapshots</span>
                  <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
                    Version History
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Close version history"
                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl bg-white border border-[#e9e4d9] hover:bg-[#f3efe6]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {restoreFeedback && (
                <div
                  role={restoreFeedback.type === "error" ? "alert" : "status"}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    restoreFeedback.type === "error"
                      ? "bg-rose-50 border-rose-200 text-rose-700"
                      : "bg-[#ecfdf5] border-[#a7f3d0] text-[#059669]"
                  }`}
                >
                  {restoreFeedback.type === "error" ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{restoreFeedback.text}</span>
                </div>
              )}

              {loadingHistory ? (
                <p className="text-xs text-[#686274]">Loading snapshots...</p>
              ) : versions.length === 0 ? (
                <div className="card-paper p-4 text-xs text-[#686274]">
                  No earlier snapshots saved yet. Future edits to this note will automatically save restore points here.
                </div>
              ) : (
                <ul className="space-y-3">
                  {versions.map((ver, idx) => {
                    const versionKey = ver.versionId || ver.id || idx;
                    const isRestoring = restoringVersionKey === versionKey;
                    return (
                      <li key={`${ver.versionId || ver.savedAt || idx}-${idx}`} className="card-paper p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1c1926]">{ver.title || currentNote.title}</span>
                          <span className="text-[11px] font-code-mono text-[#7c3aed] bg-[#efe9fd] px-2 py-0.5 rounded-full">
                            {ver.reason || "snapshot"}
                          </span>
                        </div>
                        {ver.summary && (
                          <p className="text-xs text-[#686274] line-clamp-2">{ver.summary}</p>
                        )}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e9e4d9]">
                          <span className="text-[11px] font-code-mono text-[#686274]">
                            {ver.savedAt ? new Date(ver.savedAt).toLocaleString() : `Revision #${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            disabled={isRestoring}
                            onClick={() => handleRestoreVersion(versionKey)}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#d9ccf8] disabled:opacity-60"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {isRestoring ? "Restoring..." : "Restore"}
                          </button>
                        </div>
                      </li>
                    );
                  })}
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
            className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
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
            className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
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
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs sm:text-sm font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
          >
            <Calendar className="w-4 h-4 text-[#7c3aed]" />
            Today&apos;s Note
          </button>
          <button
            type="button"
            onClick={() => navigate("/notes/new")}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs sm:text-sm font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
          >
            <Pencil className="w-3.5 h-3.5 text-[#7c3aed]" />
            Write Note
          </button>
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="btn-violet min-h-[38px] px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Synthesized Note
          </button>
        </div>
      </div>

      {catalogOpen && (
        <CuratedCatalogPanel
          onOpenCloned={(route) => navigate(route)}
          onClonePack={async (pack) => {
            if (typeof cloneCuratedPack === "function") {
              const res = await cloneCuratedPack(pack);
              if (!res?.ok) {
                return { ok: false, error: res?.error || "Could not clone study pack." };
              }
              if (res.kind === "note" && res.note?.id) {
                const route = `/notes/${res.note.id}`;
                showBanner("success", `Cloned "${pack.title}" as a Cornell Note.`, route, "Open Note");
                return { ok: true, kind: "note", route };
              }
              if (res.kind === "deck" && res.deck?.id) {
                const route = `/flashcards/${res.deck.id}/study`;
                showBanner("success", `Cloned "${pack.title}" as a Flashcard Deck.`, route, "Study Deck");
                return { ok: true, kind: "deck", route };
              }
              return res;
            }
            if (pack.type === "Note Pack" && typeof createManualNote === "function") {
              const created = await createManualNote({
                title: pack.title,
                course: pack.subject || "General",
                summary: pack.summary || "",
                cues: (pack.cards || []).map((c) => c.front).filter(Boolean),
                sections: (pack.cards || [])
                  .filter((c) => c.front && c.back)
                  .map((c) => ({ heading: c.topic || pack.subject || "Key Concept", body: `${c.front}: ${c.back}`, highlight: c.back })),
                keyTakeaway: pack.summary || "",
              });
              if (!created?.ok) return { ok: false, error: created?.error };
              return { ok: true, kind: "note", route: `/notes/${created.id}` };
            }
            if (typeof createDeck === "function") {
              const deck = await createDeck({
                title: pack.title,
                course: pack.subject,
                cards: pack.cards || [],
              });
              if (!deck) return { ok: false, error: "Could not clone pack" };
              return { ok: true, kind: "deck", route: `/flashcards/${deck.id}/study` };
            }
            return { ok: false, error: "Clone unavailable" };
          }}
        />
      )}

      {slidesOpen && (
        <SlideDeckStudioPanel
          notes={store.notes || []}
          onGenerateSlideDeck={generateSlideDeck}
          initialDeck={latestSlideDeck?.deck || null}
          initialHtml={latestSlideDeck?.html || ""}
          onDeckChange={(deck, html) => setLatestSlideDeck?.({ deck, html })}
        />
      )}

      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            banner.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-[#ecfdf5] border-[#a7f3d0] text-[#059669]"
          }`}
        >
          <span>{banner.text}</span>
          {banner.link && (
            <Link to={banner.link} className="inline-flex items-center gap-1 underline">
              <span>{banner.linkLabel || "Open"}</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
        </div>
      )}

      {store.hydrationError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{store.hydrationError}</span>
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
        onDeleteFolder={async (folderId) => {
          const ok = await deleteFolder(folderId);
          if (ok && String(selectedFolderId) === String(folderId)) {
            setSelectedFolderId("all");
          }
          return ok;
        }}
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-md">
          <Search className="w-4 h-4 text-[#686274] absolute left-3.5 top-3" />
          <input
            type="search"
            value={searchTerm}
            aria-label="Filter notes by title or topic"
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter notes by title or topic..."
            className="w-full min-h-[40px] pl-10 pr-4 py-2 rounded-xl border border-[#e9e4d9] bg-white text-sm text-[#1c1926]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="notes-sort-select" className="text-xs font-code-mono text-[#686274]">
            Sort:
          </label>
          <select
            id="notes-sort-select"
            aria-label="Sort notes by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="min-h-[38px] px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs font-semibold text-[#1c1926]"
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
            className="min-h-[38px] px-3 py-2 rounded-xl border border-[#e9e4d9] bg-white text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1 hover:border-[#7c3aed]"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#7c3aed]" />
            {sortDir === "asc" ? "Asc" : "Desc"}
          </button>
        </div>
      </div>

      {store.hydrating && filteredNotes.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true" aria-label="Loading notes">
          {[1, 2, 3].map((k) => (
            <div key={k} className="card-paper p-5 space-y-3">
              <div className="h-4 w-24 rounded animate-shimmer-card" />
              <div className="h-6 w-3/4 rounded animate-shimmer-card" />
              <div className="h-12 w-full rounded animate-shimmer-card" />
            </div>
          ))}
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-3">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">No notes yet</p>
          <p className="text-xs text-[#686274]">
            Synthesize your first Cornell note, write one manually, or open Today&apos;s Note to start capturing ideas.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              className="btn-violet min-h-[38px] px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Your First Note
            </button>
            <button
              type="button"
              onClick={() => navigate("/notes/new")}
              className="min-h-[38px] px-4 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
            >
              <Pencil className="w-3.5 h-3.5 text-[#7c3aed]" />
              Write Blank Note
            </button>
          </div>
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
                    onEdit={(noteId) => navigate(`/notes/${noteId}/edit`)}
                    onRename={renameNote}
                    onMove={moveNoteToFolder}
                    onShare={handleShareNote}
                    onDelete={deleteNote}
                    onToast={(msg, kind) => {
                      if (kind === "error") showBanner("error", msg);
                    }}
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
                  className="flex-1 min-h-[38px] py-2 px-3 rounded-xl bg-[#7c3aed] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#6d28d9]"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Open Studio
                </button>
                <button
                  type="button"
                  disabled={generatingMindMap}
                  onClick={() => handleOpenMindMap(note)}
                  className="min-h-[38px] py-2 px-3 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#e4d7fb]"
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
