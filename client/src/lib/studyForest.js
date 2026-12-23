/**
 * Penseum-style 7-Slot Botanical Study Forest Gamification (Wave 2C)
 * Pure state builder — zero fabricated numbers.
 * Stages: "empty" | "seedling" | "sapling" | "blooming"
 */

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const getWeekMonday = (anchor = new Date()) => {
  const d = anchor instanceof Date ? new Date(anchor) : new Date(anchor);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7; // Mon=0..Sun=6
  d.setDate(d.getDate() - dow);
  return d;
};

const toYmd = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export function classifyTreeStage(completedCount = 0) {
  const n = Number(completedCount || 0);
  if (n >= 3) return "blooming";
  if (n === 2) return "sapling";
  if (n === 1) return "seedling";
  return "empty";
}

/**
 * Builds the 7-day Mon–Sun Study Forest state from real completed tasks,
 * completed timetable blocks, and deck review sessions.
 */
export function buildStudyForestState(
  { tasks = [], timetableEvents = [], notes = [], decks = [] } = {},
  { now = new Date() } = {}
) {
  const monday = getWeekMonday(now);
  const todayYmd = toYmd(now);

  const countsByDate = new Map();
  const labelsByDate = new Map();

  const record = (dateLike, label) => {
    if (!dateLike) return;
    const ymd =
      typeof dateLike === "string" && /^\d{4}-\d{2}-\d{2}/.test(dateLike)
        ? dateLike.slice(0, 10)
        : toYmd(new Date(dateLike));
    if (!ymd || ymd === "NaN-NaN-NaN") return;
    countsByDate.set(ymd, (countsByDate.get(ymd) || 0) + 1);
    const list = labelsByDate.get(ymd) || [];
    if (label && list.length < 3) list.push(label);
    labelsByDate.set(ymd, list);
  };

  for (const t of tasks || []) {
    if (t?.done) {
      record(t.completedAt || t.updatedAt || todayYmd, t.title || "Exam task");
    }
  }

  for (const ev of timetableEvents || []) {
    if (ev?.status === "completed") {
      record(ev.completedAt || ev.startDate || todayYmd, ev.title || "Study block");
    }
  }

  for (const n of notes || []) {
    if (n?.createdAt) {
      record(n.createdAt, n.title || "Study note");
    }
  }

  for (const d of decks || []) {
    for (const c of d?.cards || []) {
      if (c?.lastReviewedAt) {
        record(c.lastReviewedAt, d.title || "Flashcard review");
      }
    }
  }

  const slots = DAY_LABELS.map((dayLabel, idx) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + idx);
    const ymd = toYmd(dt);
    const completedCount = countsByDate.get(ymd) || 0;
    const stage = classifyTreeStage(completedCount);
    return {
      dayLabel,
      date: ymd,
      isToday: ymd === todayYmd,
      completedCount,
      stage,
      highlights: labelsByDate.get(ymd) || [],
    };
  });

  const treesPlanted = slots.filter((s) => s.stage !== "empty").length;
  const bloomingCount = slots.filter((s) => s.stage === "blooming").length;
  const totalCompletions = slots.reduce((sum, s) => sum + s.completedCount, 0);

  return {
    slots,
    treesPlanted,
    maxSlots: 7,
    bloomingCount,
    totalCompletions,
    forestProgressPct: Math.round((treesPlanted / 7) * 100),
  };
}
