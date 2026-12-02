# Cross-Screen Audit of 12 Stitch Public Pages

**Audited:** All 12 generated desktop HTML files and all 12 mobile (`780px`) HTML files in Stitch project `projects/738777610540963450`.
**Stitch Sync Status:** Synchronized inside Stitch via `edit_screens` across all 12 desktop and 12 mobile screens: unified BrandLogo, synced header (`Start Free ->` + mobile hamburger drawer on `<860px`, inline nav + `Log in` + `Start Free ->` on desktop), zero mobile bottom tab bars, zero fabricated stats (`45,000+` removed), subpage breadcrumbs, and 4-column `© 2026 StudeQ Inc.` footer (`2x2` grid on mobile).

---

## 1. Logo Audit
- **10/12 screens** (`Home`, `Features`, `Pricing`, `Blog Hub`, `Quiz`, `Flashcards`, `Notebook`, `Blog Article`, `About`, `Our Mission`) render the `school` Material icon badge + `StudeQ` wordmark.
  - **Bug in `About` & `Our Mission`:** Logo wrapper is a `<div>` instead of an `<a href="/">` link.
- **2/12 screens** (`AI Notes` & `Privacy & Trust`) drifted to an **`auto_stories`** icon instead of `school`.
- **Official SVG Asset Available:** [landing/public/logo.svg](file:///Users/kanchannath/Coding/StudeQ-App/landing/public/logo.svg) contains StudeQ's custom geometric `"Q"` + checkmark + AI spark SVG mark.
- **Synchronization Spec:** Use one shared `<BrandLogo />` component wrapping [logo.svg](file:///Users/kanchannath/Coding/StudeQ-App/landing/public/logo.svg) (or unified StudeQ mark) + `StudeQ` wordmark inside `<Link href="/">` across all headers and footers.

## 2. Navigation Bar Audit
- **Baseline (`Home`, `Features`, `Pricing`, `Flashcards`, `About`, `Our Mission`):** Floating pill navbar with `Features`, `Pricing`, `Blog`, `About`, `Log in`, `Start Free ->`, plus a trailing `person` icon button.
- **Discrepancies found:**
  1. `Blog Hub`: Prepends an extra `Home` link (`Home · Features · Pricing · Blog · About`).
  2. `AI Quiz` & `Notebook`: Show `Features expand_more` dropdown button alongside redundant inline sub-links (`Features Overview · Smart Notes · AI Quiz Maker` / `Source-Cited Notebook`).
  3. `Blog Article`: Drops the trailing `person` icon.
  4. `Privacy & Trust`: Replaces `Features` link with `AI Study Workbench · Citation Engine · Spaced Repetition` and omits `arrow_forward` on `Start Free`.
- **Synchronization Spec:** Standardize ONE shared floating pill `<PublicNavbar />`:
  - Left: `<BrandLogo />` (`href="/"`)
  - Center: `Features` (dropdown linking `/features/`, `/features/note/`, `/features/quiz/`, `/features/flashcard/`, `/features/notebook/`), `Pricing` (`/pricing/`), `Blog` (`/blog/`), `About` (`/about/`)
  - Right: `Log in` (`appHref("/login")`) + tactile violet `Start Free ->` (`appHref("/register")`) — remove the redundant unauthenticated `person` icon, and include a clean mobile drawer.

## 3. Footer Audit
- **Baseline (7 screens):** 4 columns (`Features`, `Study Tools`, `Resources`, `Company & Legal`, 4 links each) + 3 icon links + copyright.
- **Discrepancies found:**
  1. `AI Quiz` & `Notebook` swap the first link in column 1 (`AI Quiz Maker` / `RAG Notebook Studio`).
  2. `AI Notes` drops the 4 column `<h4>` headings and drops the 3 social icon links.
  3. `About` & `Our Mission` use completely different link labels (`Interactive Workbench`, `Cognitive Synthesis`, `Institutional Plans`) and different icons (`groups`, `code`, `rss_feed`).
  4. `Privacy & Trust` drops the 4th column heading (`Company & Legal`), lists 19 unrelated academic links (`Zotero & Mendeley Sync`, `Developer REST API`), and prints `© 2025 StudeQ Studio Inc.`.
  5. **Copyright year drift:** 11 screens print `© 2024`, 1 prints `© 2025` — none match `2026`.
  6. **Dead placeholder links:** `Student Discounts`, `Academic Partnerships`, `Security Compliance`, `Documentation`, `Institutional Plans` have no backing routes yet.
- **Synchronization Spec:** Standardize ONE shared `<PublicFooter />` with `<BrandLogo />`, `© 2026 StudeQ Inc.`, and 4 real, non-broken columns:
  - **Features:** AI Notes (`/features/note/`), Smart Quiz Maker (`/features/quiz/`), SM-2 Flashcards (`/features/flashcard/`), Cited RAG Notebook (`/features/notebook/`), All Features (`/features/`)
  - **Study Guides:** AI Study Faster (`/blog/ai-study-faster/`), 10-20-70 Rule (`/blog/10-20-70-rule-of-ai/`), Quiz from Notes (`/blog/quiz-from-notes/`), Memorize 10x Faster (`/blog/how-to-memorize-10x-faster/`), All Blog Guides (`/blog/`)
  - **Resources:** AI for Study (`/ai-for-study/`), Best Free AI Tools (`/best-free-ai-tools/`), Pricing (`/pricing/`), Log In (`appHref("/login")`)
  - **Company & Legal:** About Us (`/about/`), Our Mission (`/our-mission/`), Privacy Policy (`/privacy-policy/`), Terms of Service (`/terms/`), Contact (`/contact/`)

## 4. Other Shared Components to Extract in Implementation
1. `<Breadcrumb />` — Currently missing on 5 subpages (`Pricing`, `Blog Hub`, `About`, `Our Mission`, `Privacy & Trust`) and rendered in 3 different styles on the other 6 subpages. Unify across all 11 subpages (paired with `BreadcrumbList` JSON-LD).
2. `<ConversionBanner />` — Shared bold violet CTA card right above the footer.
3. `<FaqAccordion />` — Shared accessible accordion wired 1:1 with `FAQPage` JSON-LD on each page.
4. `<JsonLd />` — Typed Schema.org `@graph` builder enforcing single `<h1>` and interconnected `@id` nodes (`#organization`, `#website`, `#software`, `BreadcrumbList`, `FAQPage`, `HowTo`, `BlogPosting`).
