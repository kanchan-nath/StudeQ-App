import { Flame, Gauge, BookOpen, Timer } from "lucide-react";
import { STUDY_PLAN_MODES, computeMasteryStats } from "../../lib/studyPlanModes.js";

const MODE_ICONS = {
  cram: Flame,
  standard: Gauge,
  comprehensive: BookOpen,
};

export default function StudyPlanModeSelector({
  mode = "standard",
  onSelectMode,
  topicMastery = {},
  tasks = [],
  onOpenKnowledgeCheck,
}) {
  const stats = computeMasteryStats(topicMastery, tasks);

  return (
    <section
      aria-label="Study Plan Mode and Mastery"
      className="card-paper p-5 space-y-4 border-[#d9ccf8]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-code-mono uppercase tracking-wider text-[#7c3aed]">
            ADAPTIVE STUDY PLAN MODE
          </span>
          <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
            Mastery: <span className="text-[#7c3aed]">{stats.overallMastery}%</span>{" "}
            <span className="text-xs font-normal text-[#686274]">
              ({stats.masteredCount}/{stats.totalTopics} topics mastered)
            </span>
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenKnowledgeCheck}
          className="px-3.5 py-2 rounded-xl bg-[#efe9fd] border border-[#d9ccf8] text-[#5b21b6] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#d9ccf8]/50"
        >
          <Timer className="w-3.5 h-3.5" />
          3-Min Knowledge Check
        </button>
      </div>

      <div className="h-2 rounded-full bg-[#efe9fd] overflow-hidden">
        <div
          className="h-full bg-[#059669] transition-all"
          style={{ width: `${stats.overallMastery}%` }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {STUDY_PLAN_MODES.map((m) => {
          const Icon = MODE_ICONS[m.id] || Gauge;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectMode?.(m.id)}
              className={`p-3.5 rounded-xl border text-left space-y-1.5 transition-colors ${
                active
                  ? "bg-[#efe9fd]/70 border-[#7c3aed]"
                  : "bg-[#fbfaf6] border-[#e9e4d9] hover:border-[#7c3aed]/60"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1c1926] inline-flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-[#7c3aed]" />
                  {m.label}
                </span>
                <span className="text-[10px] font-code-mono px-2 py-0.5 rounded-full bg-white text-[#5b21b6] border border-[#d9ccf8]">
                  {m.badge}
                </span>
              </div>
              <p className="text-[11px] text-[#686274] leading-snug">{m.desc}</p>
            </button>
          );
        })}
      </div>

      {stats.weakTopics.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-code-mono text-[#d97706] font-semibold">
            Focus Weak Spots:
          </span>
          {stats.weakTopics.map((w) => (
            <span
              key={w.topic}
              className="px-2 py-0.5 rounded-full bg-[#fffbeb] border border-amber-200 text-[11px] text-[#d97706] font-medium"
            >
              {w.topic} ({w.score}%)
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
