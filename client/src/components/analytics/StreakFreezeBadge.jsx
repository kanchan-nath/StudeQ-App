import { Flame, ShieldCheck, Snowflake } from "lucide-react";

export default function StreakFreezeBadge({ streakFreeze, fallbackStreak = 0 }) {
  const currentStreak = Number(streakFreeze?.currentStreak ?? fallbackStreak ?? 0);
  const longestStreak = Number(streakFreeze?.longestStreak ?? currentStreak);
  const freezesAvailable = Number(streakFreeze?.freezesAvailable ?? 0);
  const maxFreezes = Number(streakFreeze?.maxFreezes ?? 3);
  const daysUntilNext = Number(streakFreeze?.daysUntilNextFreeze ?? 6);
  const protectedToday = Boolean(streakFreeze?.protectedToday);

  return (
    <div
      aria-label="Streak Freeze Status"
      className="card-paper p-5 flex flex-wrap items-center justify-between gap-4 border-[#d9ccf8]"
    >
      <div className="flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-2xl bg-[#efe9fd] border border-[#d9ccf8] flex items-center justify-center text-[#7c3aed]">
          <Flame className="w-5 h-5" />
        </div>
        <div>
          <p className="text-[11px] font-code-mono uppercase tracking-wider text-[#686274]">
            Active Study Streak
          </p>
          <p className="font-display-serif text-2xl font-bold text-[#1c1926]">
            {currentStreak} day{currentStreak === 1 ? "" : "s"}
            <span className="ml-2 text-xs font-code-mono font-normal text-[#686274]">
              Best: {longestStreak}d
            </span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="px-3.5 py-2 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-center gap-2">
          <Snowflake className="w-4 h-4 text-[#7c3aed]" />
          <div className="text-xs">
            <p className="font-semibold text-[#1c1926]">
              {freezesAvailable} / {maxFreezes} Streak Freezes
            </p>
            <p className="text-[11px] text-[#686274]">
              {freezesAvailable >= maxFreezes
                ? "Freeze bank full (max 3)"
                : `${daysUntilNext} more active day${daysUntilNext === 1 ? "" : "s"} for +1 freeze`}
            </p>
          </div>
        </div>

        {protectedToday && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ecfdf5] border border-emerald-200 text-[#059669] text-[11px] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Protected by Freeze
          </span>
        )}
      </div>
    </div>
  );
}
