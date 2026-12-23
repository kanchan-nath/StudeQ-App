import { useState, useMemo } from "react";
import { CalendarDays } from "lucide-react";
import { buildStudyHeatmap, HEATMAP_COLORS } from "../../lib/streakHeatmap.js";

export default function StudyHeatmapCard({ entries = [], freezeDates = [] }) {
  const [weeks, setWeeks] = useState(16);

  const heatmap = useMemo(
    () => buildStudyHeatmap(entries, { weeks, freezeDates }),
    [entries, weeks, freezeDates]
  );

  // Group into vertical columns of 7 days each
  const columns = useMemo(() => {
    const cols = [];
    for (let i = 0; i < heatmap.days.length; i += 7) {
      cols.push(heatmap.days.slice(i, i + 7));
    }
    return cols;
  }, [heatmap.days]);

  return (
    <section aria-label="Calendar Study Heatmap" className="card-paper p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-[#7c3aed]" />
          <div>
            <h2 className="font-display-serif text-lg font-semibold text-[#1c1926]">
              Study Consistency Heatmap
            </h2>
            <p className="text-xs text-[#686274]">
              {heatmap.activeDays} active day{heatmap.activeDays === 1 ? "" : "s"} ·{" "}
              {heatmap.totalMinutes} study minutes logged
            </p>
          </div>
        </div>

        <div className="inline-flex bg-[#f3efe6] p-1 rounded-xl gap-1">
          {[12, 16].map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWeeks(w)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                weeks === w ? "bg-white text-[#7c3aed]" : "text-[#3e3a47]"
              }`}
            >
              {w}W
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1.5" role="grid" aria-label={`${weeks}-week study heatmap`}>
          {columns.map((col, colIdx) => (
            <div key={colIdx} className="flex flex-col gap-1.5" role="row">
              {col.map((cell) => (
                <div
                  key={cell.date}
                  role="gridcell"
                  title={`${cell.date}: ${cell.minutes}m${cell.frozen ? " (Streak Freeze)" : ""}`}
                  style={{
                    backgroundColor: cell.frozen ? "#fff4cb" : HEATMAP_COLORS[cell.level],
                    borderColor: cell.frozen ? "#d97706" : "#e9e4d9",
                  }}
                  className="w-3.5 h-3.5 rounded-[4px] border transition-transform hover:scale-110"
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#686274]">
        <span>
          {heatmap.startDate} to {heatmap.endDate}
        </span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {HEATMAP_COLORS.map((hex, i) => (
            <span
              key={hex}
              aria-label={`Intensity level ${i}`}
              style={{ backgroundColor: hex }}
              className="w-3 h-3 rounded-[3px] border border-[#e9e4d9]"
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  );
}
