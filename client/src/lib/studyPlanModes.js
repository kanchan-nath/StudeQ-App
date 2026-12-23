/**
 * Wave 3C: Study Plan Modes (Cram / Standard / Comprehensive), Topic Mastery %,
 * and 3-Minute Knowledge Check Engine.
 */

export const STUDY_PLAN_MODES = [
  {
    id: "cram",
    label: "Cram Mode",
    badge: "High-Yield Sprint",
    desc: "Prioritizes highest-weight topics and rapid active recall drills.",
    hoursMultiplier: 1.35,
    focusStyle: "High-Yield Blitz & Mock Drills",
  },
  {
    id: "standard",
    label: "Standard Mode",
    badge: "Balanced Pace",
    desc: "Steady mix of concept review, FSRS flashcards, and practice sets.",
    hoursMultiplier: 1.0,
    focusStyle: "Concept Mastery + Spaced Practice",
  },
  {
    id: "comprehensive",
    label: "Comprehensive",
    badge: "Deep Mastery",
    desc: "Full syllabus coverage with synthesis notes, edge cases, and timed mocks.",
    hoursMultiplier: 1.2,
    focusStyle: "Deep Synthesis + Edge-Case Review",
  },
];

export function computeMasteryStats(topicMastery = {}, tasks = []) {
  const entries = Object.entries(topicMastery || {}).filter(
    ([, val]) => typeof val === "number" && !Number.isNaN(val)
  );
  if (entries.length > 0) {
    const avg = Math.round(
      entries.reduce((s, [, v]) => s + Math.max(0, Math.min(100, v)), 0) / entries.length
    );
    const masteredCount = entries.filter(([, v]) => v >= 80).length;
    const weakTopics = entries
      .filter(([, v]) => v < 60)
      .sort((a, b) => a[1] - b[1])
      .map(([topic, score]) => ({ topic, score }));
    return { overallMastery: avg, masteredCount, totalTopics: entries.length, weakTopics };
  }

  const total = (tasks || []).length;
  const done = (tasks || []).filter((t) => t.done).length;
  const overallMastery = total > 0 ? Math.round((done / total) * 100) : 0;
  return {
    overallMastery,
    masteredCount: done,
    totalTopics: total,
    weakTopics: (tasks || [])
      .filter((t) => !t.done)
      .slice(0, 4)
      .map((t) => ({ topic: t.title, score: 35 })),
  };
}

export function buildModeSchedule({
  topics = [],
  daysRemaining = 7,
  baseHoursPerDay = 2,
  mode = "standard",
} = {}) {
  const modeCfg = STUDY_PLAN_MODES.find((m) => m.id === mode) || STUDY_PLAN_MODES[1];
  const safeDays = Math.max(1, Math.min(30, Number(daysRemaining) || 7));
  const safeTopics = topics.length ? topics : ["Core Foundations", "Practice Problems", "Timed Mock Review"];
  const dailyHours = Number((Math.max(0.5, Number(baseHoursPerDay) || 2) * modeCfg.hoursMultiplier).toFixed(1));

  const days = [];
  for (let d = 1; d <= safeDays; d += 1) {
    const idx = (d - 1) % safeTopics.length;
    const secondIdx = (idx + 1) % safeTopics.length;
    const dayTopics =
      mode === "cram"
        ? [safeTopics[idx], `${safeTopics[secondIdx]} (Timed Recall)`]
        : mode === "comprehensive"
        ? [safeTopics[idx], `${safeTopics[idx]} — Deep Synthesis`, "Edge-Case Audit"]
        : [safeTopics[idx]];
    days.push({
      day: d,
      focusMode: modeCfg.focusStyle,
      allocatedHours: dailyHours,
      topics: Array.from(new Set(dayTopics)),
    });
  }
  return days;
}

export function buildKnowledgeCheckQuestions(tasks = [], decks = []) {
  const questions = [];
  for (const d of decks || []) {
    for (const c of d.cards || []) {
      if (questions.length >= 5) break;
      if (!c.front || !c.back) continue;
      questions.push({
        id: `kc-card-${c.id}`,
        topic: c.topic || d.title || "Core Concept",
        prompt: c.front,
        expected: c.back,
      });
    }
  }
  for (const t of tasks || []) {
    if (questions.length >= 5) break;
    questions.push({
      id: `kc-task-${t.id}`,
      topic: t.title,
      prompt: `In 1-2 sentences, explain the key exam concept behind "${t.title}".`,
      expected: t.title,
    });
  }
  if (questions.length === 0) {
    questions.push(
      {
        id: "kc-default-1",
        topic: "Active Recall",
        prompt: "Why does spaced retrieval outperform passive rereading before an exam?",
        expected: "Strengthens memory consolidation and retrieval cues",
      },
      {
        id: "kc-default-2",
        topic: "Exam Strategy",
        prompt: "How should you prioritize weak syllabus topics in the final 72 hours?",
        expected: "Focus on high-weight weak topics with timed practice",
      },
      {
        id: "kc-default-3",
        topic: "Error Analysis",
        prompt: "What should you record immediately after missing a practice question?",
        expected: "Root misconception and the exact rule to prevent repeating it",
      }
    );
  }
  return questions.slice(0, 5);
}

export function scoreKnowledgeCheck(questions = [], selfRatings = {}) {
  const total = questions.length || 1;
  let scoreSum = 0;
  const topicMasteryPatch = {};
  for (const q of questions) {
    const rating = selfRatings[q.id] || "unsure"; // confident | partial | unsure
    const pts = rating === "confident" ? 100 : rating === "partial" ? 65 : 25;
    scoreSum += pts;
    topicMasteryPatch[q.topic] = pts;
  }
  const masteryPct = Math.round(scoreSum / total);
  const recommendedMode = masteryPct < 55 ? "cram" : masteryPct < 80 ? "standard" : "comprehensive";
  return {
    masteryPct,
    recommendedMode,
    topicMasteryPatch,
    completedAt: new Date().toISOString(),
  };
}
