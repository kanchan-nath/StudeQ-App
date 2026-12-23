import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  Download,
  Upload,
  Timer,
  CheckSquare,
  Square,
  Plus,
  Search,
  Sparkles,
  BookMarked,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Edit3,
  ExternalLink,
  AlertTriangle,
  Printer,
  Link2,
  X,
  Repeat,
  Wand2,
} from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";
import {
  generateIcsCalendar,
  calculateExamReadiness,
} from "../../lib/workspaceEngine.js";
import {
  EVENT_TYPE_META,
  formatYmdLocal,
  addDaysYmd,
  getWeekStartYmd,
  getDayOfWeekYmd,
  resolveNextDateForWeekday,
  expandTimetableClient,
  buildGoogleCalendarUrl,
} from "../../lib/timetableEngine.js";
import StreakFreezeBadge from "../../components/analytics/StreakFreezeBadge.jsx";
import StudyHeatmapCard from "../../components/analytics/StudyHeatmapCard.jsx";
import StudyPlanModeSelector from "../../components/planning/StudyPlanModeSelector.jsx";
import KnowledgeCheckModal from "../../components/planning/KnowledgeCheckModal.jsx";
import { buildModeSchedule } from "../../lib/studyPlanModes.js";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DURATION_PRESETS = [25, 45, 60, 90];

function buildMonthGridYmds(anchorYmd) {
  const [y, m] = anchorYmd.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const firstDow = (first.getDay() + 6) % 7; // Mon=0..Sun=6
  const start = addDaysYmd(`${y}-${String(m).padStart(2, "0")}-01`, -firstDow);
  return Array.from({ length: 42 }, (_, i) => addDaysYmd(start, i));
}

export default function PlanningStudioPage({ activeSection = "timetable" }) {
  const navigate = useNavigate();
  const {
    store,
    activeCourse,
    addTimetableEvent,
    updateTimetableEvent,
    deleteTimetableEvent,
    startFocusForBlock,
    fetchFreeSlots,
    previewAutoSchedule,
    commitAutoSchedule,
    importTimetableIcs,
    fetchTimetableAnalytics,
    activeFocusBlockId,
    toggleExamTask,
    addExamTask,
    generateAiExamPlan,
    searchAcademicDois,
    togglePinDoi,
    toggleTimer,
  } = useWorkspace();

  // --- Unconditional Hooks (must stay above all conditional returns) ---
  const [evTitle, setEvTitle] = useState("");
  const [evDay, setEvDay] = useState("Thu");
  const [evTime, setEvTime] = useState("16:00");
  const [evDuration, setEvDuration] = useState(45);
  const [evType, setEvType] = useState("study_block");
  const [icsPreviewOpen, setIcsPreviewOpen] = useState(false);

  const [viewMode, setViewMode] = useState("week"); // week | day | agenda | month
  const [anchorDate, setAnchorDate] = useState(() => formatYmdLocal(new Date()));
  const [filterCourse, setFilterCourse] = useState("All");
  const [filterType, setFilterType] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const [conflictBanner, setConflictBanner] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [formState, setFormState] = useState({
    title: "",
    course: "",
    startDate: formatYmdLocal(new Date()),
    time: "16:00",
    durationMin: 45,
    allDay: false,
    type: "study_block",
    status: "scheduled",
    location: "",
    notes: "",
    reminderMin: 10,
    recurrenceFreq: "none",
    recurrenceEndDate: "",
    recurrenceByDay: [],
    linkedKind: "none",
    linkedResourceId: "",
  });

  const [scopePrompt, setScopePrompt] = useState(null);

  const [freeSlotsOpen, setFreeSlotsOpen] = useState(false);
  const [freeSlotDuration, setFreeSlotDuration] = useState(45);
  const [freeSlotsResult, setFreeSlotsResult] = useState({ slots: [], diagnostics: null });
  const [freeSlotsLoading, setFreeSlotsLoading] = useState(false);

  const [autoModalOpen, setAutoModalOpen] = useState(false);
  const [autoOpts, setAutoOpts] = useState({
    dailyCapMin: 240,
    preferredWindow: "any",
    blockDurationMin: 45,
    useAi: false,
  });
  const [autoPreview, setAutoPreview] = useState(null);
  const [autoLoading, setAutoLoading] = useState(false);

  const [icsImportOpen, setIcsImportOpen] = useState(false);
  const [icsImportText, setIcsImportText] = useState("");
  const [icsForceImport, setIcsForceImport] = useState(false);
  const [icsImportResult, setIcsImportResult] = useState(null);

  const [analyticsData, setAnalyticsData] = useState(null);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [planTopicsInput, setPlanTopicsInput] = useState("");
  const [doiQuery, setDoiQuery] = useState("");
  const [planMode, setPlanMode] = useState("standard");
  const [topicMastery, setTopicMastery] = useState({});
  const [knowledgeCheckOpen, setKnowledgeCheckOpen] = useState(false);
  const [modeSchedulePreview, setModeSchedulePreview] = useState(null);

  useEffect(() => {
    if (activeSection !== "timetable") return;
    let alive = true;
    fetchTimetableAnalytics().then((data) => {
      if (alive && data) setAnalyticsData(data);
    });
    return () => {
      alive = false;
    };
  }, [activeSection, store.timetableEvents, fetchTimetableAnalytics]);

  const examTasks = store.examPlan?.tasks || [];
  const generatedDays = store.examPlan?.generatedDays || [];
  const readiness = useMemo(
    () =>
      examTasks.length
        ? store.examPlan?.readiness ?? calculateExamReadiness(examTasks, store.examPlan?.daysRemaining || 14)
        : 0,
    [store.examPlan, examTasks]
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

  const courseOptions = useMemo(() => {
    const set = new Set(store.preferences?.courses || []);
    for (const ev of store.timetableEvents || []) {
      if (ev.course) set.add(ev.course);
    }
    return ["All", ...Array.from(set)];
  }, [store.preferences?.courses, store.timetableEvents]);

  const weekStart = useMemo(() => getWeekStartYmd(anchorDate), [anchorDate]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysYmd(weekStart, i)),
    [weekStart]
  );
  const monthGrid = useMemo(() => buildMonthGridYmds(anchorDate), [anchorDate]);

  const activeRange = useMemo(() => {
    if (viewMode === "day") return { rangeStart: anchorDate, rangeEnd: anchorDate };
    if (viewMode === "week") return { rangeStart: weekStart, rangeEnd: addDaysYmd(weekStart, 6) };
    if (viewMode === "agenda") return { rangeStart: anchorDate, rangeEnd: addDaysYmd(anchorDate, 13) };
    return { rangeStart: monthGrid[0], rangeEnd: monthGrid[monthGrid.length - 1] };
  }, [viewMode, anchorDate, weekStart, monthGrid]);

  const occurrences = useMemo(() => {
    const expanded = expandTimetableClient(store.timetableEvents || [], activeRange);
    const q = searchQuery.trim().toLowerCase();
    return expanded.filter((occ) => {
      if (filterCourse !== "All" && occ.course !== filterCourse) return false;
      if (filterType !== "All" && occ.type !== filterType) return false;
      if (filterStatus !== "All" && occ.status !== filterStatus) return false;
      if (q && !`${occ.title} ${occ.course} ${occ.location || ""} ${occ.notes || ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [store.timetableEvents, activeRange, filterCourse, filterType, filterStatus, searchQuery]);

  const todayYmd = formatYmdLocal(new Date());
  const localStats = useMemo(() => {
    if (analyticsData) return analyticsData;
    const evs = store.timetableEvents || [];
    const totalBlocks = evs.length;
    const completedBlocks = evs.filter((e) => e.status === "completed").length;
    const plannedHours = Number(
      (evs.reduce((s, e) => s + Number(e.durationMin || 0), 0) / 60).toFixed(1)
    );
    const completedHours = Number(
      (
        evs
          .filter((e) => e.status === "completed")
          .reduce((s, e) => s + Number(e.actualDurationMin || e.durationMin || 0), 0) / 60
      ).toFixed(1)
    );
    return {
      totalBlocks,
      completedBlocks,
      plannedHours,
      completedHours,
      adherenceRate: totalBlocks ? Math.round((completedBlocks / totalBlocks) * 100) : 0,
    };
  }, [analyticsData, store.timetableEvents]);

  const resourcePoolByKind = useMemo(
    () => ({
      note: (store.notes || []).map((n) => ({ id: n.id, label: n.title, path: `/notes/${n.id}` })),
      flashcard_deck: (store.decks || []).map((d) => ({ id: d.id, label: d.title, path: `/flashcards/${d.id}/study` })),
      quiz: (store.quizzes || []).map((q) => ({ id: q.id, label: q.title, path: `/quizzes/${q.id}/run` })),
      rag_doc: (store.ragDocuments || []).map((r) => ({ id: r.id, label: r.title, path: "/rag" })),
      study_room: (store.studyRooms || []).map((rm) => ({ id: rm.id, label: rm.name, path: `/rooms/${rm.roomKey || rm.id}` })),
      focus_timer: [{ id: "pomodoro", label: "Focus Timer", path: "/timetable" }],
    }),
    [store.notes, store.decks, store.quizzes, store.ragDocuments, store.studyRooms]
  );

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
    const handleGeneratePlan = async () => {
      const parsedTopics = planTopicsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const fallbackTopics = examTasks.map((t) => t.title).slice(0, 6);
      const topics = parsedTopics.length
        ? parsedTopics
        : fallbackTopics.length
          ? fallbackTopics
          : ["Core Foundations", "Key Mechanisms", "Practice Problems", "Timed Mock Exam"];

      await generateAiExamPlan({
        examName: store.examPlan?.examName || "Upcoming Exam Plan",
        course: activeCourse,
        daysRemaining: store.examPlan?.daysRemaining || 7,
        hoursPerDay: 2.5,
        topics,
      });
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
              AI Exam Plan &amp; <span className="italic text-[#7c3aed]">Syllabus Tasks</span>
            </h1>
            <p className="text-sm text-[#686274]">
              {store.examPlan?.examName || "Create your exam roadmap"} ·{" "}
              {store.examPlan?.daysRemaining ? `${store.examPlan.daysRemaining} days remaining` : "No exam date set yet"}
            </p>
          </div>

          <button
            type="button"
            onClick={handleGeneratePlan}
            className="btn-violet px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            Generate AI Study Plan
          </button>
        </div>

        <div className="card-paper p-4">
          <input
            type="text"
            value={planTopicsInput}
            onChange={(e) => setPlanTopicsInput(e.target.value)}
            placeholder="Optional comma-separated exam topics (e.g., Sorting Algorithms, Graphs, Dynamic Programming)..."
            className="w-full px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
          />
        </div>

        <StudyPlanModeSelector
          mode={planMode}
          onSelectMode={(nextMode) => {
            setPlanMode(nextMode);
            const parsedTopics = planTopicsInput
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean);
            const topics = parsedTopics.length
              ? parsedTopics
              : examTasks.map((t) => t.title).slice(0, 6);
            setModeSchedulePreview(
              buildModeSchedule({
                topics,
                daysRemaining: store.examPlan?.daysRemaining || 7,
                mode: nextMode,
              })
            );
          }}
          topicMastery={topicMastery}
          tasks={examTasks}
          onOpenKnowledgeCheck={() => setKnowledgeCheckOpen(true)}
        />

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

            {examTasks.length === 0 ? (
              <p className="text-xs text-[#686274] py-4 text-center">
                No syllabus tasks yet. Add your first milestone below.
              </p>
            ) : (
              <div className="space-y-2">
                {examTasks.map((task) => (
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
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newTaskTitle.trim()) return;
                await addExamTask(newTaskTitle);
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
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926] whitespace-nowrap shrink-0">
                + Add Task
              </button>
            </form>
          </section>

          <aside className="lg:col-span-5 card-paper p-5 space-y-4">
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Day-by-Day Roadmap
            </h2>
            {(modeSchedulePreview || generatedDays).length === 0 ? (
              <p className="text-xs text-[#686274]">
                Click &ldquo;Generate AI Study Plan&rdquo; or pick a study mode above to allocate remaining syllabus modules cleanly before your exam.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(modeSchedulePreview || generatedDays).map((d) => (
                  <div key={d.day} className="p-3 rounded-xl bg-[#efe9fd]/45 border border-[#d9ccf8] text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-[#1c1926]">
                      <span>Day {d.day} · {d.focusMode}</span>
                      <span className="font-code-mono text-[#5b21b6]">{d.allocatedHours}h</span>
                    </div>
                    <p className="text-[#3e3a47]">{(d.topics || []).join(" · ")}</p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>

        <KnowledgeCheckModal
          open={knowledgeCheckOpen}
          onClose={() => setKnowledgeCheckOpen(false)}
          tasks={examTasks}
          decks={store.decks || []}
          onComplete={(res) => {
            setTopicMastery((prev) => ({ ...prev, ...(res.topicMasteryPatch || {}) }));
            if (res.recommendedMode) {
              setPlanMode(res.recommendedMode);
            }
          }}
        />
      </div>
    );
  }

  if (activeSection === "analytics") {
    const meanRetention = store.analytics?.meanRetention ?? 0;
    const cardsStabilized = store.analytics?.cardsStabilized ?? 0;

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
            {
              label: "Mean Retention",
              val: `${meanRetention}%`,
              sub: store.decks.length ? `Across ${store.decks.length} deck(s)` : "No reviews logged yet",
              cls: "text-[#059669]",
            },
            {
              label: "Cards Stabilized",
              val: `${cardsStabilized}`,
              sub: "SM-2 / FSRS v4",
              cls: "text-[#7c3aed]",
            },
            {
              label: "XP Mastery",
              val: `${store.xp}`,
              sub: `Level ${store.level} Scholar`,
              cls: "text-[#1c1926]",
            },
          ].map((stat) => (
            <div key={stat.label} className="card-paper p-5 space-y-1">
              <p className="text-xs font-code-mono uppercase text-[#686274]">{stat.label}</p>
              <p className={`font-display-serif text-3xl font-bold ${stat.cls}`}>{stat.val}</p>
              <p className="text-xs text-[#686274]">{stat.sub}</p>
            </div>
          ))}
        </div>

        <StreakFreezeBadge streakFreeze={store.analytics?.streakFreeze} fallbackStreak={store.streakDays} />
        <StudyHeatmapCard entries={store.analytics?.heatmap || []} freezeDates={store.analytics?.streakFreeze?.freezeDates || []} />

        <section className="card-paper p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Academic Citation &amp; DOI Lookup
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await searchAcademicDois(doiQuery);
              }}
              className="flex gap-2 w-full sm:w-auto"
            >
              <div className="relative flex-1 sm:w-72">
                <Search className="w-4 h-4 text-[#686274] absolute left-3 top-2.5" />
                <input
                  type="search"
                  value={doiQuery}
                  onChange={(e) => setDoiQuery(e.target.value)}
                  placeholder="Search DOI or paper title..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
                />
              </div>
              <button type="submit" className="px-3 py-2 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold">
                Search
              </button>
            </form>
          </div>

          {filteredDois.length === 0 ? (
            <p className="text-xs text-[#686274] py-4 text-center">
              No saved citations yet. Search Crossref/OpenAlex DOIs above to pin papers to your RAG workspace.
            </p>
          ) : (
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
                      onClick={() => togglePinDoi(paper)}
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
          )}
        </section>
      </div>
    );
  }

  // --- Timetable Helpers ---
  const navigateRange = (dir) => {
    const delta = viewMode === "day" ? 1 : viewMode === "month" ? 28 : 7;
    setAnchorDate((prev) => addDaysYmd(prev, dir * delta));
  };

  const openCreateModal = (prefill = {}) => {
    setEditingEvent(null);
    setFormState({
      title: prefill.title || "",
      course: prefill.course || (activeCourse !== "All Courses" ? activeCourse : ""),
      startDate: prefill.startDate || anchorDate,
      time: prefill.time || "16:00",
      durationMin: prefill.durationMin || 45,
      allDay: false,
      type: prefill.type || "study_block",
      status: "scheduled",
      location: "",
      notes: "",
      reminderMin: 10,
      recurrenceFreq: "none",
      recurrenceEndDate: "",
      recurrenceByDay: [],
      linkedKind: "none",
      linkedResourceId: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (occ) => {
    const base = (store.timetableEvents || []).find((e) => e.id === occ.id) || occ;
    setEditingEvent({ ...base, instanceDate: occ.occurrenceDate || base.startDate });
    setFormState({
      title: base.title || "",
      course: base.course || "",
      startDate: occ.occurrenceDate || base.startDate || anchorDate,
      time: base.time || "16:00",
      durationMin: base.durationMin || 45,
      allDay: Boolean(base.allDay),
      type: base.type || "study_block",
      status: base.status || "scheduled",
      location: base.location || "",
      notes: base.notes || "",
      reminderMin: base.reminderMin ?? 10,
      recurrenceFreq: base.recurrence?.freq || "none",
      recurrenceEndDate: base.recurrence?.endDate || "",
      recurrenceByDay: base.recurrence?.byDay || [],
      linkedKind: base.linkedResource?.kind || "none",
      linkedResourceId: base.linkedResource?.resourceId || "",
    });
    setModalOpen(true);
  };

  const buildPayloadFromForm = (force = false) => {
    const pool = resourcePoolByKind[formState.linkedKind] || [];
    const chosen = pool.find((x) => x.id === formState.linkedResourceId);
    return {
      title: formState.title.trim(),
      course: formState.course || activeCourse,
      startDate: formState.startDate,
      day: getDayOfWeekYmd(formState.startDate),
      time: formState.time,
      durationMin: Number(formState.durationMin || 45),
      allDay: Boolean(formState.allDay),
      type: formState.type,
      status: formState.status,
      location: formState.location.trim(),
      notes: formState.notes.trim(),
      reminderMin: Number(formState.reminderMin || 0),
      recurrence: {
        freq: formState.recurrenceFreq,
        interval: 1,
        byDay: formState.recurrenceByDay,
        endDate: formState.recurrenceEndDate || null,
      },
      linkedResource:
        formState.linkedKind !== "none" && chosen
          ? {
              kind: formState.linkedKind,
              resourceId: chosen.id,
              label: chosen.label,
              deepLinkPath: chosen.path,
            }
          : null,
      force,
    };
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (!formState.title.trim()) return;
    const payload = buildPayloadFromForm(false);

    if (editingEvent) {
      const isRecurring =
        editingEvent.recurrence?.freq && editingEvent.recurrence.freq !== "none";
      if (isRecurring) {
        setScopePrompt({
          mode: "edit",
          event: editingEvent,
          instanceDate: editingEvent.instanceDate,
          patch: payload,
        });
        setModalOpen(false);
        return;
      }
      const res = await updateTimetableEvent(editingEvent.id, payload);
      if (res?.conflict) {
        setConflictBanner({
          isEdit: true,
          eventId: editingEvent.id,
          payload,
          scopeOpts: {},
          conflicts: res.conflicts,
          message: res.message,
        });
      }
      setModalOpen(false);
      return;
    }

    const res = await addTimetableEvent(payload);
    if (res?.conflict) {
      setConflictBanner({
        isEdit: false,
        payload,
        conflicts: res.conflicts,
        message: res.message,
      });
    }
    setModalOpen(false);
  };

  const handleRequestDelete = async (occ) => {
    const isRecurring = occ.recurrence?.freq && occ.recurrence.freq !== "none";
    if (isRecurring) {
      setScopePrompt({
        mode: "delete",
        event: occ,
        instanceDate: occ.occurrenceDate || occ.startDate,
      });
      return;
    }
    await deleteTimetableEvent(occ.id);
  };

  const handleConfirmScope = async (scope) => {
    if (!scopePrompt) return;
    if (scopePrompt.mode === "delete") {
      await deleteTimetableEvent(scopePrompt.event.id, {
        scope,
        instanceDate: scopePrompt.instanceDate,
      });
    } else if (scopePrompt.mode === "edit") {
      const res = await updateTimetableEvent(scopePrompt.event.id, scopePrompt.patch, {
        scope,
        instanceDate: scopePrompt.instanceDate,
      });
      if (res?.conflict) {
        setConflictBanner({
          isEdit: true,
          eventId: scopePrompt.event.id,
          payload: scopePrompt.patch,
          scopeOpts: { scope, instanceDate: scopePrompt.instanceDate },
          conflicts: res.conflicts,
          message: res.message,
        });
      }
    }
    setScopePrompt(null);
  };

  const handleForceScheduleAnyway = async () => {
    if (!conflictBanner) return;
    const forcedPayload = { ...conflictBanner.payload, force: true };
    if (conflictBanner.isEdit) {
      await updateTimetableEvent(conflictBanner.eventId, forcedPayload, conflictBanner.scopeOpts || {});
    } else {
      await addTimetableEvent(forcedPayload);
    }
    setConflictBanner(null);
  };

  const handleOpenFreeSlots = async () => {
    setFreeSlotsOpen(true);
    setFreeSlotsLoading(true);
    const res = await fetchFreeSlots({
      from: anchorDate,
      to: addDaysYmd(anchorDate, 6),
      durationMin: freeSlotDuration,
    });
    setFreeSlotsResult(res || { slots: [], diagnostics: null });
    setFreeSlotsLoading(false);
  };

  const handleRunAutoPreview = async () => {
    setAutoLoading(true);
    const res = await previewAutoSchedule({
      from: anchorDate,
      to: addDaysYmd(anchorDate, 6),
      ...autoOpts,
    });
    setAutoPreview(res);
    setAutoLoading(false);
  };

  const handleCommitAuto = async () => {
    if (!autoPreview?.previewBlocks?.length) return;
    await commitAutoSchedule(autoPreview.previewBlocks);
    setAutoPreview(null);
    setAutoModalOpen(false);
  };

  const handleImportIcsSubmit = async (e) => {
    e.preventDefault();
    if (!icsImportText.trim()) return;
    const res = await importTimetableIcs(icsImportText, { force: icsForceImport });
    setIcsImportResult(res);
  };

  const renderBlockCard = (occ, compact = false, idx = 0) => {
    const meta = EVENT_TYPE_META[occ.type] || EVENT_TYPE_META.study_block;
    const isFocused = activeFocusBlockId === occ.id;
    const isCompleted = occ.status === "completed";
    return (
      <div
        key={occ.instanceKey || `${occ.id}-${occ.occurrenceDate || occ.startDate || ""}-${idx}`}
        className={`rounded-xl border p-3 transition-all ${
          isCompleted
            ? "bg-emerald-50/60 border-emerald-200"
            : isFocused
              ? "bg-[#efe9fd] border-[#7c3aed] ring-1 ring-[#7c3aed]"
              : "bg-white border-[#e9e4d9] hover:border-[#7c3aed]/50"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="px-2 py-0.5 rounded-full text-[11px] font-code-mono font-semibold"
              style={{ backgroundColor: meta.bg, color: meta.color }}
            >
              {occ.allDay ? "All day" : occ.time}
            </span>
            <span className="text-[11px] font-code-mono text-[#686274]">
              {occ.durationMin}m
            </span>
            {occ.recurrence?.freq && occ.recurrence.freq !== "none" && (
              <span title={`Repeats ${occ.recurrence.freq}`} className="text-[#7c3aed]">
                <Repeat className="w-3 h-3" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              title={isCompleted ? "Mark scheduled" : "Mark completed"}
              aria-label={`Complete ${occ.title}`}
              onClick={() =>
                updateTimetableEvent(occ.id, {
                  status: isCompleted ? "scheduled" : "completed",
                  completedAt: isCompleted ? null : new Date().toISOString(),
                })
              }
              className={`${isCompleted ? "text-[#059669]" : "text-[#686274] hover:text-[#059669]"}`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Start Focus Timer"
              aria-label={`Focus ${occ.title}`}
              onClick={() => startFocusForBlock(occ)}
              className="text-[#d97706] hover:text-[#b45309]"
            >
              <Timer className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Edit block"
              aria-label={`Edit ${occ.title}`}
              onClick={() => openEditModal(occ)}
              className="text-[#686274] hover:text-[#7c3aed]"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${occ.title}`}
              onClick={() => handleRequestDelete(occ)}
              className="text-rose-500 hover:text-rose-700"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <h3 className={`mt-1.5 font-display-serif font-semibold text-[#1c1926] ${compact ? "text-sm" : "text-base"} ${isCompleted ? "line-through text-[#686274]" : ""}`}>
          {occ.title}
        </h3>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#686274]">
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {occ.course}
            {occ.location ? ` · ${occ.location}` : ""}
          </span>
          <div className="flex items-center gap-2">
            {occ.linkedResource?.deepLinkPath && (
              <button
                type="button"
                onClick={() => navigate(occ.linkedResource.deepLinkPath)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5b21b6] hover:underline"
              >
                <Link2 className="w-3 h-3" />
                {occ.linkedResource.label || "Open"}
              </button>
            )}
            <a
              href={buildGoogleCalendarUrl(occ)}
              target="_blank"
              rel="noreferrer"
              title="Add to Google Calendar"
              className="inline-flex items-center gap-0.5 text-[11px] text-[#686274] hover:text-[#7c3aed]"
            >
              <ExternalLink className="w-3 h-3" />
              GCal
            </a>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Study <span className="italic text-[#7c3aed]">Timetable &amp; .ics Hub</span>
          </h1>
          <p className="text-sm text-[#686274]">
            Schedule recurring sessions, auto-pack study gaps, sync Focus Timer, and export .ics calendars.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={toggleTimer}
            className="px-3 py-2 rounded-xl bg-[#fff4cb] border border-[#f5d061] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5"
          >
            <Timer className="w-4 h-4 text-[#d97706]" />
            Start Focus Block
          </button>
          <button
            type="button"
            onClick={handleOpenFreeSlots}
            className="px-3 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
          >
            <Clock className="w-4 h-4 text-[#7c3aed]" />
            Free Slots
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoPreview(null);
              setAutoModalOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-[#efe9fd] border border-[#d9ccf8] text-xs font-semibold text-[#5b21b6] inline-flex items-center gap-1.5"
          >
            <Wand2 className="w-4 h-4" />
            Auto-Schedule
          </button>
          <button
            type="button"
            onClick={() => {
              setIcsImportResult(null);
              setIcsImportOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5 hover:border-[#7c3aed]"
          >
            <Upload className="w-4 h-4 text-[#7c3aed]" />
            Import .ics
          </button>
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="btn-violet px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export .ics Calendar
          </button>
          <button
            type="button"
            onClick={() => window.print?.()}
            aria-label="Print Timetable"
            className="px-2.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs text-[#686274] hover:text-[#1c1926]"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Adherence Analytics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card-paper p-3.5">
          <p className="text-[11px] font-code-mono uppercase text-[#686274]">Adherence Rate</p>
          <p className="font-display-serif text-2xl font-bold text-[#7c3aed]">{localStats.adherenceRate}%</p>
        </div>
        <div className="card-paper p-3.5">
          <p className="text-[11px] font-code-mono uppercase text-[#686274]">Completed Blocks</p>
          <p className="font-display-serif text-2xl font-bold text-[#059669]">
            {localStats.completedBlocks} / {localStats.totalBlocks}
          </p>
        </div>
        <div className="card-paper p-3.5">
          <p className="text-[11px] font-code-mono uppercase text-[#686274]">Study Hours</p>
          <p className="font-display-serif text-2xl font-bold text-[#1c1926]">
            {localStats.completedHours}h / {localStats.plannedHours}h
          </p>
        </div>
        <div className="card-paper p-3.5">
          <p className="text-[11px] font-code-mono uppercase text-[#686274]">Active Focus</p>
          <p className="font-display-serif text-base font-semibold text-[#1c1926] truncate mt-1">
            {activeFocusBlockId
              ? store.timetableEvents.find((e) => e.id === activeFocusBlockId)?.title || "Running"
              : "Idle"}
          </p>
        </div>
      </div>

      {/* 409 Conflict Banner */}
      {conflictBanner && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Schedule Overlap Detected</p>
              <p>{conflictBanner.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleForceScheduleAnyway}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
            >
              Schedule Anyway
            </button>
            <button
              type="button"
              onClick={() => setConflictBanner(null)}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Quick-Add Bar */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!evTitle.trim()) return;
          const startDate =
            (viewMode === "week"
              ? weekDays.find((d) => getDayOfWeekYmd(d) === evDay)
              : null) || resolveNextDateForWeekday(evDay, anchorDate);
          const res = await addTimetableEvent({
            title: evTitle.trim(),
            course: activeCourse,
            day: evDay,
            startDate,
            time: evTime,
            durationMin: Number(evDuration),
            type: evType,
          });
          if (res?.conflict) {
            setConflictBanner({
              isEdit: false,
              payload: {
                title: evTitle.trim(),
                course: activeCourse,
                day: evDay,
                startDate,
                time: evTime,
                durationMin: Number(evDuration),
                type: evType,
              },
              conflicts: res.conflicts,
              message: res.message,
            });
            return;
          }
          setEvTitle("");
        }}
        className="card-paper p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center print:hidden"
      >
        <input
          type="text"
          value={evTitle}
          onChange={(e) => setEvTitle(e.target.value)}
          placeholder="New study block title..."
          className="sm:col-span-4 px-3.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
        />
        <div className="sm:col-span-5 flex flex-wrap gap-2">
          <select
            value={evDay}
            onChange={(e) => setEvDay(e.target.value)}
            aria-label="Quick add weekday"
            className="px-2.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          >
            {WEEKDAYS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <input
            type="text"
            value={evTime}
            onChange={(e) => setEvTime(e.target.value)}
            aria-label="Quick add time"
            className="w-20 px-2.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
          />
          <select
            value={evDuration}
            onChange={(e) => setEvDuration(Number(e.target.value))}
            aria-label="Quick add duration"
            className="px-2.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
          >
            {DURATION_PRESETS.map((m) => (
              <option key={m} value={m}>{m}m</option>
            ))}
          </select>
          <select
            value={evType}
            onChange={(e) => setEvType(e.target.value)}
            aria-label="Quick add type"
            className="px-2.5 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          >
            {Object.entries(EVENT_TYPE_META).map(([k, meta]) => (
              <option key={k} value={k}>{meta.label}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3 flex gap-2">
          <button type="submit" className="flex-1 btn-violet py-2 px-3 text-xs inline-flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" />
            Add Block
          </button>
          <button
            type="button"
            onClick={() => openCreateModal({ title: evTitle.trim() })}
            className="px-3 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926]"
          >
            More
          </button>
        </div>
      </form>

      {/* View Switcher, Date Nav & Filters */}
      <div className="card-paper p-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-1 bg-[#fbfaf6] p-1 rounded-xl border border-[#e9e4d9]">
          {[
            { id: "week", label: "Week" },
            { id: "day", label: "Day" },
            { id: "agenda", label: "Agenda" },
            { id: "month", label: "Month" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === tab.id
                  ? "bg-[#7c3aed] text-white"
                  : "text-[#686274] hover:text-[#1c1926]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous range"
            onClick={() => navigateRange(-1)}
            className="p-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] hover:border-[#7c3aed]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(todayYmd)}
            className="px-2.5 py-1 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-semibold"
          >
            Today
          </button>
          <span className="text-xs font-code-mono text-[#1c1926] px-1">
            {activeRange.rangeStart} — {activeRange.rangeEnd}
          </span>
          <button
            type="button"
            aria-label="Next range"
            onClick={() => navigateRange(1)}
            className="p-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] hover:border-[#7c3aed]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter blocks..."
            className="w-36 px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          />
          <select
            value={filterCourse}
            onChange={(e) => setFilterCourse(e.target.value)}
            aria-label="Filter by course"
            className="px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          >
            {courseOptions.map((c) => (
              <option key={c} value={c}>{c === "All" ? "All Courses" : c}</option>
            ))}
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            aria-label="Filter by type"
            className="px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          >
            <option value="All">All Types</option>
            {Object.entries(EVENT_TYPE_META).map(([k, meta]) => (
              <option key={k} value={k}>{meta.label}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="Filter by status"
            className="px-2.5 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
          >
            <option value="All">All Status</option>
            <option value="scheduled">Scheduled</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="missed">Missed</option>
            <option value="skipped">Skipped</option>
          </select>
        </div>
      </div>

      {/* Empty State vs 4 Synchronized Views */}
      {store.timetableEvents.length === 0 ? (
        <div className="card-paper p-8 text-center space-y-2">
          <p className="font-display-serif text-lg font-semibold text-[#1c1926]">No study blocks scheduled yet</p>
          <p className="text-xs text-[#686274]">
            Add your first study block above, import an .ics file, or run Auto-Schedule to fill your week.
          </p>
        </div>
      ) : viewMode === "week" ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((ymd) => {
            const dayOccs = occurrences.filter((o) => o.occurrenceDate === ymd);
            const isToday = ymd === todayYmd;
            return (
              <div
                key={ymd}
                className={`card-paper p-3 space-y-2.5 min-h-[200px] ${
                  isToday ? "ring-2 ring-[#7c3aed]/50 bg-[#efe9fd]/20" : ""
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#e9e4d9] pb-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(ymd);
                      setViewMode("day");
                    }}
                    className="text-left hover:text-[#7c3aed]"
                  >
                    <p className="text-xs font-code-mono font-bold text-[#1c1926]">
                      {getDayOfWeekYmd(ymd)}
                    </p>
                    <p className="text-[11px] text-[#686274]">{ymd.slice(5)}</p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Add block on ${ymd}`}
                    onClick={() => openCreateModal({ startDate: ymd })}
                    className="p-1 rounded-lg hover:bg-[#efe9fd] text-[#7c3aed]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-2">
                  {dayOccs.length === 0 ? (
                    <p className="text-[11px] text-[#686274]/70 py-4 text-center">Open day</p>
                  ) : (
                    dayOccs.map((occ, idx) => renderBlockCard(occ, true, idx))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "day" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 card-paper p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                {getDayOfWeekYmd(anchorDate)} · {anchorDate}
              </h2>
              <button
                type="button"
                onClick={() => openCreateModal({ startDate: anchorDate })}
                className="px-3 py-1.5 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add to Day
              </button>
            </div>
            {occurrences.length === 0 ? (
              <p className="text-xs text-[#686274] py-8 text-center">
                No blocks scheduled on {anchorDate}.
              </p>
            ) : (
              <div className="space-y-2.5">{occurrences.map((occ, idx) => renderBlockCard(occ, false, idx))}</div>
            )}
          </div>
          <aside className="lg:col-span-4 card-paper p-5 space-y-3">
            <h3 className="font-display-serif text-base font-semibold text-[#1c1926]">
              Day&apos;s Queue
            </h3>
            {occurrences.filter((o) => o.status !== "completed" && o.status !== "skipped").length === 0 ? (
              <p className="text-xs text-[#686274]">All blocks for this day are cleared.</p>
            ) : (
              <div className="space-y-2">
                {occurrences
                  .filter((o) => o.status !== "completed" && o.status !== "skipped")
                  .map((occ, idx) => (
                    <div key={occ.instanceKey || `${occ.id}-q-${idx}`} className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#1c1926]">{occ.title}</p>
                        <p className="text-[11px] font-code-mono text-[#686274]">
                          {occ.time} · {occ.durationMin}m
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => startFocusForBlock(occ)}
                        className="px-2.5 py-1 rounded-lg bg-[#fff4cb] text-xs font-semibold text-[#1c1926]"
                      >
                        Focus
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </aside>
        </div>
      ) : viewMode === "agenda" ? (
        <div className="card-paper p-5 space-y-4">
          <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
            Upcoming 14-Day Agenda
          </h2>
          {occurrences.length === 0 ? (
            <p className="text-xs text-[#686274] py-6 text-center">No matching blocks in this 14-day window.</p>
          ) : (
            <div className="space-y-2.5">{occurrences.map((occ, idx) => renderBlockCard(occ, false, idx))}</div>
          )}
        </div>
      ) : (
        <div className="card-paper p-4 space-y-2">
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-code-mono font-semibold text-[#686274]">
            {WEEKDAYS.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {monthGrid.map((ymd) => {
              const dayOccs = occurrences.filter((o) => o.occurrenceDate === ymd);
              const inMonth = ymd.slice(0, 7) === anchorDate.slice(0, 7);
              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => {
                    setAnchorDate(ymd);
                    setViewMode("day");
                  }}
                  className={`min-h-[82px] p-2 rounded-xl border text-left transition-colors ${
                    ymd === todayYmd
                      ? "border-[#7c3aed] bg-[#efe9fd]/35"
                      : inMonth
                        ? "border-[#e9e4d9] bg-white hover:border-[#7c3aed]/50"
                        : "border-[#e9e4d9]/50 bg-[#fbfaf6] opacity-60"
                  }`}
                >
                  <p className="text-[11px] font-code-mono font-semibold text-[#1c1926]">{Number(ymd.slice(8))}</p>
                  <div className="mt-1 space-y-1">
                    {dayOccs.slice(0, 2).map((o, idx) => (
                      <div
                        key={o.instanceKey || `${o.id}-m-${idx}`}
                        className="truncate px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#efe9fd] text-[#5b21b6]"
                      >
                        {o.time} {o.title}
                      </div>
                    ))}
                    {dayOccs.length > 2 && (
                      <p className="text-[10px] text-[#686274]">+{dayOccs.length - 2} more</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ICS Export Output */}
      {icsPreviewOpen && (
        <pre
          aria-label="ICS Calendar Export Output"
          className="p-4 rounded-xl bg-[#1c1926] text-emerald-300 text-xs font-code-mono overflow-x-auto"
        >
          {icsString}
        </pre>
      )}

      {/* Create / Edit Block Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="bg-white border border-[#e9e4d9] rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display-serif text-xl font-semibold text-[#1c1926]">
                {editingEvent ? "Edit Study Block" : "Create Study Block"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close modal">
                <X className="w-4 h-4 text-[#686274]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                value={formState.title}
                onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                placeholder="Block title"
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-sm"
              />
              <input
                type="text"
                value={formState.course}
                onChange={(e) => setFormState((s) => ({ ...s, course: e.target.value }))}
                placeholder="Course"
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              />
              <select
                value={formState.type}
                onChange={(e) => setFormState((s) => ({ ...s, type: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              >
                {Object.entries(EVENT_TYPE_META).map(([k, m]) => (
                  <option key={k} value={k}>{m.label}</option>
                ))}
              </select>
              <input
                type="date"
                value={formState.startDate}
                onChange={(e) => setFormState((s) => ({ ...s, startDate: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              />
              <div className="flex gap-2">
                <input
                  type="time"
                  value={formState.time}
                  onChange={(e) => setFormState((s) => ({ ...s, time: e.target.value }))}
                  disabled={formState.allDay}
                  className="flex-1 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
                />
                <input
                  type="number"
                  min={5}
                  max={720}
                  value={formState.durationMin}
                  onChange={(e) => setFormState((s) => ({ ...s, durationMin: Number(e.target.value) }))}
                  className="w-20 px-2 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
                />
              </div>

              <select
                value={formState.recurrenceFreq}
                onChange={(e) => setFormState((s) => ({ ...s, recurrenceFreq: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
                <option value="monthly">Monthly</option>
              </select>

              <select
                value={formState.reminderMin}
                onChange={(e) => setFormState((s) => ({ ...s, reminderMin: Number(e.target.value) }))}
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              >
                <option value={0}>No reminder</option>
                <option value={5}>5 min before</option>
                <option value={10}>10 min before</option>
                <option value={15}>15 min before</option>
                <option value={30}>30 min before</option>
              </select>

              <select
                value={formState.linkedKind}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, linkedKind: e.target.value, linkedResourceId: "" }))
                }
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              >
                <option value="none">No linked resource</option>
                <option value="note">Note</option>
                <option value="flashcard_deck">Flashcard Deck</option>
                <option value="quiz">Quiz</option>
                <option value="rag_doc">RAG Notebook</option>
                <option value="study_room">Study Room</option>
                <option value="focus_timer">Focus Timer</option>
              </select>

              {formState.linkedKind !== "none" && (
                <select
                  value={formState.linkedResourceId}
                  onChange={(e) => setFormState((s) => ({ ...s, linkedResourceId: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
                >
                  <option value="">Select resource...</option>
                  {(resourcePoolByKind[formState.linkedKind] || []).map((r) => (
                    <option key={r.id} value={r.id}>{r.label}</option>
                  ))}
                </select>
              )}

              <input
                type="text"
                value={formState.location}
                onChange={(e) => setFormState((s) => ({ ...s, location: e.target.value }))}
                placeholder="Location or room (optional)"
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              />
              <textarea
                rows={2}
                value={formState.notes}
                onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                placeholder="Session notes (optional)"
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-violet px-4 py-2 text-xs">
                Save Block
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Recurring Series Scope Prompt */}
      {scopePrompt && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e9e4d9] rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              {scopePrompt.mode === "delete" ? "Delete Recurring Block" : "Edit Recurring Block"}
            </h3>
            <p className="text-xs text-[#686274]">
              Apply this change to just this date ({scopePrompt.instanceDate}), this and following dates, or the entire series?
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleConfirmScope("this")}
                className="w-full py-2 px-3 rounded-xl border border-[#e9e4d9] text-xs font-semibold text-left hover:border-[#7c3aed]"
              >
                This occurrence only
              </button>
              <button
                type="button"
                onClick={() => handleConfirmScope("following")}
                className="w-full py-2 px-3 rounded-xl border border-[#e9e4d9] text-xs font-semibold text-left hover:border-[#7c3aed]"
              >
                This &amp; following occurrences
              </button>
              <button
                type="button"
                onClick={() => handleConfirmScope("all")}
                className="w-full py-2 px-3 rounded-xl border border-[#e9e4d9] text-xs font-semibold text-left hover:border-[#7c3aed]"
              >
                Entire series
              </button>
            </div>
            <button
              type="button"
              onClick={() => setScopePrompt(null)}
              className="w-full py-1.5 text-xs text-[#686274]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Smart Free-Slot Finder Modal */}
      {freeSlotsOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e9e4d9] rounded-2xl max-w-md w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                Smart Free-Slot Finder
              </h3>
              <button type="button" onClick={() => setFreeSlotsOpen(false)} aria-label="Close free slots">
                <X className="w-4 h-4 text-[#686274]" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={freeSlotDuration}
                onChange={(e) => setFreeSlotDuration(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs"
              >
                {DURATION_PRESETS.map((m) => (
                  <option key={m} value={m}>{m} min gap</option>
                ))}
              </select>
              <button type="button" onClick={handleOpenFreeSlots} className="btn-violet px-3 py-1.5 text-xs">
                Scan Week
              </button>
            </div>
            {freeSlotsLoading ? (
              <p className="text-xs text-[#686274]">Scanning free gaps...</p>
            ) : freeSlotsResult.slots.length === 0 ? (
              <p className="text-xs text-[#686274]">No open slots found for this duration.</p>
            ) : (
              <div className="space-y-2">
                {freeSlotsResult.slots.slice(0, 10).map((slot, idx) => (
                  <div key={`${slot.startDate}-${slot.time}-${idx}`} className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#1c1926]">{slot.day} {slot.startDate} · {slot.time}</p>
                      <p className="text-[#686274]">{slot.availableGapMin}m open window</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFreeSlotsOpen(false);
                        openCreateModal({ startDate: slot.startDate, time: slot.time, durationMin: freeSlotDuration });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#efe9fd] text-[#5b21b6] font-semibold"
                    >
                      Schedule Here
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Auto-Scheduler Modal */}
      {autoModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#e9e4d9] rounded-2xl max-w-lg w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                Auto-Schedule Study Week
              </h3>
              <button type="button" onClick={() => setAutoModalOpen(false)} aria-label="Close auto-scheduler">
                <X className="w-4 h-4 text-[#686274]" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <select
                value={autoOpts.preferredWindow}
                onChange={(e) => setAutoOpts((o) => ({ ...o, preferredWindow: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              >
                <option value="any">Any time (07:00–23:00)</option>
                <option value="morning">Morning (06:00–12:00)</option>
                <option value="afternoon">Afternoon (12:00–17:30)</option>
                <option value="evening">Evening (17:30–23:00)</option>
              </select>
              <select
                value={autoOpts.dailyCapMin}
                onChange={(e) => setAutoOpts((o) => ({ ...o, dailyCapMin: Number(e.target.value) }))}
                className="px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6]"
              >
                <option value={120}>Max 2h / day</option>
                <option value={240}>Max 4h / day</option>
                <option value={360}>Max 6h / day</option>
              </select>
              <label className="col-span-2 flex items-center gap-2 text-xs text-[#1c1926]">
                <input
                  type="checkbox"
                  checked={autoOpts.useAi}
                  onChange={(e) => setAutoOpts((o) => ({ ...o, useAi: e.target.checked }))}
                />
                Optimize with AI (reorders priorities; deterministic fallback if offline)
              </label>
            </div>

            <button
              type="button"
              onClick={handleRunAutoPreview}
              disabled={autoLoading}
              className="w-full btn-violet py-2 text-xs"
            >
              {autoLoading ? "Computing Schedule..." : "Generate Preview"}
            </button>

            {autoPreview && (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#1c1926]">
                  Preview ({autoPreview.previewBlocks?.length || 0} blocks · {autoPreview.meta?.totalScheduledMin || 0} min)
                </p>
                <div className="space-y-2">
                  {(autoPreview.previewBlocks || []).map((b, i) => (
                    <div key={i} className="p-2.5 rounded-xl border border-dashed border-[#7c3aed] bg-[#efe9fd]/35 text-xs flex justify-between">
                      <span className="font-semibold text-[#1c1926]">{b.title}</span>
                      <span className="font-code-mono text-[#5b21b6]">{b.startDate} {b.time} ({b.durationMin}m)</span>
                    </div>
                  ))}
                </div>
                {autoPreview.previewBlocks?.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCommitAuto}
                    className="w-full py-2 rounded-xl bg-[#059669] text-white text-xs font-semibold"
                  >
                    Commit to Timetable
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* .ics Import Modal */}
      {icsImportOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleImportIcsSubmit}
            className="bg-white border border-[#e9e4d9] rounded-2xl max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display-serif text-lg font-semibold text-[#1c1926]">
                Import .ics Calendar
              </h3>
              <button type="button" onClick={() => setIcsImportOpen(false)} aria-label="Close ICS import">
                <X className="w-4 h-4 text-[#686274]" />
              </button>
            </div>
            <input
              type="file"
              accept=".ics,text/calendar"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const txt = await file.text();
                setIcsImportText(txt);
              }}
              className="text-xs"
            />
            <textarea
              rows={5}
              value={icsImportText}
              onChange={(e) => setIcsImportText(e.target.value)}
              placeholder="Paste BEGIN:VCALENDAR ... END:VCALENDAR content..."
              className="w-full px-3 py-2 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
            />
            <label className="flex items-center gap-2 text-xs text-[#1c1926]">
              <input
                type="checkbox"
                checked={icsForceImport}
                onChange={(e) => setIcsForceImport(e.target.checked)}
              />
              Force import overlapping events
            </label>
            {icsImportResult && (
              <div className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-xs space-y-1">
                <p className="font-semibold text-[#059669]">
                  Imported {icsImportResult.importedCount} event(s)
                </p>
                {icsImportResult.skippedConflicts?.length > 0 && (
                  <p className="text-amber-700">
                    Skipped {icsImportResult.skippedConflicts.length} conflicting event(s).
                  </p>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIcsImportOpen(false)}
                className="px-3 py-2 rounded-xl bg-[#f3efe6] text-xs font-semibold"
              >
                Close
              </button>
              <button type="submit" className="btn-violet px-4 py-2 text-xs">
                Import .ics
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
