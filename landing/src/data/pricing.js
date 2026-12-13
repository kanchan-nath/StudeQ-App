export const PRICING_PLANS = [
  {
    planId: "free",
    name: "Free Scholar",
    badge: "Daily Credits",
    description: "15 daily AI credits (resets 00:00 UTC) + 50 Welcome Bonus credits to start mastering.",
    priceMonthly: 0,
    priceYearly: 0,
    inrMonthly: 0,
    inrYearly: 0,
    creditsLabel: "15 daily cr + 50 welcome",
    isPopular: false,
    ctaLabel: "Start Free",
    ctaPath: "/register",
    features: [
      "15 daily AI credits (unused daily credits reset at 00:00 UTC)",
      "50 Welcome Bonus credits on signup (14-day validity)",
      "Unlimited manual notes, FSRS flashcards, study rooms & timetable",
      "+100 bonus AI credits for both peers per verified referral",
      "No credit card required",
    ],
  },
  {
    planId: "pro",
    name: "Student Pro",
    badge: "Most Popular",
    description: "600 monthly AI credits with 25% rollover for full-semester active recall.",
    priceMonthly: 7.99,
    priceYearly: 59.99,
    inrMonthly: 249,
    inrYearly: 1999,
    creditsLabel: "600 AI credits / month",
    isPopular: true,
    ctaLabel: "Upgrade to Student Pro",
    ctaPath: "/upgrade",
    features: [
      "600 AI credits every month",
      "25% unused credit rollover (up to 150 credits carry forward)",
      "Source-cited RAG PDF notebooks, deep quizzes & AI timetable",
      "Up to 12 Dual-Host AI Podcasts or 100 Adaptive Quizzes / mo",
      "Priority AI synthesis queue",
    ],
  },
  {
    planId: "premium",
    name: "Scholar",
    badge: "Max Power",
    description: "1,800 monthly AI credits with 25% rollover for heavy exam sprints & audio podcasts.",
    priceMonthly: 15.99,
    priceYearly: 119.99,
    inrMonthly: 599,
    inrYearly: 4999,
    creditsLabel: "1,800 AI credits / month",
    isPopular: false,
    ctaLabel: "Go Scholar",
    ctaPath: "/upgrade",
    features: [
      "1,800 AI credits every month",
      "25% unused credit rollover (up to 450 credits carry forward)",
      "Deep 90-cr multi-chapter Dual-Host AI Audio Podcasts",
      "Unlimited RAG PDF collections & priority exam planner",
      "Fastest processing queue + early access",
    ],
  },
];

export const TOPUP_PACKS = [
  {
    packId: "cram_300",
    name: "Exam Cram Pack",
    credits: 300,
    priceUsd: 3.99,
    priceInr: 149,
    validity: "12-month validity",
    description: "Stackable one-time boost for midterms & finals — works on any plan.",
  },
  {
    packId: "booster_1000",
    name: "Semester Booster",
    badge: "Best Value",
    credits: 1000,
    priceUsd: 10.99,
    priceInr: 399,
    validity: "12-month validity",
    description: "1,000 stackable credits for heavy PDF indexing, quizzes & audio podcasts.",
  },
];

export const FEATURE_CREDIT_CHART = [
  { category: "Manual Core", feature: "Manual Notes, Mind Maps, Flashcards, FSRS Review, Study Room Chat & Timetable", cost: "FREE (0 cr)" },
  { category: "Notes & Maps", feature: "AI Note Synthesis (Cornell / Outline / Bionic)", cost: "8 cr" },
  { category: "Notes & Maps", feature: "AI Concept Mind Map Generation", cost: "4 cr" },
  { category: "Notes & Maps", feature: "Full Study Bundle (Notes + Mind Map + Flashcards)", cost: "10 cr" },
  { category: "Quizzes", feature: "Adaptive AI Quiz (5–10 Questions)", cost: "6 cr" },
  { category: "Quizzes", feature: "Deep Exam Simulator Quiz (15–30 Questions)", cost: "10 cr" },
  { category: "Flashcards", feature: "AI Flashcard Deck (Up to 15 Cards / 16–40 Cards)", cost: "5 cr / 8 cr" },
  { category: "RAG Notebook", feature: "PDF Upload & Indexing / Cited RAG Chat Question", cost: "5 cr / 2 cr" },
  { category: "Audio Podcasts", feature: "Dual-Host AI Audio Podcast (Standard ~5m / Deep ~12m)", cost: "50 cr / 90 cr" },
  { category: "Study Rooms", feature: "Live Quiz Battle Generation / In-Room AI Tutor", cost: "8 cr / 2 cr" },
  { category: "Planning & OCR", feature: "AI Timetable Auto-Schedule / Exam Plan / Handwriting OCR / DOI Lookup", cost: "6 / 6 / 8 / 2 cr" },
];

export const PRICING_COMPARISON = [
  { label: "AI Credit Allowance", free: "15 / day (00:00 UTC)", pro: "600 / month", premium: "1,800 / month" },
  { label: "Signup Welcome Bonus", free: "50 credits (14d)", pro: "Included", premium: "Included" },
  { label: "Unused Credit Rollover", free: "Daily resets 00:00 UTC", pro: "25% (up to 150 cr)", premium: "25% (up to 450 cr)" },
  { label: "Two-Sided Referral Bonus", free: "+100 cr each (30d)", pro: "+100 cr each (30d)", premium: "+100 cr each (30d)" },
  { label: "Manual Study Suite (Notes, FSRS, Rooms, Timetable)", free: "Unlimited (0 cr)", pro: "Unlimited (0 cr)", premium: "Unlimited (0 cr)" },
  { label: "One-Time Top-Up Packs", free: "Eligible (12m valid)", pro: "Eligible (12m valid)", premium: "Eligible (12m valid)" },
];

export const PRICING_FAQS = [
  {
    q: "How do daily free credits and expiry work?",
    a: "Every Free Scholar receives 15 AI credits per day plus a 50-credit Welcome Bonus (valid 14 days). Unused daily free credits reset at 00:00 UTC each day, and StudeQ always spends your soonest-expiring bucket first so nothing goes to waste.",
  },
  {
    q: "How does the +100 credit referral program work?",
    a: "Share your personal invite link from Settings → Referrals. When your friend signs up, verifies their email, and completes their first AI action, both of you receive +100 AI credits (valid 30 days), up to 10 rewarded referrals per month.",
  },
  {
    q: "How much do I save with annual billing in USD or INR?",
    a: "Annual billing saves over 33% on Student Pro ($59.99/yr or ₹1,999/yr) and Scholar ($119.99/yr or ₹4,999/yr). You can also stack one-time Top-Up Credit Packs (300 or 1,000 credits, valid 12 months) without a subscription.",
  },
  {
    q: "What happens if an AI generation fails?",
    a: "Every failed AI call is automatically refunded to the exact credit bucket it was deducted from, and every credit grant, spend, and expiry is logged transparently in your Credit Ledger.",
  },
  {
    q: "Do manual notes, flashcards, study rooms, and timetables cost credits?",
    a: "No. Creating manual notes, mind maps, flashcards, FSRS spaced-repetition reviews, study room chat, Pomodoro timers, and manual timetables are 100% free (0 credits).",
  },
];
