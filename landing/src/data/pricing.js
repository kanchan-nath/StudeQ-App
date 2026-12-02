export const PRICING_PLANS = [
  {
    planId: "free",
    name: "Free",
    badge: "Tier 01",
    description: "Basic access to get started with active recall.",
    priceMonthly: 0,
    priceYearly: 0,
    inrMonthly: 0,
    inrYearly: 0,
    isPopular: false,
    ctaLabel: "Start Free",
    ctaPath: "/register",
    features: [
      "5 AI quizzes per month",
      "Basic flashcard decks",
      "Limited AI tutor chat access",
      "Structured note summaries",
      "No credit card required",
    ],
  },
  {
    planId: "pro",
    name: "Pro",
    badge: "Most Popular",
    description: "For serious students building daily exam mastery.",
    priceMonthly: 9,
    priceYearly: 86,
    inrMonthly: 749,
    inrYearly: 7190,
    isPopular: true,
    ctaLabel: "Upgrade to Pro",
    ctaPath: "/upgrade",
    features: [
      "Unlimited AI quizzes",
      "Unlimited SM-2 flashcard decks",
      "Full AI tutor access",
      "Source-cited RAG Notebook",
      "Priority support",
    ],
  },
  {
    planId: "premium",
    name: "Premium",
    badge: "Tier 03",
    description: "Full power, no limits across heavy study workloads.",
    priceMonthly: 19,
    priceYearly: 182,
    inrMonthly: 1599,
    inrYearly: 15290,
    isPopular: false,
    ctaLabel: "Go Premium",
    ctaPath: "/upgrade",
    features: [
      "Everything in Pro",
      "Advanced AI models",
      "Custom AI study scheduler",
      "Early access to new features",
      "Priority processing queue",
    ],
  },
];

export const PRICING_COMPARISON = [
  { label: "AI Quiz Generation", free: "5 / month", pro: "Unlimited", premium: "Unlimited" },
  { label: "SM-2 Flashcard Decks", free: "Basic", pro: "Unlimited", premium: "Unlimited" },
  { label: "AI Tutor Chat Access", free: "Limited", pro: "Full Access", premium: "Full + Advanced Models" },
  { label: "Source-Cited RAG Notebook", free: "Starter", pro: "Included", premium: "Priority Capacity" },
  { label: "Custom AI Study Scheduler", free: "Basic Timetable", pro: "Timetable + Assignments", premium: "Custom AI Scheduler" },
  { label: "Support", free: "Standard Email", pro: "Priority Support", premium: "Priority + Early Access" },
];

export const PRICING_FAQS = [
  {
    q: "Do I need a credit card to use StudeQ Free?",
    a: "No. You can sign up for the Free tier without a credit card and immediately generate notes, flashcards, and up to 5 quizzes per month.",
  },
  {
    q: "How much do I save with annual billing?",
    a: "Yearly billing saves roughly 20% compared to paying month-to-month ($86/year vs $108/year on Pro; $182/year vs $228/year on Premium).",
  },
  {
    q: "How is INR pricing calculated?",
    a: "Checkout is processed securely via Razorpay. The INR toggle shows approximate rupee equivalents alongside the canonical USD plan tiers.",
  },
  {
    q: "What happens to my notes and decks if I downgrade?",
    a: "Your saved notes, quiz history, and flashcard decks remain in your account.",
  },
  {
    q: "Can I upgrade directly inside the StudeQ app?",
    a: "Yes. Log in or register on app-studeq.onrender.com and visit /upgrade anytime to switch to Pro or Premium.",
  },
];
