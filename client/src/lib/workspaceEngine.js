import { tokenizeMathText } from "./mathRenderer.js";

/**
 * Pure domain logic for StudeQ Private Workspace (FSRS scheduling, quiz diagnostics,
 * exam planning, ICS calendar generation, bionic reading, search, and billing quota math).
 */

export const FSRS_RATINGS = {
  AGAIN: "again",
  HARD: "hard",
  GOOD: "good",
  EASY: "easy",
};

/**
 * Computes next FSRS / SM-2 interval, stability, difficulty, and due timestamp for a card.
 * @param {object} card - Current card state ({ intervalDays, easeFactor, reps, lapses })
 * @param {'again'|'hard'|'good'|'easy'} rating - Learner recall grade
 * @param {Date|number|string} now - Reference timestamp
 * @returns {object} Updated card scheduling metadata
 */
export function scheduleFsrsCard(card, rating, now = new Date()) {
  const baseDate = now instanceof Date ? now : new Date(now);
  const currentInterval = Number(card?.intervalDays ?? 0);
  const currentEase = Number(card?.easeFactor ?? 2.5);
  const currentReps = Number(card?.reps ?? 0);
  const currentLapses = Number(card?.lapses ?? 0);

  let nextIntervalDays;
  let nextEase = currentEase;
  let nextReps;
  const currentLapseBase = currentLapses;
  let nextLapses = currentLapseBase;

  switch (rating) {
    case FSRS_RATINGS.AGAIN:
      nextIntervalDays = 0; // Re-queue within 10 minutes
      nextEase = Math.max(1.3, Number((currentEase - 0.2).toFixed(2)));
      nextReps = 0;
      nextLapses = currentLapses + 1;
      break;
    case FSRS_RATINGS.HARD:
      nextIntervalDays = currentReps === 0 ? 1 : Math.max(1, Math.round(currentInterval * 1.2));
      nextEase = Math.max(1.3, Number((currentEase - 0.15).toFixed(2)));
      nextReps = currentReps + 1;
      break;
    case FSRS_RATINGS.GOOD:
      if (currentReps === 0) nextIntervalDays = 1;
      else if (currentReps === 1) nextIntervalDays = 4;
      else nextIntervalDays = Math.max(2, Math.round(currentInterval * currentEase));
      nextReps = currentReps + 1;
      break;
    case FSRS_RATINGS.EASY:
      if (currentReps === 0) nextIntervalDays = 4;
      else nextIntervalDays = Math.max(5, Math.round(currentInterval * currentEase * 1.3));
      nextEase = Math.min(3.5, Number((currentEase + 0.15).toFixed(2)));
      nextReps = currentReps + 1;
      break;
    default:
      throw new Error(`Unsupported FSRS rating: ${String(rating)}`);
  }

  const dueMs =
    nextIntervalDays === 0
      ? baseDate.getTime() + 10 * 60 * 1000
      : baseDate.getTime() + nextIntervalDays * 24 * 60 * 60 * 1000;

  const retrievability =
    nextIntervalDays === 0
      ? 0.52
      : Number(Math.min(0.99, Math.max(0.7, 0.9 + (nextEase - 2.5) * 0.05)).toFixed(2));

  return {
    ...card,
    intervalDays: nextIntervalDays,
    easeFactor: nextEase,
    reps: nextReps,
    lapses: nextLapses,
    retrievability,
    lastRating: rating,
    dueAt: new Date(dueMs).toISOString(),
  };
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Scores a completed quiz submission with optional negative marking and aggregates
 * topic-level weakness remediation data. Unattempted questions always score 0.
 * @param {Array<object>} questions - Array of quiz question objects
 * @param {Record<string, number|string|null>} answers - Map of questionId -> selected option index or null
 * @param {object} markingScheme - { positiveMarks, negativeMarkingEnabled, negativeMarks }
 * @returns {object} Detailed score summary, per-question breakdown, and weakTopics (< 70%)
 */
export function scoreQuizSubmission(
  questions = [],
  answers = {},
  markingScheme = { positiveMarks: 1, negativeMarkingEnabled: false, negativeMarks: 0 }
) {
  const positiveMarks = Math.max(0.5, Number(markingScheme?.positiveMarks || 1));
  const negativeEnabled = Boolean(markingScheme?.negativeMarkingEnabled);
  const negativeMarks = negativeEnabled ? Math.max(0, Number(markingScheme?.negativeMarks || 0)) : 0;

  if (!Array.isArray(questions) || questions.length === 0) {
    return {
      totalQuestions: 0,
      attemptedCount: 0,
      unattemptedCount: 0,
      correctCount: 0,
      wrongCount: 0,
      rawMarks: 0,
      maxMarks: 0,
      negativeMarksDeducted: 0,
      percentage: 0,
      accuracyOnAttempted: 0,
      passed: false,
      topicBreakdown: [],
      weakTopics: [],
      missedQuestionIds: [],
      unattemptedQuestionIds: [],
      results: [],
    };
  }

  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;
  const topicStats = new Map();
  const missedQuestionIds = [];
  const unattemptedQuestionIds = [];
  const results = [];

  for (const q of questions) {
    const selected = answers?.[q.id];
    const isUnattempted = selected === undefined || selected === null || selected === "";
    const isCorrect = !isUnattempted && String(selected) === String(q.correctOption);

    let marksAwarded;
    if (isUnattempted) {
      unattemptedCount += 1;
      unattemptedQuestionIds.push(q.id);
      missedQuestionIds.push(q.id);
      marksAwarded = 0;
    } else if (isCorrect) {
      correctCount += 1;
      marksAwarded = positiveMarks;
    } else {
      wrongCount += 1;
      missedQuestionIds.push(q.id);
      marksAwarded = negativeMarks > 0 ? -negativeMarks : 0;
    }

    const topic = q.topic || "General";
    const prev = topicStats.get(topic) || {
      topic,
      total: 0,
      correct: 0,
      wrong: 0,
      unattempted: 0,
    };
    prev.total += 1;
    if (isCorrect) prev.correct += 1;
    else if (isUnattempted) prev.unattempted += 1;
    else prev.wrong += 1;
    topicStats.set(topic, prev);

    results.push({
      questionId: q.id,
      prompt: q.prompt || "",
      topic,
      bloomLevel: q.bloomLevel || "Understand",
      selectedOption: isUnattempted ? null : Number(selected),
      correctOption: Number(q.correctOption),
      isCorrect,
      isUnattempted,
      marksAwarded: round2(marksAwarded),
      explanation: q.explanation || "",
      citation: q.citation || "",
    });
  }

  const attemptedCount = correctCount + wrongCount;
  const maxMarks = round2(questions.length * positiveMarks);
  const negativeMarksDeducted = round2(wrongCount * negativeMarks);
  const rawMarks = round2(correctCount * positiveMarks - negativeMarksDeducted);
  const percentage =
    maxMarks > 0 ? Math.max(0, Math.min(100, Math.round((rawMarks / maxMarks) * 100))) : 0;
  const accuracyOnAttempted =
    attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

  const topicBreakdown = Array.from(topicStats.values()).map((entry) => ({
    ...entry,
    accuracy: Math.round((entry.correct / Math.max(1, entry.total)) * 100),
  }));
  const weakTopics = topicBreakdown
    .filter((entry) => entry.accuracy < 70)
    .sort((a, b) => a.accuracy - b.accuracy);

  return {
    totalQuestions: questions.length,
    attemptedCount,
    unattemptedCount,
    correctCount,
    wrongCount,
    rawMarks,
    maxMarks,
    negativeMarksDeducted,
    percentage,
    accuracyOnAttempted,
    passed: percentage >= 70,
    topicBreakdown,
    weakTopics,
    missedQuestionIds,
    unattemptedQuestionIds,
    results,
  };
}

/**
 * Deterministic, data-backed coaching fallback when LLM coaching is unavailable
 * or running in trial/offline mode.
 */
export function buildLocalQuizCoaching({
  graded,
  markingScheme = {},
  timeSpentSec = 0,
  timedOut = false,
}) {
  const dos = [];
  const donts = [];
  const weakNames = (graded?.weakTopics || [])
    .slice(0, 3)
    .map((t) => `${t.topic} (${t.accuracy}%)`);

  if (weakNames.length > 0) {
    dos.push(`Prioritize revising ${weakNames.join(", ")} before reattempting this exam.`);
    dos.push("Convert your missed questions into an FSRS flashcard deck and drill them within 24 hours.");
  } else if ((graded?.percentage || 0) >= 85) {
    dos.push("Move up to Analyze-level questions or tighten the per-question timer to build exam speed.");
    dos.push("Reattempt this quiz in 3–5 days to lock in long-term retention.");
  } else {
    dos.push("Review every rationale for wrong and skipped items, then run a Missed-Only retake.");
  }

  if (timedOut) {
    dos.push("Practice with Per-Question Timer mode (45–60s/question) so time doesn't run out on later items.");
    donts.push("Don't spend over 2 minutes stuck on a single question — flag it, move on, and return at the end.");
  } else if ((graded?.totalQuestions || 0) > 0 && timeSpentSec > 0) {
    const avgSec = Math.round(timeSpentSec / graded.totalQuestions);
    if (avgSec < 12 && (graded?.wrongCount || 0) > 0) {
      donts.push(`Don't rush through stems (avg ${avgSec}s/Q) — slow down to read qualifiers and edge cases.`);
    }
  }

  if (markingScheme?.negativeMarkingEnabled && (graded?.negativeMarksDeducted || 0) > 0) {
    donts.push(
      `Don't guess blindly under negative marking — ${graded.wrongCount} wrong answer(s) cost you -${graded.negativeMarksDeducted} marks.`
    );
    dos.push("Use the Clear/Skip button whenever you can't eliminate at least two distractors.");
  } else if ((graded?.unattemptedCount || 0) > 0 && !markingScheme?.negativeMarkingEnabled) {
    donts.push(
      `Don't leave ${graded.unattemptedCount} question(s) blank when negative marking is OFF — always make an educated choice.`
    );
  }

  if (donts.length === 0) {
    donts.push("Don't skip reading rationales even on lucky guesses — verify the underlying mechanism.");
  }

  const pct = graded?.percentage || 0;
  const summary =
    pct >= 80
      ? `Strong performance (${graded.rawMarks}/${graded.maxMarks} marks, ${graded.accuracyOnAttempted}% accuracy on attempted items).`
      : pct >= 50
      ? `Solid base (${graded.rawMarks}/${graded.maxMarks} marks), with clear gains available by fixing ${
          weakNames[0] || "missed concepts"
        }.`
      : `Needs targeted review (${graded.rawMarks}/${graded.maxMarks} marks). Focus on core concepts before a timed retake.`;

  const focusPlan =
    weakNames.length > 0
      ? `1) Study rationales for ${weakNames[0]} → 2) Drill remediation FSRS cards → 3) Reattempt missed questions.`
      : "1) Review any flagged items → 2) Take a higher Bloom-level or stricter timed quiz.";

  return {
    summary,
    dos: dos.slice(0, 4),
    donts: donts.slice(0, 4),
    focusPlan,
    source: "rule_fallback",
  };
}

/**
 * Calculates readiness percentage from assignment tasks and days left until the exam.
 * @param {Array<object>} tasks - Tasks ({ done: boolean, weight?: number })
 * @param {number} daysRemaining - Days until exam
 * @returns {number} Integer readiness percentage 0..100
 */
export function calculateExamReadiness(tasks = [], daysRemaining = 14) {
  if (!Array.isArray(tasks) || tasks.length === 0) return daysRemaining <= 3 ? 45 : 68;
  const totalWeight = tasks.reduce((sum, t) => sum + Number(t.weight || 1), 0);
  const completedWeight = tasks
    .filter((t) => Boolean(t.done))
    .reduce((sum, t) => sum + Number(t.weight || 1), 0);
  const completionRatio = totalWeight > 0 ? completedWeight / totalWeight : 0;
  const timeBufferPenalty = daysRemaining < 3 && completionRatio < 0.7 ? 10 : 0;
  return Math.max(12, Math.min(99, Math.round(completionRatio * 100 - timeBufferPenalty)));
}

/**
 * Allocates syllabus topics sequentially across available study days before an exam.
 * @param {Array<string>} topics - Topic names
 * @param {number} daysCount - Number of study days (>= 1)
 * @param {number} hoursPerDay - Daily study capacity in hours
 * @returns {Array<object>} Ordered daily schedule entries
 */
export function generateExamDayPlan(topics = [], daysCount = 7, hoursPerDay = 2) {
  const safeDays = Math.max(1, Math.min(30, Number(daysCount) || 1));
  const safeHours = Math.max(0.5, Number(hoursPerDay) || 1);
  if (!Array.isArray(topics) || topics.length === 0) return [];

  const plan = Array.from({ length: safeDays }, (_, i) => ({
    day: i + 1,
    focusMode: i === safeDays - 1 ? "Timed Mock & Weak Topics" : i % 2 === 0 ? "Active Recall + FSRS" : "Deep Synthesis + Quiz",
    allocatedHours: safeHours,
    topics: [],
  }));

  topics.forEach((topic, idx) => {
    const slot = idx % Math.max(1, safeDays - 1);
    plan[slot].topics.push(topic);
  });

  if (safeDays > 1 && plan[safeDays - 1].topics.length === 0) {
    plan[safeDays - 1].topics = ["Full Mock Exam", ...topics.slice(0, 2)];
  }

  return plan;
}

/**
 * Escapes text for RFC 5545 .ics calendar payload values.
 */
function escapeIcsText(value = "") {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsUtcStamp(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/**
 * Generates an RFC 5545 compliant .ics calendar string for study timetable events.
 * @param {Array<object>} events - Array of { id, title, course, startIso, endIso, location }
 * @returns {string} Full VCALENDAR file string
 */
export function generateIcsCalendar(events = []) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StudeQ Inc//Academic Violet Studio//EN",
    "CALSCALE:GREGORIAN",
  ];

  for (const ev of events) {
    if (!ev?.title || !ev?.startIso) continue;
    const start = new Date(ev.startIso);
    const end = ev.endIso ? new Date(ev.endIso) : new Date(start.getTime() + 50 * 60 * 1000);
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeIcsText(ev.id || `${start.getTime()}@studeq.app`)}`);
    lines.push(`DTSTAMP:${formatIcsUtcStamp(new Date())}`);
    lines.push(`DTSTART:${formatIcsUtcStamp(start)}`);
    lines.push(`DTEND:${formatIcsUtcStamp(end)}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}${ev.course ? ` (${escapeIcsText(ev.course)})` : ""}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

/**
 * Splits prose into structured tokens with fixation prefix lengths for Bionic Reading.
 * @param {string} text - Raw academic text
 * @returns {Array<{ lead: string, tail: string }>}
 */
export function transformToBionicReading(text = "") {
  if (!text) return [];
  return String(text)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word.length <= 2) return { lead: word.slice(0, 1), tail: word.slice(1) };
      const splitAt = Math.ceil(word.length * 0.45);
      return { lead: word.slice(0, splitAt), tail: word.slice(splitAt) };
    });
}

/**
 * Splits prose into mixed Bionic text segments and preserved LaTeX math segments
 * so inline/block math formulas ($...$, $$...$$) render via KaTeX/MathText cleanly.
 */
export function transformToBionicSegments(text = "") {
  if (!text) return [];
  return tokenizeMathText(String(text)).map((seg) =>
    seg.type === "text"
      ? { type: "text", tokens: transformToBionicReading(seg.value) }
      : seg
  );
}

/**
 * Parses `{{cloze}}` or `[cloze]` deletion markers in flashcard front text into prompt + hidden answers.
 * @param {string} template - String e.g. "During [[SN2]] reactions, nucleophile attacks [[backside]]."
 * @returns {{ maskedText: string, clozes: string[] }}
 */
export function parseClozeDeletions(template = "") {
  const clozes = [];
  const maskedText = String(template).replace(/\[\[(.*?)\]\]/g, (_, inner) => {
    const clean = inner.trim();
    clozes.push(clean);
    return "[...]";
  });
  return { maskedText, clozes };
}

/**
 * Filters cross-workspace study artifacts for the Universal Capture & ⌘K Search modal.
 * @param {string} query - Search query string
 * @param {object} workspaceData - Store collections ({ notes, decks, quizzes, ragDocs, assignments })
 * @param {string} courseFilter - Selected course title or "All Courses"
 * @returns {Array<object>} Unified matching items
 */
export function filterUnifiedSearch(query = "", workspaceData = {}, courseFilter = "All Courses") {
  const q = String(query).trim().toLowerCase();
  const buckets = [
    { key: "notes", type: "Notes", buildPath: (item) => `/notes/${item.id}` },
    { key: "decks", type: "Flashcards", buildPath: (item) => `/flashcards/${item.id}/study` },
    { key: "quizzes", type: "Quizzes", buildPath: (item) => `/quizzes/${item.id}/run` },
    { key: "ragDocs", type: "RAG Notebook", buildPath: (item) => `/rag/${item.id}` },
    { key: "assignments", type: "Assignments", buildPath: () => "/exam-plan" },
  ];

  const results = [];
  for (const bucket of buckets) {
    const list = Array.isArray(workspaceData[bucket.key]) ? workspaceData[bucket.key] : [];
    for (const item of list) {
      if (courseFilter !== "All Courses" && item.course && item.course !== courseFilter) {
        continue;
      }
      const haystack = `${item.title || ""} ${item.course || ""} ${item.summary || ""} ${item.keyTakeaway || ""}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        results.push({
          id: item.id,
          type: bucket.type,
          title: item.title,
          course: item.course || "General",
          subtitle: item.summary || item.subtitle || "",
          to: item.route || bucket.buildPath(item),
        });
      }
    }
  }
  return results;
}

export const SUBSCRIPTION_PLANS = {
  free: { id: "free", name: "Free Scholar", monthlyUsd: 0, monthlyInr: 0, quizLimit: 5, ragLimit: 3 },
  pro: { id: "pro", name: "StudeQ Pro", monthlyUsd: 9, monthlyInr: 399, quizLimit: 999, ragLimit: 50 },
  premium: { id: "premium", name: "StudeQ Researcher", monthlyUsd: 19, monthlyInr: 899, quizLimit: 9999, ragLimit: 9999 },
};

/**
 * Calculates checkout price respecting billing cycle (20% annual discount), currency, and coupon code.
 */
export function calculatePlanCheckout({
  planId = "pro",
  interval = "monthly",
  currency = "INR",
  couponCode = "",
} = {}) {
  const plan = SUBSCRIPTION_PLANS[planId] || SUBSCRIPTION_PLANS.pro;
  const baseUnit = currency === "USD" ? plan.monthlyUsd : plan.monthlyInr;
  const effectiveMonthly = interval === "yearly" ? Math.round(baseUnit * 0.8) : baseUnit;
  const subtotal = interval === "yearly" ? effectiveMonthly * 12 : effectiveMonthly;
  const validCoupon = String(couponCode).trim().toUpperCase() === "SCHOLAR20";
  const discount = validCoupon ? Math.round(subtotal * 0.2) : 0;
  return {
    planName: plan.name,
    currency,
    symbol: currency === "USD" ? "$" : "₹",
    effectiveMonthly,
    subtotal,
    discount,
    couponApplied: validCoupon,
    totalDue: Math.max(0, subtotal - discount),
  };
}

/**
 * Formats seconds into MM:SS string for Pomodoro focus timer & podcast playback.
 */
export function formatTimerSeconds(totalSeconds = 0) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

const NOTE_TRACKED_FIELDS = ["title", "summary", "content", "sections", "keyTakeaway"];

/**
 * Checks whether any version-tracked field changed on a note update.
 */
export function hasTrackedNoteFieldChanged(existingNote = {}, updates = {}) {
  return NOTE_TRACKED_FIELDS.some((field) => {
    if (!(field in updates)) return false;
    const prevVal = existingNote?.[field] ?? (field === "sections" ? [] : "");
    const nextVal = updates?.[field] ?? (field === "sections" ? [] : "");
    return JSON.stringify(prevVal) !== JSON.stringify(nextVal);
  });
}

/**
 * Builds a client-side snapshot matching backend noteService.buildVersionSnapshot shape.
 */
export function buildLocalNoteVersionSnapshot(note = {}, reason = "manual_edit") {
  const uuid =
    typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : `ver-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    versionId: uuid,
    title: note?.title ?? "",
    summary: note?.summary ?? "",
    content: typeof note?.content === "string" ? note.content : "",
    sections: Array.isArray(note?.sections) ? note.sections : [],
    keyTakeaway: note?.keyTakeaway ?? "",
    savedAt: new Date().toISOString(),
    reason,
  };
}

/**
 * Sorts note version snapshots newest-first (matching backend GET /api/notes/:id/versions).
 */
export function sortNoteVersionsNewestFirst(versions = []) {
  return [...(Array.isArray(versions) ? versions : [])].sort((a, b) => {
    const bt = new Date(b?.savedAt || 0).getTime() || 0;
    const at = new Date(a?.savedAt || 0).getTime() || 0;
    return bt - at;
  });
}

/**
 * Builds a structured fallback concept mind map directly from a note's sections, cues, and takeaway.
 * Used only in trial/local-fallback mode so Mind Map regeneration works seamlessly offline/in trial.
 */
export function buildFallbackMindMap(note = {}) {
  const center = String(note?.title || "Concept Map").trim() || "Concept Map";
  const nodes = [];
  const sections = Array.isArray(note?.sections) ? note.sections : [];
  const cues = Array.isArray(note?.cues) ? note.cues : [];

  sections.slice(0, 4).forEach((sec, idx) => {
    const label = String(sec?.heading || `Concept ${idx + 1}`).trim().slice(0, 36);
    const detail = String(sec?.body || sec?.highlight || "").trim() || `Core breakdown for ${label}.`;
    nodes.push({
      id: `mm-${idx + 1}`,
      label,
      branch: sec?.highlight ? String(sec.highlight).slice(0, 28) : `Section ${idx + 1}`,
      detail,
    });
  });

  if (nodes.length < 2 && cues.length > 0) {
    cues.slice(0, 4 - nodes.length).forEach((cue, idx) => {
      const cleanCue = String(cue || "").trim();
      if (!cleanCue) return;
      nodes.push({
        id: `mm-cue-${idx + 1}`,
        label: cleanCue.slice(0, 34),
        branch: "Recall Cue",
        detail: note?.summary || note?.keyTakeaway || cleanCue,
      });
    });
  }

  if (nodes.length === 0) {
    nodes.push(
      {
        id: "mm-1",
        label: "Core Thesis",
        branch: "Summary",
        detail: note?.summary || note?.keyTakeaway || `Primary principles of ${center}.`,
      },
      {
        id: "mm-2",
        label: "Active Recall",
        branch: "Exam Focus",
        detail: note?.keyTakeaway || `Review key definitions and edge cases for ${center}.`,
      }
    );
  }

  return { center, nodes };
}

/**
 * Generates a structured slide deck locally for trial mode or offline fallback.
 */
export function buildLocalSlideDeck({
  title = "Study Presentation",
  sourceText = "",
  slideCount = 5,
  language = "en",
} = {}) {
  const cleanTitle = String(title || "Study Presentation").trim() || "Study Presentation";
  const count = Math.max(3, Math.min(12, Number(slideCount) || 5));
  const sentences = String(sourceText || "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);

  const slides = [
    {
      index: 1,
      type: "cover",
      title: cleanTitle,
      bullets: [
        "Structured exam-ready visual synthesis",
        `Language: ${String(language || "en").toUpperCase()}`,
        `${count} focused slides with speaker notes`,
      ],
      callout: "StudeQ Slide Studio",
      speakerNotes: `Introduce "${cleanTitle}" and frame the key exam outcomes covered in this deck.`,
    },
  ];

  const bodySlots = Math.max(1, count - 2);
  const perSlide = Math.max(1, Math.ceil(Math.max(1, sentences.length) / bodySlots));

  for (let i = 0; i < bodySlots; i += 1) {
    const chunk = sentences.slice(i * perSlide, (i + 1) * perSlide);
    const bullets = chunk.length
      ? chunk.slice(0, 4)
      : [
          `Core concept #${i + 1} for ${cleanTitle}`,
          "Mechanism, definition, and exam application",
          "Common pitfall to watch for on timed questions",
        ];
    const firstWords = bullets[0].split(/\s+/).slice(0, 6).join(" ").replace(/[:.,;!?]+$/, "");
    slides.push({
      index: i + 2,
      type: "content",
      title: chunk.length ? `${i + 1}. ${firstWords}` : `Concept Module ${i + 1}`,
      bullets,
      callout: `Key Concept ${i + 1} of ${bodySlots}`,
      speakerNotes: `Walk through ${bullets[0]} and pause to check recall before advancing.`,
    });
  }

  slides.push({
    index: slides.length + 1,
    type: "summary",
    title: "Exam Synthesis & Rapid Recall",
    bullets: [
      `Review all ${bodySlots} core modules in "${cleanTitle}"`,
      "Convert weak slides into FSRS flashcards or a 3-min knowledge check",
      "Revisit high-yield traps 24 hours before the exam",
    ],
    callout: "Next Step: Active Recall",
    speakerNotes: "Prompt rapid recall before closing.",
  });

  return {
    title: cleanTitle,
    language: String(language || "en"),
    theme: "Academic Violet Light",
    slideCount: slides.length,
    generatedAt: new Date().toISOString(),
    slides,
  };
}

function escapeSlideHtml(str = "") {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates printable standalone Academic Violet HTML for a slide deck.
 */
export function buildPrintableSlideDeckHtml(deck = {}) {
  const title = escapeSlideHtml(deck.title || "StudeQ Slide Deck");
  const slides = Array.isArray(deck.slides) ? deck.slides : [];
  const sections = slides
    .map(
      (s) =>
        `<section class="slide"><h2>${escapeSlideHtml(s.title)}</h2><ul>${(s.bullets || [])
          .map((b) => `<li>${escapeSlideHtml(b)}</li>`)
          .join("")}</ul>${
          s.speakerNotes
            ? `<p class="notes"><strong>Speaker Notes:</strong> ${escapeSlideHtml(s.speakerNotes)}</p>`
            : ""
        }</section>`
    )
    .join("");
  return `<!doctype html><html lang="${escapeSlideHtml(deck.language || "en")}"><head><meta charset="utf-8"/><title>${title}</title><style>body{font-family:sans-serif;background:#fbfaf6;color:#1c1926;padding:24px}.slide{background:#fff;border:1px solid #e9e4d9;border-radius:14px;padding:28px;margin-bottom:20px}.notes{margin-top:16px;padding-top:12px;border-top:1px solid #e9e4d9;font-size:13px;color:#686274}@media print{.slide{page-break-after:always}}</style></head><body>${sections}</body></html>`;
}
