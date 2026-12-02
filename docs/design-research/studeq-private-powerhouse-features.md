# StudeQ Private Workspace — Full-Fledged Powerhouse Feature Specification

**Status:** Master Product & Architecture Specification (Non-MVP, Production Powerhouse)  
**Design Theme:** **Academic Violet Studio** (`#fbfaf6` warm paper canvas, `#ffffff` surfaces, `#efe9fd` lavender highlights, `#fff4cb` butter callouts, `#7c3aed` violet actions, `Besley` + `Inter` + `JetBrains Mono`)  
**Workspace Layout:** App-Native Workbench Architecture synthesized in [competitor-private-ui-patterns.md](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/competitor-private-ui-patterns.md)  
**Execution Order:**  
- **Phase 1:** Full Private Frontend UI/UX (Google Stitch Desktop + Mobile -> [client/src/](file:///Users/kanchannath/Coding/StudeQ-App/client/src))  
- **Phase 2:** Backend APIs, AI Pipelines, BullMQ Workers, Prisma/MongoDB Schemas & Live Sync ([server/](file:///Users/kanchannath/Coding/StudeQ-App/server))

---

## Executive Positioning: Why Non-MVP Powerhouse?

Most student tools force learners to juggle 4 separate apps: Notion/RemNote for notes, Anki for flashcards, ChatGPT/NotebookLM for PDF Q&A, and Google Calendar for exam planning. **StudeQ unifies the entire cognitive loop** inside one structured, distraction-free studio:

`Multi-Modal Ingestion -> Structured Notes & Mind Maps -> Source-Cited RAG Tutor -> Adaptive Quizzes & FSRS Flashcards -> AI Exam Planner & Live Study Rooms`

StudeQ already bundles key backend foundations in [server/package.json](file:///Users/kanchannath/Coding/StudeQ-App/server/package.json) (`pdfjs-dist`, `tesseract.js`, `@pinecone-database/pinecone`, `@xenova/transformers`, `groq-sdk`, `openai`, `socket.io`, `bullmq`, `ics`, `razorpay`, `serpapi`, `xlsx`, PostgreSQL/Prisma + MongoDB/Mongoose + Redis), plus existing placeholders in [client/src/App.jsx](file:///Users/kanchannath/Coding/StudeQ-App/client/src/App.jsx) that we will elevate into complete powerhouse workflows.

---

## Pillar 1 — App Shell, Navigation, Courses & Command Center

### 1.1 Dual-Device App Shell (`AppShell`)
- **Desktop (`>= 1024px`):**
  - **Collapsible Left Sidebar (`240px` expanded / `68px` icon rail):**
    - Top: StudeQ `BrandLogo`, collapse toggle (`[`), primary `+ New Study Session` button (launches universal ingestion modal).
    - **Course / Subject Switcher:** Group Notes, Quizzes, Flashcard Decks, Notebooks, and Exams by Course (e.g., `BTECH · Linear Algebra`, `Organic Chemistry`).
    - **Core Modules:** `Dashboard`, `Notes`, `Quizzes`, `Flashcards` (with live **Due Counter Badge**), `RAG Notebook`, `Mind Maps & Audio`, `Study Rooms`.
    - **Planning:** `Timetable`, `Exam & Study Plan`, `Assignments & Tasks`.
    - **Bottom Sticky Stack:** Live **Plan Quota Meter Card** (`Quizzes used`, `Indexed PDFs`, `Tutor turns`, `Upgrade` button), Keyboard Shortcuts help (`?`), Settings & Account switcher.
  - **Top Utility Bar (`56px` sticky):** Dynamic breadcrumb (`Course / Note Title`), Global `⌘K` Command Search trigger, built-in **Pomodoro Focus Timer (`25m / 50m`)** pill, **Daily Streak** indicator, Notification bell, and Quick Profile menu.
- **Mobile (`< 1024px`):**
  - Clean `56px` mobile header (`Menu` drawer button left, active workspace label center, `+` capture FAB/button right).
  - **Sticky Bottom App Tab Bar (`60px`):** `Home`, `Notes`, `Quiz`, `Cards`, `RAG` (touch-first navigation tailored strictly for logged-in study mode).
- **Focus / Zen Shell Mode:** Auto-hides sidebar and clutter during active Exam Simulation, Flashcard Review, or Split-Screen Notebook Studio.

### 1.2 Global Command Palette & Unified Search (`⌘K` / `/search`)
- Fuzzy search across **all** user artifacts in one modal or dedicated `/search` view: Notes, Highlighted Excerpts, Flashcard fronts/backs, Past Quizzes, RAG PDF chunks, Assignments, and Timetable blocks.
- Direct quick commands inside `⌘K`: `Create Quiz from PDF`, `Jump to Due Flashcards`, `Start 25m Focus Timer`, `Switch Course`, `Toggle Reading Mode`.

---

## Pillar 2 — Multi-Modal Content Ingestion & Batch Synthesis Engine

Unified **"Add Source"** pipeline accessible from Dashboard Omnibox, `+ New Session` CTA, or any Course folder:

| Input Format | Processing Engine | Extracted Study Outputs |
|---|---|---|
| **PDFs & Lecture Slides** (`PDF`, `PPTX`, `DOCX`) | `pdfjs-dist` page-aware parser + hierarchical chunker | Page-anchored RAG vectors, structured Notes, Quizzes, Flashcards, Syllabus dates |
| **Handwritten Notes & Whiteboard Photos** (`JPG`, `PNG`, `WEBP`) | `tesseract.js` + Vision LLM math/diagram extraction | Cleaned Markdown + KaTeX equations, Concept Cards, Image Occlusion candidates |
| **YouTube Video & Playlist Links** | Transcript + chapter extractor | Timestamp-linked Notes (`[12:34]`), Summary, Flashcards, RAG Q&A with seek links |
| **Live Lecture / Voice Recorder & Audio Upload** | In-browser `MediaRecorder` + Whisper/Groq speech-to-text | Live scrolling transcript, speaker timestamps, post-lecture summary & quiz |
| **Web Articles & Research Papers** (`URL` / `arXiv`) | Clean readability extractor | Annotated Web Reading Note, Auto-citations, Concept Mind Map |
| **Raw Text / Syllabus / CSV & Anki `.apkg`** | Structured parser + `xlsx` | Notes, Decks, Exam Deadline Calendar events |

- **One-Click "Bundle Study Set":** Combine multiple PDFs + 1 YouTube lecture + raw slides into a single **Course Unit**, run async synthesis via **BullMQ + Socket.IO** progress telemetry, and auto-generate Notes + Deck + Quiz + Vector Index simultaneously.

---

## Pillar 3 — Source-Cited RAG Notebook & Split-Screen Studio (`/notebook/:id`, `/pdf-summary`)

- **55 / 45 Split-Screen Workspace** *(Mobile: segmented toggle `Source | Notes | AI Tutor`)*:
  - **Left Pane (Multi-Tab Source & Artifact Viewer):**
    - `Original Source`: Built-in PDF page renderer with text selection, color highlights, and programmatic jump-to-page, OR synced Video/Transcript view with clickable timestamps.
    - `Structured Notes`: Instant synthesized study guide tied to that source.
    - `Mind Map`: Interactive concept diagram (see Pillar 4).
    - `Audio Overview`: Generated podcast player (see Pillar 7).
  - **Right Pane (Resizable Cited AI Tutor Panel):**
    - Vector-grounded Q&A scoped strictly to selected document(s) or whole Course namespace (`Pinecone` per-user + per-course namespace isolation).
    - **Clickable Inline Citations (`[PDF p.14 · §2]`):** Clicking a citation scrolls and highlights the exact matching chunk inside the Left Pane.
    - **Cross-Document Synthesis:** Compare multiple uploaded PDFs simultaneously (`Compare Ch. 3 vs Ch. 7` badge showing sources used).
    - **3 Tutor Reasoning Modes:**
      1. **Strict Grounded Q&A** (quotes sources; explicitly states *"Not found in uploaded sources"* rather than guessing).
      2. **Socratic Guided Mode** (asks diagnostic hints step-by-step instead of spoiling answers).
      3. **Deep Intuitive Mode** (step-by-step derivations + KaTeX equations + real-world analogies).
    - Highlight any sentence in the PDF -> floating mini toolbar: **`Explain Selection` | `Turn into Flashcard` | `Quiz Me on This`**.

---

## Pillar 4 — AI Smart Notes, Interactive Mind Maps & Rich Knowledge Editor (`/notes/*`, `/image-analyzer`)

### 4.1 4 Academic Note Formats + `"Turn Into"` Menu
Every ingested source or blank note supports instant structural conversion:
1. **Hierarchical Academic Outline** (H2/H3 tree, key definitions, KaTeX `$...$` formulas, callout blocks).
2. **Cornell Notes View** (left **Cue / Exam Question Column**, right **Detailed Notes**, bottom **Synthesis Summary**).
3. **Feynman Simplification Sheet** (Plain-English intuition, subtle edge cases, self-test prompts).
4. **1-Page Exam Cheat Sheet** (ultra-dense grid of equations, theorems, mnemonics, and comparisons for print/PDF).
- **`Turn Into` Top Bar Dropdown:** Convert any Note into a Practice Quiz, FSRS Flashcard Deck, Interactive Mind Map, or 2-Host Audio Recap with 1 click.

### 4.2 Rich Block Editor & AI Slash Commands
- Clean editorial writing canvas (`/` command menu: `/summarize`, `/explain-latex`, `/create-table`, `/generate-questions`, `/make-flashcards`, `/insert-callout`).
- Rich formatting toolbar (`Font/Heading`, `B / I / U / Highlight`, `KaTeX Math`, `Code Block`, `Checklists`, `Lists`, `Print / PDF Export`, `Markdown Export`).
- OCR Photo-to-Notes studio (`/image-analyzer`): Upload photographed notebook pages or chalkboard diagrams -> side-by-side original photo comparison + editable extracted Markdown/LaTeX.

### 4.3 Interactive Concept Mind Maps
- Auto-generated interactive hierarchical tree/graph mapping main topics -> sub-concepts -> formulas/definitions.
- Features: click node to zoom/expand/edit, hover for definition tooltip, color-code mastered vs weak nodes (linked to Quiz performance!), and export as SVG/PNG.

---

## Pillar 5 — Next-Gen Flashcards: FSRS + SM-2 Engine (`/flashcards/*`)

### 5.1 Dual Spaced Repetition Scheduler
- **FSRS (Free Spaced Repetition Scheduler)** memory-curve model alongside classic **SM-2**, configurable per deck with Target Retention slider (`85% – 95%`, default `90%`).
- Cross-course **Daily Due Queue (`/flashcards`)**: Shows all cards due today across courses, upcoming workload forecast bar chart (`Today`, `+1d`, `+3d`, `+7d`), and estimated daily review minutes.

### 5.2 4 High-Retention Card Formats
1. **Standard Front / Back** (supports Markdown, KaTeX math, code syntax highlighting, images).
2. **Cloze Deletion** (interactive `{{c1::answer}}` fill-in reveal inside sentences/formulas).
3. **Image Occlusion Studio** (draw hide/reveal boxes over anatomy charts, circuit diagrams, or maps — industry gold standard for STEM & Medical students).
4. **Typed / Written Recall Mode** (type exact terms or formulas, showing inline character-level diff).

### 5.3 Ecosystem & Power Features
- **Full Anki `.apkg` & `.csv` Import/Export:** Bring existing decks into StudeQ seamlessly or export AI-generated decks to Anki anytime.
- **Exam Cram / Filtered Study Session:** Temporarily drill `"Only Hard/Missed Cards"` or `"Cards Tagged Unit 3"` without corrupting FSRS long-term intervals.
- Keyboard-first flip UX (`Space` = reveal, `1` Again, `2` Hard, `3` Good, `4` Easy, `Z` undo rating, `A` TTS read aloud).

---

## Pillar 6 — Adaptive Practice Quiz & Exam Simulator (`/quiz/*`)

### 6.1 Multi-Source Quiz Configurator (`/quiz/create`, `/quiz/upload`, `/quiz/text`)
- Split 2-column builder: Left source picker (PDF upload, Course Note, Paste text, Weak-Spot auto-target, or Topic prompt); Right sticky configurator (`Question Count 5–50`, `Difficulty: Recall / Applied / Exam-Hard`, `Formats Mix`, `Mode: Tutor vs Timed Exam`).

### 6.2 6 Question Formats
1. Multiple-Choice Single Answer (with shuffled distractors)
2. Multi-Select Checkboxes ("Select all that apply")
3. True / False with correction prompt
4. Fill-in-the-Blank
5. Open Short-Answer (AI semantic rubric grading `0–100%` + missing-point feedback)
6. Multi-Part Clinical / Engineering / Case-Study Vignettes

### 6.3 Practice vs Exam Modes & Weak-Spot Loop
- **Practice Tutor Mode:** Instant check + **per-option distractor analysis** (explaining why right option works AND why each wrong option is a common trap) + `"Ask Tutor Follow-Up"` button directly inside the question card.
- **Timed Exam Simulation (`/quiz/take/:id`):** Countdown clock, Flag-for-Review grid palette (`#fff4cb` flagged, `#7c3aed` answered), no hints until submit.
- **Diagnostic Results Dashboard (`/quiz/results/:id` & `/quiz/history`):** Score curve over time, accuracy broken down by Concept Tag, and one-click **"Generate Remediation Flashcards from Missed Items"**.

---

## Pillar 7 — AI Audio Overviews ("Podcast Study Studio")

- Convert any long PDF, Note set, or Course folder into a downloadable **3–12 minute conversational 2-Host Audio Overview** (`Study Recap` / `Exam Debate` / `Quick 3-Min Commute Brief`).
- **Interactive Player Chrome:** Scrubbable waveform, synchronized scrolling transcript, `0.75x – 2.0x` playback speed, chapter jump markers, and **"Ask a Question Now"** pause button allowing the student to clarify an audio point mid-episode.

---

## Pillar 8 — Unified Academic Planner: Timetable, Syllabus-to-Calendar, Exams & Assignments (`/time-table`, `/scheduler/*`, `/event-scheduling/*`)

- **Syllabus PDF Auto-Import:** Drop any semester syllabus -> AI extracts course lecture times, midterm/final dates, and assignment deadlines into the Calendar for one-click approval.
- **AI Exam Prep Plan Generator (`/scheduler/generate-plan`):** Pick Course + Exam Date + daily study budget (e.g., `45 mins/day`) -> AI generates day-by-day study blocks (`Read Ch. 4 Notes`, `Review 25 FSRS Cards`, `Take Timed Quiz #2`) automatically mapped onto open slots in your Timetable.
- **Interactive Calendar (`/time-table`):** `Day | Week | Month | Agenda` views, color-coded by Course, recurring class blocks, `.ics` calendar export (`ics` package already in `server/`), and daily Focus Checklist.
- **Assignment, Exam & Project Trackers (`/event-scheduling/assignments`, `exams`, `projects`):** Urgency badges (`Due in 3 days`), priority tags, linked study materials (`Open Quiz / Notes for this Exam`), and built-in **Pomodoro Session Logger** tying completed blocks directly to User XP & Streak.

---

## Pillar 9 — Real-Time Collaborative Study Rooms & Sharing (`/study-room/*`)

Powered by `Socket.IO` + `StudyRoom` / `chatRoom.model.js`:
- **Live Shared Study Rooms:** Invite classmates via link into synchronized rooms with:
  - Synchronized Group **Pomodoro Timer** (`Focus 25m / Break 5m`) + Live Presence avatars.
  - Real-Time **Room Chat** supporting embedded `@Note`, `@Quiz`, and `@Deck` previews + shared AI Tutor queries.
  - **Live Quiz Challenge Mode:** Launch a shared StudeQ Quiz as a live synchronized multiplayer race with instant per-question leaderboard!
- **Read-Only Public Share Links:** Generate clean `/share/:token` links allowing peers to view a Note, Flashcard Deck, or Practice Quiz and clone it into their own StudeQ account (`sharedFeature.model.js`).

---

## Pillar 10 — Readiness Telemetry, Analytics & Research Toolkit

### 10.1 Exam Readiness & Habit Analytics
- **Per-Course Readiness Score (`0–100%`):** Weighted score combining Quiz accuracy trend, FSRS mastered-card stability %, and material completion %.
- **365-Day Study Activity Heatmap** + Daily Streak + Weekly Study Hours chart + Total XP progression (`User.totalXp`, `User.streak` already in Prisma!).
- **Weakest Topics Radar / Matrix:** Automatically ranks subtopics by lowest quiz score & highest card lapse count (`"Again"` rate).

### 10.2 Verified Academic Citation & Literature Finder
- Powered by `serpapi` alongside RAG: Verify claims in study guides or find peer-reviewed Google Scholar / arXiv / PubMed papers relevant to uploaded notes, with one-click **APA / MLA / Chicago / IEEE / BibTeX** citation copy.

---

## Pillar 11 — Onboarding, Theme Preferences, Billing & Account Management

- **45-Second Guided Onboarding (`/onboarding`):** Pick Academic Stream (`Engineering/CS`, `Medical/Pre-Med`, `Law`, `Business`, `High School / Exams`), choose Study Preferences (daily card goal, Pomodoro duration), optionally upload first PDF or start with a sample Course Pack.
- **Workspace Reading Modes:** Default to our **Academic Violet Studio Light Canvas** (`#fbfaf6`), with optional late-night private studio theme toggles (`Warm Sepia` and `Slate Night Studio`) selectable inside the profile menu (never altering the Light-first public marketing site).
- **Transparent Tier & Quota Center (`/upgrade` & `/profile`):**
  - Exact continuity with Public `/pricing/`: **Free ($0)**, **Pro ($9/mo | $86/yr)**, **Premium ($19/mo | $182/yr)** with USD/INR toggle & Razorpay checkout, live usage progress bars, downloadable receipts, **Full Data Export (`.json` / `.md` / `.apkg`)**, and self-serve account deletion.

---

## Pillar 12 — Two-Phase Implementation Roadmap

### Phase 1 — Private Frontend Rebuild (`client/` + Stitch)
1. **Google Stitch Private Screen Suite:** Generate synchronized Desktop (`1440px`) + Mobile (`390px`) wireframes/screens inside a Stitch Private App project reusing `Academic Violet Studio` tokens across every view above.
2. **Modular React UI Rebuild ([client/src/](file:///Users/kanchannath/Coding/StudeQ-App/client/src)):**
   - Unified `AppShell` (`SidebarRail`, `MobileBottomTabs`, `TopUtilityBar`, `CommandPalette ⌘K`, `FocusTimerWidget`, `UniversalIngestModal`).
   - Full UI views for Dashboard, Split Notebook RAG Studio, Rich Notes & Mind Map Viewer, FSRS Flashcards + Image Occlusion + Anki `.apkg` Manager, Adaptive Quiz Configurator/Runner/Diagnostics, Audio Overview Player, Syllabus-to-Calendar Timetable + Exam Planner, Live Study Room + Quiz Battle, Analytics/Research, Settings & Razorpay Upgrade Center.
   - Keyboard shortcuts, ARIA accessibility, zero `ComingSoon` dead placeholders, clean `data-testid` attributes for automated Vitest + E2E testing.

### Phase 2 — Backend Powerhouse Upgrades (`server/`)
*(Executed strictly after Frontend Private UI is approved)*
1. **Schemas (`Prisma` + `MongoDB`):** Add `Course`, `FSRSState` fields on Flashcards, `PodcastAudio` jobs, `MindMap` trees, `QuizAttemptAnalytics` weak-concept tags, `SyllabusParse`, `SharedLink`, `PomodoroLog`.
2. **Multi-Modal Pipelines & BullMQ Workers:** Expand PDF/OCR (`pdfjs-dist`, `tesseract.js`), YouTube transcript ingestion, Whisper/Groq audio transcription + TTS two-host podcast generation, `.apkg` Anki zip/SQLite parser & exporter, AI Syllabus date extractor, and Pinecone multi-doc citation offsets.
3. **Adaptive Engines & Realtime:** True FSRS v5 interval scheduler, semantic short-answer quiz grader, AI study-plan slot allocator, `Socket.IO` study-room timer & multiplayer quiz state sync, `serpapi` academic citation endpoints, and complete Jest + Supertest integration test coverage.
