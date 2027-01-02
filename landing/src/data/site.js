import { appHref } from "@/lib/appUrl";

export const FEATURE_DROPDOWN_LINKS = [
  {
    label: "All Features",
    href: "/features/",
    desc: "Complete AI study suite overview",
  },
  {
    label: "AI Smart Notes",
    href: "/features/note/",
    desc: "Convert PDFs & lectures into clean outlines",
  },
  {
    label: "Smart Quiz Maker",
    href: "/features/quiz/",
    desc: "MCQ, True/False & short-answer practice",
  },
  {
    label: "SM-2 Flashcards",
    href: "/features/flashcard/",
    desc: "Spaced repetition scheduling before you forget",
  },
  {
    label: "Cited RAG Notebook",
    href: "/features/notebook/",
    desc: "Chat with your textbooks with exact citations",
  },
];

export const FOOTER_COLUMNS = [
  {
    title: "Features",
    links: [
      { label: "AI Smart Notes", href: "/features/note/" },
      { label: "Adaptive Quiz Maker", href: "/features/quiz/" },
      { label: "SM-2 Flashcards", href: "/features/flashcard/" },
      { label: "Cited RAG Notebook", href: "/features/notebook/" },
      { label: "All Features", href: "/features/" },
    ],
  },
  {
    title: "Study Guides",
    links: [
      { label: "AI Study Faster", href: "/blog/ai-study-faster/" },
      { label: "10/20/70 Rule of AI", href: "/blog/10-20-70-rule-of-ai/" },
      { label: "Quiz from Notes", href: "/blog/quiz-from-notes/" },
      { label: "Memorize 10x Faster", href: "/blog/how-to-memorize-10x-faster/" },
      { label: "All Blog Guides", href: "/blog/" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "AI for Study", href: "/ai-for-study/" },
      { label: "Best Free AI Tools", href: "/best-free-ai-tools/" },
      { label: "Pricing Plans", href: "/pricing/" },
      { label: "Log In", href: "/login/" },
      { label: "Start Free", href: "/register/" },
    ],
  },
  {
    title: "Company & Legal",
    links: [
      { label: "About Us", href: "/about/" },
      { label: "Our Mission", href: "/our-mission/" },
      { label: "Privacy Policy", href: "/privacy-policy/" },
      { label: "Terms of Service", href: "/terms/" },
      { label: "Contact", href: "/contact/" },
    ],
  },
];

// Reusable directory & launch-platform badges rendered in PublicFooter.
// Append future platform badges (e.g., Product Hunt, Toolify) to this array.
export const LAUNCH_BADGES = [
  {
    id: "fazier-launched",
    platform: "Fazier",
    href: "https://fazier.com/launches/studeq.onrender.com",
    imgSrc:
      "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=launched&theme=light",
    alt: "Fazier badge",
    width: 120,
  },
  {
    id: "fazier-featured",
    platform: "Fazier",
    href: "https://fazier.com/launches/studeq.onrender.com",
    imgSrc:
      "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=light",
    alt: "Fazier badge",
    width: 250,
  },
  {
    id: "tinylaunch-launching-soon",
    platform: "TinyLaunch",
    href: "https://tinylaunch.com",
    imgSrc: "https://tinylaunch.com/tinylaunch_badge_launching_soon.svg",
    alt: "TinyLaunch Badge",
    width: 202,
  },
];

export const COGNITIVE_PILLARS = [
  {
    step: "01",
    title: "Active Recall",
    summary:
      "Retrieve concepts from memory through adaptive quizzes instead of passive rereading.",
    tag: "Retrieval Practice",
  },
  {
    step: "02",
    title: "Spaced Repetition",
    summary:
      "SM-2 interval scheduling surfaces each flashcard right before your memory decays.",
    tag: "SM-2 Scheduler",
  },
  {
    step: "03",
    title: "Source-Cited RAG",
    summary:
      "Notebook Q&A indexes your uploaded PDFs and grounds explanations in your own material.",
    tag: "Vector Grounded",
  },
  {
    step: "04",
    title: "Targeted Diagnosis",
    summary:
      "Quiz analytics highlight weak chapters and missed concepts so revision stays focused.",
    tag: "Gap Analytics",
  },
];

export const BENTO_CARDS = [
  {
    id: "notes",
    badge: "Ingestion Engine",
    title: "Instant Document-to-Notes",
    description:
      "Upload PDFs, images of handwritten pages, or raw lecture text. StudeQ extracts clean structure, key definitions, and formula summaries.",
    href: "/features/note/",
    cta: "Explore AI Notes",
    wide: true,
    accent: "blue",
  },
  {
    id: "flashcards",
    badge: "SM-2 Algorithm",
    title: "Adaptive Spaced Repetition",
    description:
      "Review cards based on your confidence rating (Again, Hard, Good, Easy) so hard topics reappear sooner.",
    href: "/features/flashcard/",
    cta: "Explore Flashcards",
    wide: false,
    accent: "violet",
  },
  {
    id: "quiz",
    badge: "Test Engine",
    title: "Multi-Format Quiz Generator",
    description:
      "Generate multiple-choice, true/false, and short-answer practice tests directly from notes or PDFs with instant explanations.",
    href: "/features/quiz/",
    cta: "Explore Quizzes",
    wide: false,
    accent: "emerald",
  },
  {
    id: "notebook",
    badge: "RAG Grounding",
    title: "Source-Cited Notebook",
    description:
      "Ask questions against your uploaded textbooks and lecture slides without mixing in unrelated web guesses.",
    href: "/features/notebook/",
    cta: "Explore Notebook",
    wide: false,
    accent: "amber",
  },
  {
    id: "planner",
    badge: "Timetable & Deadlines",
    title: "Study Schedule & Assignments",
    description:
      "Keep weekly timetables, assignment deadlines, and subject tasks organized alongside your AI study materials.",
    href: "/features/",
    cta: "See Full Suite",
    wide: false,
    accent: "violet",
  },
];

export const HOME_FAQS = [
  {
    q: "Is StudeQ free to start?",
    a: "Yes. The Free Starter tier includes 5 AI quizzes per month, basic flashcard decks, and starter AI tutor access with no credit card required.",
  },
  {
    q: "What study materials can I upload to StudeQ?",
    a: "You can upload PDF textbooks, lecture slides, images of handwritten notes, or paste plain text directly into StudeQ.",
  },
  {
    q: "How does StudeQ avoid generic chatbot hallucinations?",
    a: "In Notebook RAG mode, StudeQ chunks and embeds your uploaded documents into isolated user namespaces so answers are grounded in your course materials.",
  },
  {
    q: "How do StudeQ flashcards help long-term memory?",
    a: "StudeQ pairs AI-generated question/answer cards with SM-2 spaced repetition intervals so harder cards return sooner and mastered concepts space out automatically.",
  },
  {
    q: "Does StudeQ support STEM subjects and math formulas?",
    a: "Yes. Notes, quizzes, and tutor responses support KaTeX mathematical notation, scientific equations, and structured technical explanations.",
  },
  {
    q: "Can I cancel or switch plans anytime?",
    a: "Yes. You can start on Free and upgrade to Pro or Premium whenever you need unlimited quizzes, flashcards, and full AI tutor access.",
  },
];
