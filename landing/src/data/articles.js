export const ARTICLES = [
  {
    slug: "10-20-70-rule-of-ai",
    route: "/blog/10-20-70-rule-of-ai",
    kind: "blog",
    category: "AI Frameworks",
    readingTime: "6 min read",
    publishedAt: "2026-07-01",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: true,
    title: "What Is the 10/20/70 Rule of AI? A Practical Framework",
    description:
      "Learn how the 10/20/70 rule breaks down AI project success into algorithms, data infrastructure, and workflow adoption—plus how it applies to active studying.",
    h1: "What Is the 10/20/70 Rule of AI? A Practical Framework",
    takeaway:
      "Successful AI systems depend 10% on model choice, 20% on clean data & retrieval infrastructure, and 70% on human workflow adoption.",
    sections: [
      {
        id: "origins",
        heading: "Where the 10/20/70 Rule Comes From",
        paragraphs: [
          "When teams discuss artificial intelligence, the conversation usually starts with the model: which LLM is running, what benchmark score it achieved, and how prompts are tuned. Yet engineers who ship AI into production know the algorithm is rarely the bottleneck.",
          "The 10/20/70 rule—often called the AI success ratio—captures this balance: roughly 10% algorithms, 20% data and infrastructure, and 70% people, process, and workflow adoption.",
        ],
      },
      {
        id: "the-10-percent",
        heading: "The 10%: Algorithms Get Too Much Credit",
        paragraphs: [
          "Model selection and prompt engineering are easy to benchmark. For most applied study and productivity tasks, moving between strong foundation models matters far less than whether the underlying source material is accurate and easy to review.",
          "Get the model to good-enough fast, then spend your engineering effort on the remaining 90%.",
        ],
      },
      {
        id: "in-study-tools",
        heading: "What This Looks Like in a Study Tool",
        paragraphs: [
          "In a study platform, the LLM generating flashcards or quiz questions is the 10%. The 20% is how cleanly your PDFs, handwritten images, and notes are parsed, chunked, and indexed for RAG.",
          "The 70% is whether the review experience fits smoothly into a 15-minute daily habit with SM-2 spaced repetition rather than feeling like extra homework.",
        ],
      },
      {
        id: "the-20-percent",
        heading: "The 20%: Data Infrastructure Is the Quiet Killer",
        paragraphs: [
          "Data infrastructure covers ingestion pipelines, deduplication, vector embeddings, namespace isolation, and schema validation. When a RAG tutor retrieves outdated or poorly chunked text, a larger model cannot fix the bad context.",
        ],
      },
      {
        id: "the-70-percent",
        heading: "The 70%: People, Process, and Adoption",
        paragraphs: [
          "Even the sharpest AI pipeline fails if students do not trust the answers or cannot fit the tool into exam prep. Source citations, editable notes, and fast active recall loops close the adoption gap.",
        ],
        items: [
          "Audit where time actually goes across models, data, and UX.",
          "Freeze model tuning once accuracy crosses your evaluation bar.",
          "Invest in clean document chunking and source grounding.",
          "Design short, friction-free daily study sessions.",
        ],
      },
    ],
    faqs: [
      {
        q: "What does 10/20/70 stand for in AI?",
        a: "It stands for 10% algorithms and models, 20% data and infrastructure, and 70% people, process, and workflow adoption.",
      },
      {
        q: "How does StudeQ apply the 10/20/70 rule?",
        a: "StudeQ pairs fast inference (10%) with clean PDF/OCR ingestion and vector-indexed namespaces (20%) inside an active-recall workflow built for daily exam prep (70%).",
      },
    ],
  },
  {
    slug: "quiz-from-notes",
    route: "/blog/quiz-from-notes",
    kind: "blog",
    category: "Study Techniques",
    readingTime: "6 min read",
    publishedAt: "2026-07-05",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "How to Generate a Quiz from Notes with AI (Free & Online)",
    description:
      "Turn your class notes or PDFs into a practice quiz in seconds. Learn why self-testing beats rereading and follow a step-by-step notes-to-quiz workflow.",
    h1: "How to Generate a Quiz from Notes with AI — Free and Online",
    takeaway:
      "Converting class notes into short active-recall quizzes strengthens memory retrieval far more effectively than passive rereading.",
    sections: [
      {
        id: "why-quizzes-beat-rereading",
        heading: "Why Converting Notes into a Quiz Works Better Than Rereading",
        paragraphs: [
          "Most students default to rereading highlighted notes before an exam. Rereading creates fluency illusion—material looks familiar, so it feels learned—even when recall fails on blank test paper.",
          "When you convert notes into a quiz, your brain has to retrieve concepts actively without cues, reinforcing long-term retention.",
        ],
      },
      {
        id: "step-by-step",
        heading: "How to Make a Quiz from Notes — Step by Step",
        paragraphs: [
          "Follow this five-step workflow to turn any lecture outline or textbook chapter into high-yield practice.",
        ],
        items: [
          "Gather notes from one focused topic or chapter.",
          "Paste your text or upload a text-based PDF into StudeQ Quiz Maker.",
          "Choose multiple-choice, true/false, or short-answer formats (10–15 questions per session).",
          "Review answers and read explanations immediately for missed items.",
          "Retest after 24 hours and again before exam week.",
        ],
      },
      {
        id: "pdf-notes",
        heading: "What If Your Notes Are in a PDF?",
        paragraphs: [
          "Lecture slides and textbook chapters can be uploaded directly as PDFs. StudeQ extracts structured text automatically so you do not have to copy and paste paragraph by paragraph.",
        ],
        items: [
          "Prefer clean text-based PDFs when available.",
          "Combine related lecture chapters for cumulative exam practice.",
          "Review generated questions once to verify technical terminology.",
        ],
      },
    ],
    faqs: [
      {
        q: "How many questions should I put in one quiz from notes?",
        a: "10 to 15 targeted questions per chapter keeps cognitive load focused and makes daily review easy to complete.",
      },
      {
        q: "Can I make quizzes from notes for free on StudeQ?",
        a: "Yes. The StudeQ Free Starter tier includes 5 AI-generated quizzes per month with no credit card required.",
      },
    ],
  },
  {
    slug: "ai-quiz-generator",
    route: "/blog/ai-quiz-generator",
    kind: "blog",
    category: "AI Tools",
    readingTime: "5 min read",
    publishedAt: "2026-07-06",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "AI Quiz Generator: Create Tests from PDF & Text in Seconds",
    description:
      "Discover how an AI quiz generator turns PDFs, textbook chapters, and raw notes into customizable practice tests with instant rationales.",
    h1: "AI Quiz Generator: Create Practice Tests from PDF & Text in Seconds",
    takeaway:
      "The best AI quiz generators go beyond trivia by matching difficulty level, grounding questions in your PDFs, and explaining every answer.",
    sections: [
      {
        id: "how-it-works",
        heading: "What Is an AI Quiz Generator and How Does It Work?",
        paragraphs: [
          "An AI quiz generator parses your study material—whether pasted text or uploaded PDFs—identifies core relationships and definitions, and drafts structured questions alongside answer keys and explanations.",
        ],
      },
      {
        id: "workflow",
        heading: "Step-by-Step: How to Generate Quizzes from Any Material",
        paragraphs: [
          "A repeatable quiz workflow turns raw reading assignments into active exam prep in under a minute.",
        ],
        items: [
          "Choose your input source: PDF chapter, topic prompt, or pasted notes.",
          "Select question types (MCQ, True/False, Short Answer).",
          "Set difficulty level to match introductory or exam-level depth.",
          "Complete the quiz and inspect rationales on every missed question.",
        ],
      },
      {
        id: "studeq-advantage",
        heading: "StudeQ: Built for Retention Beyond One Quiz",
        paragraphs: [
          "Unlike standalone form builders, StudeQ connects quiz generation with SM-2 flashcards, structured notes, and a source-cited RAG notebook inside one study workspace.",
        ],
      },
    ],
    faqs: [
      {
        q: "Is there a free AI quiz generator for students?",
        a: "Yes. StudeQ offers a Free Starter tier with 5 AI quizzes per month, plus Pro and Premium tiers for unlimited generation.",
      },
      {
        q: "Can an AI quiz generator read PDF textbooks?",
        a: "Yes. StudeQ extracts text from uploaded PDF chapters and generates tailored questions directly from your course reading.",
      },
    ],
  },
  {
    slug: "how-to-memorize-10x-faster",
    route: "/blog/how-to-memorize-10x-faster",
    kind: "blog",
    category: "Exam Prep",
    readingTime: "6 min read",
    publishedAt: "2026-07-08",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "5 Science-Backed Techniques to Memorize Faster",
    description:
      "Learn how to memorize faster for exams using active recall, SM-2 spaced repetition, the 7-3-2-1 method, and focused 20/20/20 intervals.",
    h1: "How to Memorize Faster: 5 Science-Backed Techniques for Students",
    takeaway:
      "Combining active recall with spaced repetition (such as SM-2 or the 7-3-2-1 schedule) dramatically outperforms marathon cramming.",
    sections: [
      {
        id: "active-recall",
        heading: "1. Active Recall: The Foundation of Fast Memorization",
        paragraphs: [
          "Active recall means retrieving facts or concepts from memory without looking at the source. Closing your notes and forcing yourself to answer what you just read builds far stronger recall than highlighting.",
        ],
      },
      {
        id: "spaced-repetition",
        heading: "2. Spaced Repetition & The 7-3-2-1 Method",
        paragraphs: [
          "Spaced repetition reviews material at expanding intervals to interrupt the forgetting curve before memory drops off.",
        ],
        items: [
          "First review: 7 hours after your initial study session.",
          "Second review: 3 days later to reinforce recall.",
          "Third review: 2 weeks later to consolidate long-term memory.",
          "Final review: 1 month out before cumulative finals.",
        ],
      },
      {
        id: "focused-intervals",
        heading: "3. Focused Study Blocks & Eye/Brain Rest",
        paragraphs: [
          "Short, distraction-free study intervals paired with brief visual resets prevent cognitive fatigue during heavy memorization sessions.",
        ],
      },
      {
        id: "with-studeq",
        heading: "4. Automating Spaced Repetition with StudeQ",
        paragraphs: [
          "Instead of tracking paper review calendars by hand, StudeQ converts your notes into SM-2 flashcards that schedule difficult cards sooner and space mastered concepts automatically.",
        ],
      },
    ],
    faqs: [
      {
        q: "What is the 2-7-30 rule in studying?",
        a: "The 2-7-30 rule is a spaced repetition cadence where you review new material on Day 2, Day 7, and Day 30 after learning it.",
      },
      {
        q: "How can I memorize dense material in less time?",
        a: "Do a quick active recall pass (explain the concept out loud without notes), convert gaps into flashcards, and review missed cards on an SM-2 schedule.",
      },
    ],
  },
  {
    slug: "ai-study-faster",
    route: "/blog/ai-study-faster",
    kind: "blog",
    category: "Study Techniques",
    readingTime: "5 min read",
    publishedAt: "2026-07-10",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "How to Use AI to Study Faster (Without Cheating Yourself)",
    description:
      "Learn where AI actually accelerates studying—formatting notes, generating quizzes, and scheduling spaced reviews—without replacing real understanding.",
    h1: "How to Use AI to Study Faster (Without Cheating Yourself)",
    takeaway:
      "Use AI to eliminate mechanical prep (flashcards, quizzes, summaries), while keeping the hard mental effort of retrieval and problem-solving yours.",
    sections: [
      {
        id: "helps-vs-hurts",
        heading: "Where AI Actually Helps, and Where It Quietly Hurts",
        paragraphs: [
          "Most debates about AI in studying confuse generating study materials with retaining them. AI is fast at turning raw lecture notes into quizzes and flashcards; it cannot build neural pathways for you.",
          "If you ask AI to solve homework for you, learning drops. If you use AI to test yourself on notes you wrote, retention climbs.",
        ],
      },
      {
        id: "honest-routine",
        heading: "A Study Routine That Uses AI Well",
        paragraphs: [
          "Follow this five-part routine so AI multiplies your study speed without hollowing out comprehension.",
        ],
        items: [
          "Attend lecture or skim the chapter first to build initial context.",
          "Write messy first-pass notes in your own words.",
          "Use StudeQ to turn those notes into flashcards and practice quizzes.",
          "Test yourself on an SM-2 schedule rather than cramming.",
          "Ask the AI Tutor for alternate explanations only when genuinely stuck.",
        ],
      },
    ],
    faqs: [
      {
        q: "Does using AI make students lazy learners?",
        a: "Only when used to outsource thinking. When used to generate active-recall quizzes and spaced flashcards from your own materials, AI deepens retention.",
      },
    ],
  },
  {
    slug: "ai-quiz-for-teacher",
    route: "/blog/ai-quiz-for-teacher",
    kind: "blog",
    category: "For Teachers",
    readingTime: "5 min read",
    publishedAt: "2026-07-12",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "AI Quiz for Teachers: Best Free Generators & How to Use Them",
    description:
      "Save hours of weekly prep with free AI quiz generators for teachers. Follow a step-by-step workflow to turn classroom PDFs into formative assessments.",
    h1: "AI Quiz for Teachers: The Best Free Generators That Actually Work",
    takeaway:
      "AI quiz generators handle repetitive question drafting from classroom handouts so educators can spend more time on feedback and instruction.",
    sections: [
      {
        id: "why-teachers",
        heading: "Why Teachers Use AI Quiz Generators",
        paragraphs: [
          "Educators spend hours every week drafting, formatting, and checking formative quizzes. An AI quiz maker handles initial question assembly from your lesson PDFs while keeping teacher review in control.",
        ],
      },
      {
        id: "pdf-workflow",
        heading: "How to Generate a Classroom Quiz from a PDF",
        paragraphs: [
          "Turn textbook chapters or reading packets into clean question sets in five steps.",
        ],
        items: [
          "Upload your lesson PDF or paste reading notes.",
          "Select multiple-choice, true/false, or short-answer question types.",
          "Choose question count and appropriate difficulty level.",
          "Review and refine wording or distractors before sharing.",
        ],
      },
    ],
  },
  {
    slug: "best-ai-tools-for-teachers",
    route: "/blog/best-ai-tools-for-teachers",
    kind: "blog",
    category: "For Teachers",
    readingTime: "5 min read",
    publishedAt: "2026-07-14",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "Best AI Tools for Teachers in 2026: Free & Paid Options",
    description:
      "Explore practical AI tools for teachers in 2026 including free quiz builders, structured study guides, and classroom preparation workflows.",
    h1: "Best AI Tools for Teachers in 2026: Free & Paid Options",
    takeaway:
      "Combining a dedicated quiz/study generator like StudeQ with presentation and LMS tools cuts weekly administrative prep significantly.",
    sections: [
      {
        id: "what-are-teaching-tools",
        heading: "What Are AI Teaching Tools and Why Use Them?",
        paragraphs: [
          "AI teaching tools assist educators with drafting formative assessments, summarizing dense readings, and building differentiated practice materials.",
        ],
      },
      {
        id: "free-stack",
        heading: "Free AI Tools for Classroom Prep",
        paragraphs: [
          "Budget-conscious educators worldwide can combine strong free tiers across core teaching workflows.",
        ],
        items: [
          "StudeQ Free Tier: Draft practice quizzes, flashcards, and structured study guides from PDFs.",
          "Design & Slide Tools: Build visual classroom handouts and lecture decks quickly.",
          "General LLM Assistants: Brainstorm lesson hooks, rubrics, and differentiated examples.",
        ],
      },
    ],
  },
  {
    slug: "how-ai-is-changing-the-way-students-learn-in-2026",
    route: "/blog/how-ai-is-changing-the-way-students-learn-in-2026",
    kind: "blog",
    category: "AI Frameworks",
    readingTime: "5 min read",
    publishedAt: "2026-07-18",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "How AI Is Changing the Way Students Learn in 2026",
    description:
      "See how personalized tutoring, source-grounded RAG notebooks, and automated spaced repetition are transforming student study habits in 2026.",
    h1: "How AI Is Changing the Way Students Learn in 2026",
    takeaway:
      "Modern student AI has shifted from generic chat prompts to source-grounded notebooks, adaptive quizzes, and personalized review schedules.",
    sections: [
      {
        id: "learning-revolution",
        heading: "From Generic Chatbots to Grounded Study Systems",
        paragraphs: [
          "Early AI tools offered one-off chat answers detached from a student's actual syllabus. In 2026, dedicated learning platforms integrate document parsing, vector retrieval, active recall quizzes, and SM-2 flashcard scheduling in one place.",
        ],
      },
      {
        id: "core-shifts",
        heading: "Three Shifts Shaping Modern Exam Prep",
        paragraphs: [
          "Students increasingly rely on tools that verify answers against uploaded course PDFs and adapt review cadence to individual memory curves.",
        ],
        items: [
          "Source-grounded Q&A over textbook PDFs reduces hallucination risk.",
          "Automated quiz and flashcard generation eliminates hours of manual formatting.",
          "Integrated study timetables connect daily tasks directly to exam dates.",
        ],
      },
    ],
  },
  {
    slug: "ai-for-study",
    route: "/ai-for-study",
    kind: "pillar",
    category: "Study Guides",
    readingTime: "7 min read",
    publishedAt: "2026-07-01",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "AI for Study: Learn Faster & Smarter with Artificial Intelligence",
    description:
      "Complete guide to using AI for study: turn PDFs and notes into summaries, adaptive quizzes, and SM-2 flashcards to boost retention.",
    h1: "AI for Study: Learn Faster & Smarter",
    takeaway:
      "Pairing AI summarization with active recall testing and SM-2 spaced repetition creates an adaptable study system for any subject.",
    sections: [
      {
        id: "what-is-ai-study",
        heading: "What Is AI for Study?",
        paragraphs: [
          "AI for study uses specialized educational tools to structure lecture notes, generate practice quizzes, schedule flashcards, and explain difficult concepts at your own pace.",
        ],
      },
      {
        id: "why-it-works",
        heading: "How AI Transforms Your Study Routine",
        paragraphs: [
          "Instead of spending 80% of study time copying definitions, you can spend that time actively testing recall and fixing weak topics.",
        ],
        items: [
          "Condense long textbook chapters into structured summaries.",
          "Practice exam-style questions calibrated to your notes.",
          "Automate spaced repetition intervals so hard cards appear right before you forget.",
          "Track progress across subjects and assignment deadlines.",
        ],
      },
      {
        id: "practical-tips",
        heading: "Practical AI Study Tips",
        paragraphs: [
          "Start by uploading your own lecture PDFs into StudeQ, generate a baseline 10-question quiz to spot gaps, and review missed topics with SM-2 flashcards.",
        ],
      },
    ],
    faqs: [
      {
        q: "What is the best way to start using AI for studying?",
        a: "Upload one chapter of your own notes or textbook PDF, generate a short quiz to diagnose weak areas, and use spaced flashcards for missed concepts.",
      },
    ],
  },
  {
    slug: "best-free-ai-tools",
    route: "/best-free-ai-tools",
    kind: "pillar",
    category: "AI Tools",
    readingTime: "7 min read",
    publishedAt: "2026-07-02",
    updatedAt: "2026-12-02",
    author: "Kanchan Nath",
    featured: false,
    title: "Best Free AI Tools for Students & Learners",
    description:
      "Curated guide to choosing free AI tools for studying, note organization, quiz creation, and research without getting overwhelmed.",
    h1: "Best Free AI Tools: Your Practical Student Guide",
    takeaway:
      "Choose purpose-built tools with transparent free tiers—like StudeQ for notes, quizzes, flashcards, and PDF RAG—over juggling disconnected chat windows.",
    sections: [
      {
        id: "why-free-tools",
        heading: "Why Purpose-Built Free AI Tools Matter",
        paragraphs: [
          "Students do not need enterprise budgets to benefit from AI. Strong free tiers cover note structuring, quiz practice, flashcard scheduling, and document research.",
        ],
      },
      {
        id: "how-to-choose",
        heading: "How to Choose the Right AI Study Tool",
        paragraphs: [
          "Before committing to any study platform, evaluate four practical criteria:",
        ],
        items: [
          "Format support: Does it accept your actual PDFs, images, and notes?",
          "Source grounding: Can it answer from your uploaded materials rather than guessing?",
          "Retention mechanics: Does it offer quizzes and spaced repetition instead of just summaries?",
          "Transparent free tier: Can you try core workflows without a credit card?",
        ],
      },
      {
        id: "responsible-use",
        heading: "Tips for Using Free AI Tools Effectively",
        paragraphs: [
          "Always verify technical claims against your primary textbook or syllabus, write initial thoughts in your own words, and follow your institution's academic integrity guidelines.",
        ],
      },
    ],
    faqs: [
      {
        q: "Can I use StudeQ completely free?",
        a: "Yes. StudeQ's Free Starter plan includes 5 quizzes per month, basic flashcard decks, structured notes, and starter AI tutor access with no credit card needed.",
      },
    ],
  },
];

export const BLOG_POSTS = ARTICLES.filter((a) => a.kind === "blog");

export const ARTICLE_BY_BLOG_SLUG = Object.fromEntries(
  BLOG_POSTS.map((post) => [post.slug, post])
);

export const PILLAR_BY_SLUG = Object.fromEntries(
  ARTICLES.filter((a) => a.kind === "pillar").map((p) => [p.slug, p])
);
