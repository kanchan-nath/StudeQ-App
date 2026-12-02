export const CORE_FEATURES = [
  {
    slug: "note",
    route: "/features/note",
    name: "AI Smart Notes",
    badge: "AI Note Taker",
    accent: "blue",
    ctaLabel: "Try AI Notes Free",
    ctaPath: "/register",
    seoTitle: "AI Smart Notes — PDFs & Lectures to Study Guides",
    seoDescription:
      "Turn lecture transcripts, PDF chapters, and handwritten note photos into structured Markdown and LaTeX study guides fast with StudeQ AI Smart Notes.",
    h1Prefix: "Turn Raw Lectures & PDFs Into ",
    h1Highlight: "Exam-Ready Notes.",
    subtitle:
      "Paste messy lecture notes, upload a PDF, or scan a handout image. StudeQ extracts key definitions, structures headings, and formats formulas automatically.",
    preview: {
      sourceLabel: "Lecture_04_Cellular_Respiration.pdf",
      modeLabel: "Structured Summary",
      heading: "Chemiosmotic Coupling Hypothesis",
      bullets: [
        "Electron transport across Complexes I–IV establishes an electrochemical H+ gradient.",
        "ATP Synthase (F₀F₁) uses the proton-motive force to phosphorylate ADP into ATP.",
        "Yield: ~30–32 ATP molecules per oxidized glucose molecule.",
      ],
      highlight: "Formula focus: ΔG = ΔH − TΔS (exergonic coupling drives synthesis)",
    },
    capabilities: [
      {
        title: "PDF & OCR Image Ingestion",
        desc: "Extract clean text from digital PDFs and photographed whiteboard/notebook pages.",
      },
      {
        title: "Hierarchical Outlines",
        desc: "Automatically organizes dense prose into scannable H2 sections, bullet takeaways, and key terms.",
      },
      {
        title: "Math & Science Formatting",
        desc: "Preserves equations and technical terminology cleanly with KaTeX rendering.",
      },
      {
        title: "One-Click Study Conversion",
        desc: "Send any generated note directly into quizzes or SM-2 flashcard decks.",
      },
    ],
    howToSteps: [
      {
        title: "Upload or Paste Material",
        description: "Drop a PDF chapter, upload a note image, or paste your class transcript.",
      },
      {
        title: "AI Extracts Core Concepts",
        description: "StudeQ identifies key definitions, formulas, and logical hierarchies.",
      },
      {
        title: "Review & Quiz Yourself",
        description: "Edit your structured summary and spin up practice questions immediately.",
      },
    ],
    faqs: [
      {
        q: "What file formats work with AI Smart Notes?",
        a: "StudeQ accepts PDF documents, images of handwritten or printed notes, and pasted plain text.",
      },
      {
        q: "Can I edit notes after StudeQ generates them?",
        a: "Yes. Every generated note opens in an editable workspace so you can refine wording and add personal examples.",
      },
      {
        q: "Does it preserve math and chemistry notation?",
        a: "Yes. Mathematical formulas and scientific expressions render cleanly with KaTeX formatting.",
      },
      {
        q: "Can I turn those notes into flashcards or quizzes?",
        a: "Yes. You can convert your study materials directly into practice quizzes and spaced repetition flashcards inside StudeQ.",
      },
    ],
  },
  {
    slug: "quiz",
    route: "/features/quiz",
    name: "Adaptive Quiz Maker",
    badge: "Smart Quiz Maker",
    accent: "emerald",
    ctaLabel: "Generate a Quiz Free",
    ctaPath: "/quiz/create",
    seoTitle: "AI Quiz Maker — Practice Tests From Notes & PDFs",
    seoDescription:
      "Generate multiple-choice, true/false, and short-answer practice quizzes from your PDFs and lecture notes in seconds with instant answer explanations.",
    h1Prefix: "Turn Any Notes Into ",
    h1Highlight: "Adaptive Quizzes",
    h1Suffix: " in Seconds.",
    subtitle:
      "Stop guessing what will be on the exam. Upload your syllabus, notes, or textbook PDF and test yourself with instant answer rationales.",
    preview: {
      sourceLabel: "Quiz Question 3 of 10",
      modeLabel: "Multiple Choice",
      heading: "Which enzyme catalyzes the rate-limiting step of glycolysis?",
      bullets: [
        "A) Hexokinase",
        "B) Phosphofructokinase-1 (PFK-1) — Correct",
        "C) Pyruvate kinase",
        "D) Aldolase",
      ],
      highlight:
        "Explanation: PFK-1 converts fructose-6-phosphate to fructose-1,6-bisphosphate and is allosterically regulated by ATP and citrate.",
    },
    capabilities: [
      {
        title: "Multiple Question Formats",
        desc: "Mix multiple-choice, true/false, and conceptual recall prompts in one session.",
      },
      {
        title: "Difficulty Calibration",
        desc: "Choose foundational recall checks or exam-hard application questions.",
      },
      {
        title: "Detailed Rationales",
        desc: "Every answer includes a concise explanation showing why options are right or wrong.",
      },
      {
        title: "Score & History Tracking",
        desc: "Review past quiz attempts to focus on topics where your accuracy dipped.",
      },
    ],
    howToSteps: [
      {
        title: "Choose Your Input",
        description: "Pick a topic, paste lecture notes, or upload a PDF chapter.",
      },
      {
        title: "Set Types & Difficulty",
        description: "Select question count, format mix, and target difficulty level.",
      },
      {
        title: "Test & Review Explanations",
        description: "Take the timed or untimed quiz and review explanations for missed items.",
      },
    ],
    faqs: [
      {
        q: "How many quizzes can I create on the Free plan?",
        a: "The Free Starter tier includes 5 AI-generated quizzes per month. Pro and Premium plans unlock unlimited quizzes.",
      },
      {
        q: "Can I generate a quiz directly from a PDF?",
        a: "Yes. Upload your textbook chapter or lecture slides PDF and StudeQ extracts the content to build relevant test questions.",
      },
      {
        q: "Do quiz questions include explanations?",
        a: "Yes. Each generated question comes with an answer key and clear rationale so you learn from mistakes immediately.",
      },
      {
        q: "Can teachers use StudeQ to draft classroom quizzes?",
        a: "Yes. Educators use StudeQ to draft formative checks and topic quizzes from reading handouts in minutes.",
      },
    ],
  },
  {
    slug: "flashcard",
    route: "/features/flashcard",
    name: "SM-2 Flashcards",
    badge: "Spaced Repetition",
    accent: "violet",
    ctaLabel: "Build My Deck Free",
    ctaPath: "/flashcards/create",
    seoTitle: "AI Flashcard Maker With SM-2 Spaced Repetition",
    seoDescription:
      "Turn PDFs, topics, and class notes into active recall flashcards scheduled with SM-2 spaced repetition so you review each card right before forgetting.",
    h1Prefix: "AI Flashcards Scheduled ",
    h1Highlight: "Before You Forget.",
    subtitle:
      "Create active-recall flashcard decks from any PDF or topic in seconds, then study on an SM-2 spaced repetition schedule built for long-term memory.",
    preview: {
      sourceLabel: "Neuroscience Deck · Card 12",
      modeLabel: "SM-2 Active Recall",
      heading: "What is the primary role of the hippocampus in memory?",
      bullets: [
        "Consolidating short-term declarative memories into long-term cortical storage.",
        "Confidence rating adjusts your next interval automatically:",
        "Again (1m) · Hard (10m) · Good (1d) · Easy (4d)",
      ],
      highlight: "Spaced intervals prevent forgetting-curve drop-offs before exam week.",
    },
    capabilities: [
      {
        title: "Topic, Text, or PDF Decks",
        desc: "Generate structured front/back cards from scratch, a topic prompt, or an uploaded PDF.",
      },
      {
        title: "SM-2 Interval Scheduling",
        desc: "Rate each recall attempt to automatically shorten hard card intervals and space easy ones.",
      },
      {
        title: "Keyboard-First Flip Viewer",
        desc: "Fly through daily review queues cleanly without cluttered distractions.",
      },
      {
        title: "Deck Organization",
        desc: "Keep flashcards grouped by course, exam unit, and mastery status.",
      },
    ],
    howToSteps: [
      {
        title: "Pick Source or Topic",
        description: "Upload a PDF, enter a subject topic, or write cards from scratch.",
      },
      {
        title: "Review & Flip Cards",
        description: "Retrieve the answer mentally before flipping to check accuracy.",
      },
      {
        title: "Rate Recall Difficulty",
        description: "Select Again, Hard, Good, or Easy so StudeQ schedules the next review.",
      },
    ],
    faqs: [
      {
        q: "What is SM-2 spaced repetition?",
        a: "SM-2 is a proven spaced-repetition algorithm that schedules card reviews right as your memory begins to fade, maximizing retention per minute studied.",
      },
      {
        q: "Can I make flashcards from a PDF?",
        a: "Yes. Upload any text-based PDF in the Flashcards Creator and StudeQ extracts high-yield concepts into cards.",
      },
      {
        q: "Can I create or edit cards manually?",
        a: "Yes. Alongside AI generation, you can build decks from scratch and edit any card.",
      },
      {
        q: "Is there a free flashcard tier?",
        a: "Yes. Free Starter accounts include basic flashcard creation and review; Pro and Premium unlock unlimited decks.",
      },
    ],
  },
  {
    slug: "notebook",
    route: "/features/notebook",
    name: "Source-Cited RAG Notebook",
    badge: "Cited Document Q&A",
    accent: "amber",
    ctaLabel: "Open Cited Notebook",
    ctaPath: "/notebook",
    seoTitle: "Source-Cited RAG Notebook — Chat With PDFs",
    seoDescription:
      "Upload PDFs and course readings to ask study questions grounded strictly in your uploaded sources using isolated vector retrieval, reducing hallucinations.",
    h1Prefix: "Chat With Your Textbooks — ",
    h1Highlight: "Grounded in Your Sources.",
    subtitle:
      "Upload syllabi, research papers, or textbook chapters. StudeQ indexes your documents with isolated vector namespaces so answers come from your actual material.",
    preview: {
      sourceLabel: "Organic_Chem_Ch7.pdf · Indexed",
      modeLabel: "RAG Grounded Answer",
      heading: "Why do SN2 reactions proceed with inversion of stereochemistry?",
      bullets: [
        "Retrieved chunk: Backside nucleophilic attack occurs 180° opposite the leaving group.",
        "Concerted single-step transition state prevents racemization.",
        "Grounded strictly in your uploaded document chunks.",
      ],
      highlight: "Isolated user namespace keeps your uploaded files private to your account.",
    },
    capabilities: [
      {
        title: "Document Chunking & Indexing",
        desc: "Long PDFs are split, embedded, and indexed into Pinecone per user and document.",
      },
      {
        title: "Scoped Document Queries",
        desc: "Query a single uploaded textbook or chapter without cross-file noise.",
      },
      {
        title: "Plain-English Explanations",
        desc: "Ask follow-up questions on dense paragraphs until the core concept clicks.",
      },
      {
        title: "Privacy-Isolated Namespaces",
        desc: "Your documents stay scoped to your authenticated user ID.",
      },
    ],
    howToSteps: [
      {
        title: "Upload Your Document",
        description: "Add a textbook PDF or reading packet to your Notebook library.",
      },
      {
        title: "Vector Indexing Runs Automatically",
        description: "StudeQ extracts text, chunks paragraphs, and indexes semantic embeddings.",
      },
      {
        title: "Ask Grounded Questions",
        description: "Ask specific concept questions answered directly from your indexed pages.",
      },
    ],
    faqs: [
      {
        q: "How is RAG Notebook different from a regular AI chatbot?",
        a: "Generic chatbots guess from broad training memory. StudeQ Notebook retrieves relevant chunks directly from your uploaded document before answering.",
      },
      {
        q: "Are my uploaded PDFs shared with other users?",
        a: "No. Vector embeddings and queries are isolated by your user ID namespace.",
      },
      {
        q: "What file types work in Notebook?",
        a: "Text-based PDF documents work best for fast chunking and semantic retrieval.",
      },
      {
        q: "Can I still use AI Tutor alongside Notebook?",
        a: "Yes. You can switch between document-grounded Notebook sessions and subject-aware study tools anytime.",
      },
    ],
  },
];

export const FEATURE_BY_SLUG = Object.fromEntries(
  CORE_FEATURES.map((feature) => [feature.slug, feature])
);

export const HUB_EXTRA_TOOLS = [
  {
    name: "Study Timetable & Assignments",
    badge: "Organization",
    description:
      "Track weekly class blocks, exam prep windows, and assignment deadlines in one student calendar.",
    href: "/features/",
  },
  {
    name: "AI Study Tutor",
    badge: "Guided Help",
    description:
      "Ask step-by-step follow-up questions when stuck on a hard formula, mechanism, or essay prompt.",
    href: "/features/notebook/",
  },
];

export const WORKFLOW_COMPARISON = [
  {
    dimension: "Reading 60-page PDFs",
    traditional: "Hours of passive highlighting with low next-week recall.",
    studeq: "Instant structured summary + targeted active-recall flashcards.",
  },
  {
    dimension: "Exam Practice",
    traditional: "Writing practice questions manually the night before.",
    studeq: "Multi-format quizzes generated from your own notes in seconds.",
  },
  {
    dimension: "Review Timing",
    traditional: "Guessing what to cram without tracking weak areas.",
    studeq: "SM-2 spaced repetition schedules difficult cards automatically.",
  },
  {
    dimension: "Source Accuracy",
    traditional: "Generic chatbot answers disconnected from your syllabus.",
    studeq: "RAG Notebook indexes your uploaded textbook chapters directly.",
  },
];
