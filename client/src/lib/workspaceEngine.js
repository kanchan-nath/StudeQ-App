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

/**
 * Scores a completed quiz submission and aggregates topic-level weakness remediation data.
 * @param {Array<object>} questions - Array of quiz question objects
 * @param {Record<string, number|string>} answers - Map of questionId -> selected option index or string
 * @returns {object} Detailed score summary, per-question breakdown, and weakTopics (< 70%)
 */
export function scoreQuizSubmission(questions = [], answers = {}) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return {
      totalQuestions: 0,
      correctCount: 0,
      percentage: 0,
      passed: false,
      topicBreakdown: [],
      weakTopics: [],
      missedQuestionIds: [],
      results: [],
    };
  }

  let correctCount = 0;
  const topicStats = new Map();
  const missedQuestionIds = [];
  const results = [];

  for (const q of questions) {
    const selected = answers[q.id];
    const isCorrect =
      selected !== undefined &&
      selected !== null &&
      String(selected) === String(q.correctOption);

    if (isCorrect) correctCount += 1;
    else missedQuestionIds.push(q.id);

    const topic = q.topic || "General";
    const prev = topicStats.get(topic) || { topic, total: 0, correct: 0 };
    prev.total += 1;
    if (isCorrect) prev.correct += 1;
    topicStats.set(topic, prev);

    results.push({
      questionId: q.id,
      topic,
      bloomLevel: q.bloomLevel || "Understand",
      selectedOption: selected ?? null,
      correctOption: q.correctOption,
      isCorrect,
      explanation: q.explanation || "",
      citation: q.citation || "",
    });
  }

  const percentage = Math.round((correctCount / questions.length) * 100);
  const topicBreakdown = Array.from(topicStats.values()).map((entry) => ({
    ...entry,
    accuracy: Math.round((entry.correct / entry.total) * 100),
  }));
  const weakTopics = topicBreakdown
    .filter((entry) => entry.accuracy < 70)
    .sort((a, b) => a.accuracy - b.accuracy);

  return {
    totalQuestions: questions.length,
    correctCount,
    percentage,
    passed: percentage >= 70,
    topicBreakdown,
    weakTopics,
    missedQuestionIds,
    results,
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
    { key: "notes", type: "Notes", pathPrefix: "/notes" },
    { key: "decks", type: "Flashcards", pathPrefix: "/flashcards" },
    { key: "quizzes", type: "Quizzes", pathPrefix: "/quizzes" },
    { key: "ragDocs", type: "RAG Notebook", pathPrefix: "/rag" },
    { key: "assignments", type: "Assignments", pathPrefix: "/exam-plan" },
  ];

  const results = [];
  for (const bucket of buckets) {
    const list = Array.isArray(workspaceData[bucket.key]) ? workspaceData[bucket.key] : [];
    for (const item of list) {
      if (courseFilter !== "All Courses" && item.course && item.course !== courseFilter) {
        continue;
      }
      const haystack = `${item.title || ""} ${item.course || ""} ${item.summary || ""}`.toLowerCase();
      if (!q || haystack.includes(q)) {
        results.push({
          id: item.id,
          type: bucket.type,
          title: item.title,
          course: item.course || "General",
          subtitle: item.summary || item.subtitle || "",
          to: item.route || `${bucket.pathPrefix}/${item.id}`,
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
