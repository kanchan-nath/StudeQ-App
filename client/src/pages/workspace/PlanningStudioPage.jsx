import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  Download,
  Timer,
  CheckSquare,
  Square,
  Plus,
  Search,
  Sparkles,
  BookMarked,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import {
  generateIcsCalendar,
  calculateExamReadiness,
  generateExamDayPlan,
} from "../../lib/workspaceEngine.js";

/**
 * Unified Batch 6 Module covering:
 * - 6A: Study Timetable & .ics Export Hub (/timetable, /time-table)
 * - 6B: AI Exam Plan Generator & Syllabus Tasks (/exam-plan, /event-scheduling/*)
 * - 6C: Mastery Analytics & Academic DOI Search (/analytics)
 */
export default function PlanningStudioPage({ activeSection = "timetable" }) {
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    addTimetableEvent,
    toggleExamTask,
    addExamTask,
    togglePinDoi,
    toggleTimer,
  } = useWorkspace();

  const [evTitle, setEvTitle] = useState("");
  const [evDay, setEvDay] = useState("Thu");
  const [evTime, setEvTime] = useState("16:00");
  const [icsPreviewOpen, setIcsPreviewOpen] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [generatedDays, setGeneratedDays] = useState([]);
  const [doiQuery, setDoiQuery] = useState("");

  const readiness = useMemo(
    () => calculateExamReadiness(store.examPlan?.tasks, store.examPlan?.daysRemaining),
    [store.examPlan]
  );

  const icsString = useMemo(
    () => generateIcsCalendar(store.timetableEvents),
    [store.timetableEvents]
  );

  const filteredDois = useMemo(() => {
    const q = doiQuery.trim().toLowerCase();
    return store.doiCatalog.filter(
      (d) =>
        !q ||
        `${d.title} ${d.doi} ${d.journal}`.toLowerCase().includes(q)
    );
  }, [store.doiCatalog, doiQuery]);

  const handleDownloadIcs = () => {
    setIcsPreviewOpen(true);
    try {
      const blob = new Blob([icsString], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "studeq-study-timetable.ics";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Safe no-op inside restricted test sandboxes
    }
  };

  if (activeSection === "exam-plan") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
              AI Exam Plan &amp; <span className="italic text-[#7c3aed]">Syllabus Tasks</span>
            </h1>
            <p className="text-sm text-[#686274]">
              {store.examPlan.examName} · {store.examPlan.daysRemaining} days remaining
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setGeneratedDays(
                generateExamDayPlan(
                  ["SN1 vs SN2 Kinetics", "Solvent Effects", "E1/E2 Eliminations", "IR & NMR Spectroscopy"],
                  5,
                  2.5
                )
              )
            }
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            Generate AI Study Plan
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 card-paper p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                Syllabus Action Checklist
              </h2>
              <span className="font-code-mono text-xs font-semibold text-[#7c3aed]">
                Readiness: {readiness}%
              </span>
            </div>

            <div className="h-2 rounded-full bg-[#efe9fd] overflow-hidden">
              <div className="h-full bg-[#7c3aed] transition-all" style={{ width: `${readiness}%` }} />
            </div>

            <div className="space-y-2">
              {store.examPlan.tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => toggleExamTask(task.id)}
                  className="w-full p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-center justify-between gap-3 text-left"
                >
                  <span className="flex items-center gap-2.5 text-sm">
                    {task.done ? (
                      <CheckSquare className="w-4 h-4 text-[#059669] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[#686274] shrink-0" />
                    )}
                    <span className={task.done ? "line-through text-[#686274]" : "text-[#1c1926] font-medium"}>
                      {task.title}
                    </span>
                  </span>
                  <span className="text-xs font-code-mono text-[#686274]">{task.due}</span>
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTaskTitle.trim()) return;
                addExamTask(newTaskTitle);
                setNewTaskTitle("");
              }}
              className="flex gap-2 pt-2"
            >
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add milestone task..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926]">
                + Add Task
              </button>
            </form>
          </section>

          <aside className="lg:col-span-5 card-paper p-5 space-y-4">
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Day-by-Day Roadmap
            </h2>
            {generatedDays.length === 0 ? (
              <p className="text-xs text-[#686274]">
                Click &ldquo;Generate AI Study Plan&rdquo; to allocate remaining syllabus modules cleanly before your exam.
              </p>
            ) : (
              <div className="space-y-2.5">
                {generatedDays.map((d) => (
                  <div key={d.day} className="p-3 rounded-xl bg-[#efe9fd]/45 border border-[#d9ccf8] text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-[#1c1926]">
                      <span>Day {d.day} · {d.focusMode}</span>
                      <span className="font-code-mono text-[#5b21b6]">{d.allocatedHours}h</span>
                    </div>
                    <p className="text-[#3e3a47]">{d.topics.join(" · ")}</p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    );
  }

  if (activeSection === "analytics") {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Mastery Analytics &amp; <span className="italic text-[#7c3aed]">DOI Citation Search</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Track long-term FSRS retention curves and pin peer-reviewed DOIs into your RAG notebooks.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Mean Retention", val: "92%", sub: "+6% vs last week", cls: "text-[#059669]" },
            { label: "Cards Stabilized", val: "148", sub: "SM-2 / FSRS v4", cls: "text-[#7c3aed]" },
            { label: "XP Mastery", val: `${store.xp}`, sub: `Level ${store.level} Scholar`, cls: "text-[#1c1926]" },
          ].map((stat) => (
            <div key={stat.label} className="card-paper p-5 space-y-1">
              <p className="text-xs font-code-mono uppercase text-[#686274]">{stat.label}</p>
              <p className={`font-display-serif text-3xl font-bold ${stat.cls}`}>{stat.val}</p>
              <p className="text-xs text-[#686274]">{stat.sub}</p>
            </div>
          ))}
        </div>

        <section className="card-paper p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Academic Citation &amp; DOI Lookup
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#686274] absolute left-3 top-2.5" />
              <input
                type="search"
                value={doiQuery}
                onChange={(e) => setDoiQuery(e.target.value)}
                placeholder="Search DOI or paper title..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredDois.map((paper) => (
              <div key={paper.doi} className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl">
                  <p className="text-sm font-semibold text-[#1c1926]">{paper.title}</p>
                  <p className="text-xs font-code-mono text-[#686274]">
                    {paper.journal} ({paper.year}) · DOI: {paper.doi} · {paper.citationsCount} citations
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePinDoi(paper.doi)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                      paper.pinned
                        ? "bg-[#7c3aed] text-white"
                        : "bg-[#efe9fd] text-[#5b21b6]"
                    }`}
                  >
                    <BookMarked className="w-3.5 h-3.5" />
                    {paper.pinned ? "Pinned to RAG" : "Pin to RAG"}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/rag")}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold"
                  >
                    Open RAG
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  /* 6A: Study Timetable & .ics Export Hub */
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Study <span className="italic text-[#7c3aed]">Timetable &amp; .ics Hub</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Schedule spaced repetition sessions and export directly to Apple or Google Calendar.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={toggleTimer}
            className="px-3.5 py-2 rounded-xl bg-[#fff4cb] border border-[#f5d061] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
          >
            <Timer className="w-4 h-4 text-[#d97706]" />
            Start Focus Block
          </button>
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export .ics Calendar
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!evTitle.trim()) return;
          addTimetableEvent({
            title: evTitle.trim(),
            course: activeCourse === "All Courses" ? "Organic Chemistry II" : activeCourse,
            day: evDay,
            time: evTime,
            durationMin: 45,
          });
          setEvTitle("");
        }}
        className="card-paper p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
      >
        <input
          type="text"
          value={evTitle}
          onChange={(e) => setEvTitle(e.target.value)}
          placeholder="New study block title..."
          className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
        />
        <div className="flex gap-2">
          <select value={evDay} onChange={(e) => setEvDay(e.target.value)} className="px-2.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <input type="text" value={evTime} onChange={(e) => setEvTime(e.target.value)} className="w-24 px-2.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono" />
        </div>
        <button type="submit" className="btn-violet py-2 px-3 text-xs inline-flex items-center justify-center gap-1">
          <Plus className="w-3.5 h-3.5" />
          Add Block
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {store.timetableEvents.map((ev) => (
          <div key={ev.id} className="card-paper p-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-code-mono font-semibold">
                {ev.day} · {ev.time}
              </span>
              <span className="text-[#686274] font-code-mono">{ev.durationMin}m</span>
            </div>
            <h2 className="font-display-serif text-base font-semibold text-[#1c1926]">{ev.title}</h2>
            <p className="text-xs text-[#686274] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {ev.course}
            </p>
          </div>
        ))}
      </div>

      {icsPreviewOpen && (
        <pre
          aria-label="ICS Calendar Export Output"
          className="p-4 rounded-xl bg-[#1c1926] text-emerald-300 text-xs font-code-mono overflow-x-auto"
        >
          {icsString}
        </pre>
      )}
    </div>
  );
}
