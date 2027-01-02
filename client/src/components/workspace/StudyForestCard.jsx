import { useMemo } from "react";
import { Trees } from "lucide-react";
import { buildStudyForestState } from "../../lib/studyForest.js";

function TreeSvg({ stage }) {
  if (stage === "empty") {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
        <ellipse cx="24" cy="40" rx="13" ry="3.5" fill="#f3efe6" stroke="#e9e4d9" strokeWidth="1" />
        <circle cx="24" cy="36" r="2" fill="#d9ccf8" />
      </svg>
    );
  }
  if (stage === "seedling") {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
        <ellipse cx="24" cy="40" rx="13" ry="3.5" fill="#ecfdf5" />
        <path d="M24 39V26" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M24 29C19 29 17 24 19 21C22 21 24 25 24 29Z" fill="#10b981" />
        <path d="M24 27C29 27 31 22 29 19C26 19 24 23 24 27Z" fill="#059669" />
      </svg>
    );
  }
  if (stage === "sapling") {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
        <ellipse cx="24" cy="41" rx="14" ry="3.5" fill="#ecfdf5" />
        <rect x="22" y="26" width="4" height="15" rx="2" fill="#92400e" />
        <circle cx="24" cy="21" r="10" fill="#10b981" />
        <circle cx="19" cy="24" r="6" fill="#059669" />
        <circle cx="29" cy="24" r="6" fill="#059669" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-10 h-10" aria-hidden="true">
      <ellipse cx="24" cy="41" rx="15" ry="3.5" fill="#efe9fd" />
      <rect x="21.5" y="25" width="5" height="16" rx="2" fill="#78350f" />
      <circle cx="24" cy="18" r="11" fill="#059669" />
      <circle cx="17" cy="22" r="7" fill="#10b981" />
      <circle cx="31" cy="22" r="7" fill="#10b981" />
      <circle cx="20" cy="15" r="2.2" fill="#efe9fd" />
      <circle cx="28" cy="14" r="2.2" fill="#fff4cb" />
      <circle cx="25" cy="21" r="2" fill="#d9ccf8" />
    </svg>
  );
}

export default function StudyForestCard({
  tasks = [],
  timetableEvents = [],
  notes = [],
  decks = [],
}) {
  const forest = useMemo(
    () => buildStudyForestState({ tasks, timetableEvents, notes, decks }),
    [tasks, timetableEvents, notes, decks]
  );

  return (
    <section aria-label="Your Study Forest" className="card-paper p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#ecfdf5] border border-emerald-200 flex items-center justify-center text-[#059669]">
            <Trees className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Your Study Forest
            </h2>
            <p className="text-xs text-[#686274]">
              Complete tasks, notes, or blocks each day to grow your 7-day grove.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#efe9fd] text-[#5b21b6] text-xs font-code-mono font-semibold">
          {forest.treesPlanted} / {forest.maxSlots} trees planted
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {forest.slots.map((slot) => (
          <div
            key={slot.date}
            title={`${slot.dayLabel} (${slot.date}): ${slot.completedCount} completed (${slot.stage})`}
            className={`min-w-0 rounded-xl border p-1 sm:p-2 flex flex-col items-center gap-0.5 sm:gap-1 text-center ${
              slot.isToday
                ? "bg-[#efe9fd]/45 border-[#7c3aed]"
                : "bg-[#fbfaf6] border-[#e9e4d9]"
            }`}
          >
            <div className="w-7 h-7 sm:w-10 sm:h-10 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full">
              <TreeSvg stage={slot.stage} />
            </div>
            <span className="text-[10px] sm:text-[11px] font-semibold text-[#1c1926] truncate w-full">{slot.dayLabel}</span>
            <span className="text-[9px] sm:text-[10px] font-code-mono text-[#686274]">
              {slot.completedCount > 0 ? `${slot.completedCount}✓` : "—"}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
