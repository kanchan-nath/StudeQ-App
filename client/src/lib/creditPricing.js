export const DEFAULT_PLANS = [
  {
    id: "free",
    name: "Free Scholar",
    tagline: "Daily AI credits + 50 welcome bonus to get started",
    monthlyUsd: 0,
    yearlyUsd: 0,
    monthlyInr: 0,
    yearlyInr: 0,
    dailyCredits: 15,
    monthlyCredits: 0,
    rolloverCap: 0,
    welcomeBonus: 50,
    features: [
      "15 daily AI credits (resets 00:00 UTC)",
      "50 Welcome Bonus credits (14-day expiry)",
      "Unlimited manual notes, FSRS flashcards, study rooms & timetable",
      "+100 bonus credits per verified peer referral",
    ],
  },
  {
    id: "pro",
    name: "Student Pro",
    tagline: "Built for full-semester synthesis, quizzes & RAG notebooks",
    popular: true,
    monthlyUsd: 7.99,
    yearlyUsd: 59.99,
    monthlyInr: 249,
    yearlyInr: 1999,
    dailyCredits: 0,
    monthlyCredits: 600,
    rolloverCap: 150,
    features: [
      "600 AI credits every month",
      "25% unused rollover (up to 150 credits to next cycle)",
      "Priority RAG PDF indexing, deep quizzes & AI timetable scheduling",
      "Up to 12 Dual-Host AI Podcasts or 100 Adaptive Quizzes / mo",
    ],
  },
  {
    id: "premium",
    name: "Scholar",
    tagline: "Maximum throughput for exam sprints & heavy audio/PDF research",
    monthlyUsd: 15.99,
    yearlyUsd: 119.99,
    monthlyInr: 599,
    yearlyInr: 4999,
    dailyCredits: 0,
    monthlyCredits: 1800,
    rolloverCap: 450,
    features: [
      "1,800 AI credits every month",
      "25% unused rollover (up to 450 credits to next cycle)",
      "Deep 90-cr multi-chapter audio podcasts & unlimited RAG collections",
      "Fastest AI synthesis queue + priority exam planner",
    ],
  },
];

export const DEFAULT_TOPUP_PACKS = [
  {
    id: "cram_300",
    name: "Exam Cram Pack",
    credits: 300,
    priceUsd: 3.99,
    priceInr: 149,
    expiryDays: 365,
    tagline: "Stackable one-time boost for midterms & finals (12-month validity)",
  },
  {
    id: "booster_1000",
    name: "Semester Booster",
    credits: 1000,
    priceUsd: 10.99,
    priceInr: 399,
    expiryDays: 365,
    badge: "Best Value",
    tagline: "1,000 non-expiring-for-a-year credits for heavy PDF & podcast runs",
  },
];

export const DEFAULT_FEATURE_CHART = [
  { category: "Manual Core", feature: "Manual Notes, Mind Maps, Flashcards, FSRS, Study Room Chat & Timetable", cost: 0, free: true },
  { category: "Notes & Maps", feature: "AI Note Synthesis (Cornell / Outline / Bionic)", cost: 8 },
  { category: "Notes & Maps", feature: "AI Concept Mind Map Generation", cost: 4 },
  { category: "Notes & Maps", feature: "Full Study Bundle (Notes + Mind Map + Flashcards)", cost: 10 },
  { category: "Quizzes", feature: "Adaptive AI Quiz (5–10 Questions)", cost: 6 },
  { category: "Quizzes", feature: "Deep Exam Simulator Quiz (15–30 Questions)", cost: 10 },
  { category: "Flashcards", feature: "AI Flashcard Deck (Up to 15 Cards)", cost: 5 },
  { category: "Flashcards", feature: "Large AI Flashcard Deck (16–40 Cards)", cost: 8 },
  { category: "RAG Notebook", feature: "PDF Upload & Vector Indexing", cost: 5 },
  { category: "RAG Notebook", feature: "Source-Cited RAG Chat Question", cost: 2 },
  { category: "Audio Podcasts", feature: "Dual-Host AI Audio Podcast (Standard ~5 min)", cost: 50 },
  { category: "Audio Podcasts", feature: "Dual-Host AI Audio Podcast (Deep Dive ~12 min)", cost: 90 },
  { category: "Study Rooms", feature: "Live Multiplayer Quiz Battle Generation", cost: 8 },
  { category: "Study Rooms", feature: "In-Room AI Study Tutor Reply", cost: 2 },
  { category: "Planning", feature: "AI Exam Study Plan Generation", cost: 6 },
  { category: "Planning", feature: "AI Timetable Auto-Scheduling", cost: 6 },
  { category: "Research & OCR", feature: "Handwriting / Image OCR Extraction", cost: 8 },
  { category: "Research & OCR", feature: "DOI Academic Citation Lookup & Summary", cost: 2 },
];

export function formatMoney(amount, currency) {
  const num = Number(amount || 0);
  if (currency === "USD") {
    return num === 0 ? "$0" : `$${num.toFixed(2)}`;
  }
  if (num === 0) return "₹0";
  const hasPaise = Math.abs(num - Math.round(num)) > 0.001;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  })}`;
}
