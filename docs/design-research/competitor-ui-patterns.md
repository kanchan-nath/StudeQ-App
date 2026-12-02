# StudeQ Competitor Public UI & UX Reverse-Engineering Matrix

**Captured:** 2026-12-02 via live browser inspection across all 7 competitors (popups/cookie modals dismissed, DOM/CSS tokens & screenshots verified).
**Screenshots:** Saved in `docs/design-research/screenshots/`.

---

## 1. Executive Summary Across All 7 Competitors

| Competitor | Theme & Canvas | Primary Brand / CTA | Display Font -> Body Font | Hero Interactive Pattern | Public `/pricing`? | JSON-LD Blocks (`/`) |
|---|---|---|---|---|---|---|
| **Mindgrasp** (`mindgrasp.ai`) | Light (`#f8f8f8` + lavender wash) | `#9718fb` Violet (`rounded-md`) | `Besley` (600, italic accent) -> `Inter` | Embedded live app `<iframe>` (Tabs: Original / Notes / Summary / Flashcards / Quizzes + AI Tutor) | No (404) | `@graph` (5 nodes: `WebSite`, `Organization`, `SoftwareApplication`, `SiteNavigationElement`, `FAQPage`) |
| **StudyFetch** (`studyfetch.com`) | Light Warm Cream (`#f7f6ef`) | `#191919` Off-Black pill (`rounded-full`) + pastel accents | `Bitter` (400, italic accent) -> `Inter` | Minimalist B&W editorial line-art + `"Verified Question Banks"` yellow badge + `Watch 4:03` video | No (404) | 4 blocks (`Organization`, `WebSite`, `FAQPage` 15 Qs, `SoftwareApplication`) |
| **Penseum** (`penseum.com`) | Light Pure White (`#ffffff`) | `#1c1c1c` Charcoal pill + `#6e48e6` Purple accents | `Instrument Serif` (400) -> `Inter Display` | Video demo + interactive physics whiteboard lesson plan mockup | No (404) | 4 blocks (`Organization`, `WebSite`, `SoftwareApplication`, `FAQPage` 8 Qs) |
| **RemNote** (`remnote.com`) | Light (`#ffffff` + soft blue wash) | `#4b69ff` Royal Blue (`rounded-md`) | `Inter Display` (700) -> `Inter` | **6-Tab Interactive Workbench** (`Study Set`, `Flashcard Maker`, `Quiz Maker`, `Exam Prep`, `AI Tutor`, `Lecture Notes`) + dropzone/textarea | **Yes** (`/pricing`, Monthly/Yearly/Lifetime + INR/USD + comparison matrix) | 5 blocks (`Organization`, `WebSite`, `WebPage`, `SoftwareApplication` w/ Offers, `FAQPage`) |
| **QuizCat** (`quizcat.ai`) | Light (`#ffffff`) + Orange urgency bar | `#60a5fa` / `#5b6bff` Blue + `#f97316` Orange H1 | `Poppins` (700) -> `Poppins` | Split hero with macOS browser app screenshot + countdown banner | Homepage `#pricing` (`$0.99` trial, no free tier) | **None** (`0` schemas) |
| **Scholarly** (`scholarly.so`) | Light Cool Paper (`#fbfcfe`) | `#1a3fd0` Cobalt + `#0f1e58` Navy ink + `#fff4cb` Butter marker | `Inter` (600, `-0.034em`) -> `Inter` | **Embedded Creator Card** (`PDF` pill + prompt + 5 radio output modes + `Create` CTA) over halftone art | **Yes** (`/pricing`, Personal/Business + Yearly/Monthly + INR/USD + 18-row matrix) | 5 blocks (`Organization`, `WebSite`, `WebApplication` w/ Offers, `VideoObject`, `FAQPage`) |
| **Turbolearn** (`turbo.ai`) | Light Warm Paper (`#fbfaf6` + lavender wash) | `#7c4def` Purple w/ `0 3px 0 #6238c9` 3D edge | `Gabarito` (700) -> `Hanken Grotesk` | Purple mascot + tilted format chips (Word/PDF/YouTube/Mic) + dashed interactive dropzone | No (404) | 5 blocks (`WebSite`, `SoftwareApplication`, `WebPage`, `Corporation`, `FAQPage` 9 Qs) |

---

## 2. Winning UI Patterns to Adopt for StudeQ

1. **100% Light-First Editorial Canvas:**
   - Every single top competitor (`7/7`) uses a **light surface** (`#fbfaf6`, `#f7f6ef`, `#fbfcfe`, `#ffffff`) for public marketing & SEO pages. Dark landing pages hurt long-form blog/feature readability and feel less trustworthy to parents/institutions. *(Keep optional dark-mode toggle or reserve dark mode for the in-app workspace if desired.)*
2. **Hero Interactive Try-It Workbench (RemNote + Scholarly + Turbolearn + Mindgrasp):**
   - Static hero text + fake CSS cards underperform. Top converters put a **tabbed interactive study workbench** right above the fold:
     - Input chips: `PDF`, `Image`, `YouTube/Link`, `Paste Notes`
     - Output mode tabs: `Notes`, `Flashcards`, `Quizzes`, `Notebook RAG`, `AI Tutor`, `Study Plan`
     - Direct CTA routing into `https://app-studeq.onrender.com/register` (or `/quiz/create`, `/flashcards/create`, `/notebook`).
3. **Typography Contrast & Editorial Polish:**
   - Pairing an expressive serif or bold geometric display face (`Instrument Serif` / `Bitter` / `Besley` or `Gabarito` / `Plus Jakarta Sans`) with crisp `Inter` / `DM Sans` body copy + an emphasized accent word (italic purple or butter highlighter `#fff4cb`) creates instant brand recall.
4. **High-Trust Social Proof & Cognitive Science Section (Mindgrasp + StudyFetch):**
   - University/learner trust strip + measurable learning outcomes (`Active Recall`, `Spaced Repetition`, `Cited Source RAG`, `Practice Testing`) instead of generic "AI-powered" buzzwords.
5. **Bento Grid + Interactive Feature Switcher (Turbolearn + Scholarly):**
   - 2-tab or 5-tab interactive feature switcher (`Upload anything -> Learn it the fun way`) followed by a clean 5-card Bento Grid (`AI Notes`, `Smart Quizzes`, `Spaced Repetition Flashcards`, `Source-Cited Notebook`, `Live Study Rooms & Planner`).
6. **Transparent Pricing + Comparison Matrix (RemNote + Scholarly):**
   - Unlike Mindgrasp/StudyFetch/Penseum/TurboAI (which hide pricing behind a 404/signup wall and frustrate cautious students), **RemNote and Scholarly** build massive trust with a clean `/pricing` page featuring:
     - Monthly / Yearly billing toggle (`Save XX%` pill)
     - 3 clear tiers (`Free ₹0`, `Pro`, `Premium`, matching StudeQ's backend `Plan` enum `free | pro | premium`)
     - Highlighted `"Most Popular"` tier
     - Full feature comparison table + Billing FAQ + `No credit card required` micro-copy.
7. **Programmatic SEO & Internal Linking Footer (RemNote + Scholarly + Mindgrasp):**
   - Multi-column footer organized by **Product Features**, **Free Study Tools**, **Resources / Blog**, and **Company / Legal** (`/privacy-policy`, `/terms`, `/contact`), eliminating all dead footer links currently in `landing/` (`/how-it-works`, `/careers`, `/profile`, `/term-of-use`).
