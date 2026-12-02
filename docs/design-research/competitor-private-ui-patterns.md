# Competitor Private UI Layout & Architecture Research

**Scope:** Authenticated (post-login) web application workspaces across all 7 AI study competitors, inspected live via Chrome DevTools MCP (`list_pages`, `take_snapshot`, `take_screenshot`).
**Goal:** Reverse-engineer **navigation shells, pane geometry, split-screen ergonomics, creation workflows, and mobile app structure** while **excluding** competitor color palettes and typography. All private StudeQ screens will use a dedicated **app workspace layout** (different from StudeQ's public marketing layout) while preserving our **Academic Violet Studio** design tokens (`#fbfaf6` warm paper canvas, `#ffffff` elevated cards, `#e9e4d9` borders, `#7c3aed` brand violet + `#5b21b6` tactile edge, `Besley` + `Inter` + `JetBrains Mono`).

---

## 1. Per-Competitor Private Layout Breakdown

### 1.1 StudyFetch (`studyfetch.com/platform`, `/note`, `/flashcards`, `/calendar`)
- **Primary Screenshots:** [private-studyfetch-platform.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-studyfetch-platform.png), [private-studyfetch-note-split.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-studyfetch-note-split.png), [private-studyfetch-flashcards.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-studyfetch-flashcards.png), [private-studyfetch-calendar.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-studyfetch-calendar.png)
- **App Shell Geometry:** Dual left sidebar + compact top utility strip:
  1. **Far-Left Icon Rail (`~52px`):** Home logo, Global Search, My Sets, Calendar, Question Banks; bottom Help (`?`) + Profile menu (Settings, Subscription, Dark/Light/System theme radio).
  2. **Collapsible & Resizable Context Sidebar (`224px` default, `0–360px` drag separator):** Study Set switcher dropdown (`Switch Study Set`), core links (`Dashboard`, `Study Plan`, `Chat`, `Tutor Me`, `Record Lecture`, `Practice & Activities`), `+ Upload` button, and draggable `Materials` list.
  3. **Top Workspace Utility Bar (`~48px`):** Sidebar toggle + Breadcrumb (`Set > Material`) left; Date/Exam status, Next topic pill, Streak counter, `Upgrade` pill, Creation Progress, Share, and `25m` Pomodoro timer pill right.
- **Key Workspace Patterns:**
  - **Note Studio Split View:** Left rich-text + KaTeX editor with compact floating formatting bar + `Turn Into` format converter dropdown (`Flashcards`, `Quiz`, `Audio`), paired with a resizable (`400px`) right-hand **AI Tutor Chat Drawer** with guided prompts (`Explain the difficult parts`, `Generate flashcards from this`).
  - **Flashcards Hub:** Top summary cards (`Spaced Learning Hub` due counts `In 1 day / 3 days / 7 days`, `Import Anki .apkg` card) above filter/search/grid-vs-list controls and due-set list.
  - **Calendar:** Left utility column (Mini month grid, external calendar sync, `Upload Syllabus` trigger) beside a `Day | Week | Month` schedule grid and collapsible right AI Tutor panel.

### 1.2 Penseum (`app.penseum.com/`, `/new-course`, `/focus`, `/study-library`)
- **Primary Screenshots:** [private-penseum-dashboard.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-penseum-dashboard.png), [private-penseum-newcourse.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-penseum-newcourse.png), [private-penseum-focus.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-penseum-focus.png)
- **App Shell Geometry:** Single collapsible left sidebar (`~240px`):
  - Prominent primary CTA at top (`+ New Course` split button), primary links (`Dashboard`, `Focus`, `Study Library`), support stack (`Notifications`, `Feedback & Support`, `Quick Guide`), embedded **Free Usage Quota Card** (`AI Tutor: 1 session left`, `Exams: 1 of 1`, `Podcasts: 1 of 1` + `Upgrade Pro`), and bottom user profile row with tier pill (`FREE`).
- **Key Workspace Patterns:**
  - **2-Column Asymmetric Dashboard:** Left (`~68%`): Personal greeting -> **4 Quick-Source Cards** (`Upload File/Audio/Video`, `Link YouTube/Website`, `Paste Text`, `Record Lecture`) -> `Recents` course list; Right (`~32%`): `1-day streak` 7-day circle strip + `Community Trending` feed.
  - **Distraction-Free Modal/Focus Canvas (`/new-course`, `/focus`):** Hides the entire sidebar (`Exit focus` top-right link) to center either source ingestion (4 format tabs + oversized drag dropzone + added sources list + primary CTA) or exam scheduling (`Select course` + `Exam date` -> `Build my plan` + bottom AI input bar).

### 1.3 RemNote (`remnote.com/w/...`, `/flashcards_home`)
- **Primary Screenshots:** [private-remnote-workspace.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-remnote-workspace.png), [private-remnote-flashcards.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-remnote-flashcards.png)
- **App Shell Geometry:** Dense collapsible left knowledge tree (`~220px`):
  - Workspace switcher -> Global views (`Documents & Folders`, `Today's Note`, `Flashcards` with numerical **due badge `[10]`**, `+ Create`) -> Nested collapsible Folder/PDF hierarchy -> Bottom utility stack (`Tutorials`, `Settings`, `Invite Friends`, `Upgrade To Pro`).
- **Key Workspace Patterns:**
  - **Course / Document Canvas:** Compact top actions (`Share`, `Favorite`, `...`), folder heading + quick action pills (`Create Notes`, `Upload PDF`, `+`), urgent **Exam Countdown Alert Banner** (`Exam in 14 days >`), and `Content | Exams` sub-tabs above a distraction-free outline editor.
  - **Flashcards Queue Hub:** Top horizontal tab strip (`Home | Cards | Stats | Exams`), centered Hero Practice Queue card (`24 cards to learn -> Start first practice`), and per-course `Exams` readiness progress bars below.

### 1.4 Mindgrasp (`mindgrasp.ai/demo`, `app.mindgrasp.ai/login`)
- **Primary Screenshot:** [private-mindgrasp-workspace.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-mindgrasp-workspace.png) *(analyzed from Mindgrasp's live embedded post-login interactive session workspace)*
- **App Shell Geometry:** Session-focused **zero-sidebar top bar** (`56px`): Logo left + inline editable Breadcrumb (`Home > Session Name` with rename icon) + primary `+ New Session` button right.
- **Key Workspace Patterns:**
  - **2-Pane Equal Workspace Split:**
    - **Left (`~50%–55%`):** 5 horizontal artifact tabs directly attached to the source viewer (`Original Content | AI Notes | AI Summary | AI Flashcards | AI Quizzes`) plus quick Audio / Share action buttons.
    - **Right (`~45%–50%`):** Sticky **AI Tutor RAG Pane** with formatted Markdown responses, clickable `"References from original content (N)"` citation drawers, diagram/mindmap rendering, and bottom sticky composer (`Ask AI assistant...`).

### 1.5 Scholarly (`scholarly.so/home`, `/content/all`, `/tasks`)
- **Primary Screenshots:** [private-scholarly-home.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-scholarly-home.png), [private-scholarly-library.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-scholarly-library.png)
- **App Shell Geometry:** Slim default **collapsed icon rail (`~56px`)** with top expand button (`+ Create`, `Search`, `Home`, `Chat`, `Research`, `Image Studio`, `Library`, `Tasks`, `Connections`, bottom avatar) + ultra-clean minimal top breadcrumb bar (`Logo / Page Title` left, quick `Search` hotkey + `Free quota left · Upgrade` pill right).
- **Key Workspace Patterns:**
  - **Command-First Home:** Centered greeting (`Good evening, [Name]`) -> 4 Quick-Start Feature Cards in a row -> Centered ChatGPT/Perplexity-style omnibox (`Ask anything or attach a file...`, `Link`, `Talk`, Model selector `Auto`, `Dictate`, Submit) -> Secondary tool chips (`Page`, `Record`, `Slides`, `More tools`).
  - **Library View (`/content/all`):** Search bar + `AI Organizer` + `Filter` controls -> Horizontal `Projects` cards row -> `Folders` list + `+ New folder` -> empty/grid content shelf.

### 1.6 TurboAI / Turbolearn (`turbo.ai/dashboard`)
- **Primary Screenshot:** [private-turbo-dashboard.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-turbo-dashboard.png)
- **App Shell Geometry:** Minimal **no-sidebar top header** on dashboard (`Logo` left, `Feedback`, `Upgrade`, avatar badge right).
- **Key Workspace Patterns:**
  - **Immediate Prompt + Capture Dashboard:** Centered H1 (`What do you want to learn?`) + single wide prompt composer containing 4 quick-source pills (`Record`, `Upload`, `YouTube`, `Blank note`) and circular Submit -> directly above `"Lessons"` folder strip (`+ New folder`) and lesson grid. Zero multi-level menu friction.

### 1.7 QuizCat (`quizcat.ai/dashboard`, `/quiz/new`, `/flashcard`)
- **Primary Screenshots:** [private-quizcat-dashboard.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-quizcat-dashboard.png), [private-quizcat-quiznew.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/screenshots/private-quizcat-quiznew.png)
- **App Shell Geometry:** Top header bar (`Logo` left, circular Profile icon right) + Collapsible left sidebar (`~220px`: `Home`, `Notes`, `Learn`, `Quizzes`, `Flashcards`, `Podcasts`, `Chat`, bottom-highlighted `Upgrade` pill).
- **Key Workspace Patterns:**
  - **Dashboard Hierarchy:** Top row combines a 7-day Calendar Streak card + `"Start Your Journey -> Upload Your Notes"` card -> 2 featured launcher cards below (`Quiz Generator` + `Podcast Studio`) -> Bottom `Recents` grouped by tool (`Notes`, `Quizzes`, `Flashcards`, `Podcasts`) with direct `+ Create New` inline links.
  - **2-Column Builder Form (`/quiz/new`):** Left (`~65%`): `File | Text` segmented toggle + dashed dropzone (`PDF, PPTX, DOCX, TXT`); Right (`~35%`): sticky card holding configuration dropdowns (`Question Type`, `Number of Questions`) and primary `Generate Quiz!` CTA.

---

## 2. Structural Comparison Matrix

| Competitor | Nav Shell Pattern | Active Study Workspace Layout | Signature Conversion / Utility Widget | Mobile Adaptation Pattern |
|---|---|---|---|---|
| **StudyFetch** | Dual Left Rail (`52px` icons + `224px` collapsible set tree) | 2-pane split: Editor/Content + `400px` Resizable AI Tutor | Built-in `25m` Pomodoro timer + `Turn Into` dropdown | Drawer sidebar + bottom chat toggle |
| **Penseum** | Single `240px` Sidebar (`+ New Course` hero CTA) | Sidebar hides in `/new-course` & `/focus` workflows | Sidebar **Free Quota Meter** card + 7-day Streak widget | Collapsible menu + single-column cards |
| **RemNote** | `220px` Knowledge Tree Sidebar (due badge `[N]`) | Document outliner with `Exam Countdown` + `Content\|Exams` | Flashcard queue due counter + exam readiness bars | Slide-out tree drawer + centered review card |
| **Mindgrasp** | Minimal Top Header (`Home > Session` breadcrumb) | 50/50 split: 5 artifact tabs left + Sticky Cited RAG Tutor right | Expandable `"References from original content (N)"` | Top scrollable artifact tabs + Tutor drawer |
| **Scholarly** | `56px` Collapsed Icon Rail + Minimal Breadcrumb Header | Centered omnibox hero + `Projects / Folders` grid | Top `Search /` hotkey pill + `Free left · Upgrade` | Hamburger / compact rail + stacked cards |
| **TurboAI** | No Left Sidebar (Top Logo + Upgrade + Profile) | Prompt composer + 4 source pills above Lessons grid | 1-box multi-source ingestion (`Record/Upload/YouTube/Note`) | Single-column centered prompt + list |
| **QuizCat** | Top Bar + Classic `220px` Tool Sidebar | Dashboard streak/launchers + 2-col `65/35` Quiz Builder | Right-hand sticky quiz config panel next to dropzone | Drawer nav + stacked config below dropzone |

---

## 3. Recommended Private Architecture for StudeQ (Same Theme, App-Native Layout)

**Core Design Mandate:** Retain `Academic Violet Studio` colors (`#fbfaf6` warm paper canvas, `#ffffff` cards, `#efe9fd` active nav/pills, `#fff4cb` subtle callouts/exam urgency, `#7c3aed` violet actions, `Besley` page titles, `Inter` UI copy, `JetBrains Mono` badges/citations) while adopting an **App Workspace Shell** completely distinct from StudeQ's floating-pill marketing layout.

### A. Unified Authenticated App Shell (`AppShell`)
- **Desktop (`>= 1024px`):**
  - **Collapsible Left Sidebar (`240px` expanded / `68px` icon-rail collapsed):**
    - Top: `BrandLogo` + Collapse Rail button (`PanelLeftClose`), primary tactile button `+ New Study Session` (`#7c3aed`, triggers quick upload/create modal).
    - **Core Tools:** `Dashboard` (`/dashboard`), `Notes` (`/notes`), `Quizzes` (`/quiz`), `Flashcards` (`/flashcards`, with **SM-2 Due Badge** e.g. `12 due`), `RAG Notebook` (`/notebook`).
    - **Plan & Schedule:** `Timetable` (`/time-table`), `Assignments` (`/event-scheduling/assignments`).
    - **Bottom Sticky Stack:** **Free Quota Meter Card** (`5 AI Quizzes / mo` meter -> `Upgrade to Pro` link `/upgrade`), Profile / Settings trigger.
  - **Compact Sticky Workspace Top Bar (`56px`, full width to right of sidebar):**
    - Left: Breadcrumb (`StudeQ / Dashboard` or `Notebook / Organic_Chem_Ch7.pdf`) + Mobile Sidebar Drawer button (`< 1024px`).
    - Right: Quick Search bar (`/search`, `⌘K` hint), `Streak / Study Timer` pill (`25m` focus timer inspired by StudyFetch), and User Avatar badge.
- **Mobile (`< 1024px`):**
  - Clean `56px` top app header (`Menu` drawer trigger left, current workspace title center, compact `+` quick create button right).
  - **Sticky Bottom App Tab Bar (`60px`):** `Home`, `Notes`, `Quiz`, `Cards`, `RAG` (proven mobile app ergonomics — ONLY on authenticated app routes, kept off public SEO marketing pages!).

### B. Route-by-Route Layout Mapping (`client/src/App.jsx`)
1. **Dashboard (`/dashboard`)** *(Penseum + TurboAI + QuizCat synthesis)*
   - **Layout:** Asymmetric `68% / 32%` 2-column grid on desktop (single column on mobile).
   - **Left Column:** Greeting + Command Capture Box (`What are we studying today?` with 4 format pills: `PDF Document`, `Note Photo / OCR`, `Paste Notes`, `Topic Prompt` -> launches Quiz/Notes/Flashcards immediately) -> `Recent Activity` filterable tabs (`All`, `Notes`, `Quizzes`, `Flashcards`, `Notebooks`).
   - **Right Rail:** **Today's SM-2 Due Card Queue** (RemNote-style `"Start Review ->"` CTA) -> **Upcoming Assignments / Exams Countdown** -> **Weekly Study Streak & Plan Usage** card.
2. **Split-Pane Workspace (`/notebook/:id` & `/notes/:id`)** *(Mindgrasp + StudyFetch synthesis)*
   - **Auto-collapse left sidebar to `68px` icon rail** on desktop so maximum width goes to active reading & Q&A.
   - **Desktop `55% / 45%` Split View (Mobile: top segmented switcher `Source / Notes | AI Tutor`):**
     - **Left/Center Pane:** Artifact switcher or document viewer / structured Markdown+KaTeX editor (`Convert to -> Quiz / Flashcards` header button + copy/export toolbar).
     - **Right Pane:** Sticky `Source-Cited AI Tutor` chat with retrieved page/chunk badges (`Source: Chunk p. 14`), suggested study prompts, and pinned bottom input box.
3. **2-Column Asset Builders (`/quiz/create`, `/flashcards/create`, `/notes/new`)** *(QuizCat + Penseum synthesis)*
   - **Left (`64%`):** Source method tabs (`PDF / File`, `Paste Text`, `Topic`, `From Scratch`) + large drag-and-drop card + file preview badge.
   - **Right (`36%` sticky settings panel):** Tool options (`Question Count`, `Types: MCQ / True-False / Short Answer`, `Difficulty`, `Deck Assignment`) + primary tactile `"Generate ->"` CTA + remaining monthly quota note.
4. **Distraction-Free Focus Runners (`/quiz/take/:id`, `/quiz/results/:id`, `/flashcards/viewer/:id`)** *(RemNote + Penseum `/focus` synthesis)*
   - **Focus Mode Shell (Sidebar Hidden):** Thin top bar (`Exit Session` left, question/card progress `4 / 12` center, `Timer` right).
   - **Centered Single Card (`max-width: 720px`):**
     - *Flashcards Viewer:* Flip card (`Space` shortcut) -> 4-button **SM-2 Recall Rating Dock** pinned cleanly below (`Again 1m`, `Hard 10m`, `Good 1d`, `Easy 4d`).
     - *Quiz Runner & Results:* Clear option cards (`1–4` keys), instant answer rationale callout (`#ecfdf5` / `#fff4cb`), and diagnostic score breakdown with `"Create Weak-Spot Flashcards"` CTA on completion.
5. **Library / Organize Pages (`/notes`, `/quiz`, `/flashcards`, `/notebook`, `/search`)** *(Scholarly + QuizCat synthesis)*
   - Top search input + Filter pills + Grid/List view toggle + Primary `+ Create New` button -> Clean multi-column card grid (with due counts, date, source badge, and quick `Study / Quiz / Delete` menu).
6. **Timetable & Assignments (`/time-table`, `/event-scheduling/assignments`)** *(StudyFetch Calendar + RemNote Exams synthesis)*
   - Header controls (`Today`, `< >` range nav, `Day | Week | List` segmented switcher, `+ Add Event / Assignment`).
   - Left (`~280px` desktop rail): Compact monthly calendar picker + Urgent Deadlines list (overdue/upcoming badges). Main area: Time-block schedule grid or clean sortable assignment table/cards.
7. **Upgrade & Account Billing (`/upgrade`)** *(Exact continuity with Public `/pricing/`)**
   - Clean 3-column plan comparison (`Free $0`, `Pro $9/mo`, `Premium $19/mo`) with `Monthly / Yearly (Save 20%)` + `USD / INR` (Razorpay checkout trigger) + current usage quota summary card.
