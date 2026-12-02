# StudeQ Public Pages Scratch Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace all legacy `landing/src/` pages and styles from scratch with the 12 synchronized Google Stitch screens, Google-compliant SEO metadata/JSON-LD `@graph` schemas, real PNG OG assets, dynamic static `sitemap.js`/`robots.js`, and zero ESLint errors.

**Architecture:** Modular Next.js 16 App Router (`output: "export"`, `trailingSlash: true`) using pure Light-first Academic Violet Studio CSS tokens (`next/font/google`: `Besley`, `Inter`, `JetBrains_Mono`), shared UI primitives (`PublicNavbar`, `PublicFooter`, `Breadcrumb`, `FaqAccordion`, `ConversionBanner`, `JsonLd`), reusable templates (`FeaturePageTemplate`, `ArticleTemplate`), and structured data modules (`src/data/site.js`, `src/data/features.js`, `src/data/pricing.js`, `src/data/articles.js`).

**Spec:** `docs/superpowers/specs/2026-12-02-studeq-public-ui-seo-rebuild-design.md`

---

### Task 1: Preserve & Migrate Existing 10 SEO Articles + Generate Missing PNG Assets
- Extract metadata, headings, takeaways, sections, tables, and FAQs from the 10 existing articles/pillars into `landing/src/data/articles.js` before clearing `landing/src/`.
- Generate `landing/public/og-image.png` (`1200x630`) and `landing/public/apple-touch-icon.png` (`180x180`).
- Remove stale static `landing/public/sitemap.xml` and `landing/public/robots.txt` once replaced by `app/sitemap.js` and `app/robots.js` (while keeping `google2c8f1c912f7fc167.html`, `logo.svg`, `favicon.svg`, `manifest.json`, `images/`).

### Task 2: Wipe `landing/src/` & Build Core Design System + SEO Foundations
- Clear legacy `landing/src/` completely.
- Create `landing/src/lib/appUrl.js`, `landing/src/lib/seo.js` (canonical metadata builder + Schema.org `@graph` factories), `landing/src/app/globals.css`, `landing/src/app/layout.jsx` (`next/font/google`, GSC/Bing verification, GA4 `G-EPFWDB8HYE`, global `#organization` + `#website`), `landing/src/app/sitemap.js`, `landing/src/app/robots.js`, `landing/src/app/not-found.jsx`.

### Task 3: Build Shared Synchronized Components
- `BrandLogo.jsx`, `PublicNavbar.jsx` (+ mobile drawer & `Features` dropdown), `PublicFooter.jsx` (4 columns, zero dead links, `© 2026 StudeQ Inc.`), `Breadcrumb.jsx`, `FaqAccordion.jsx`, `ConversionBanner.jsx`, `JsonLd.jsx`, `InteractiveWorkbench.jsx` (Home hero 5-tab workbench).

### Task 4: Build All Public Pages Matching the 12 Stitch Screens
- `/` (`page.jsx` + `HomeClient.jsx`)
- `/features/` (`page.jsx` + `FeaturesHubClient.jsx`) + `/features/note/`, `/features/quiz/`, `/features/flashcard/`, `/features/notebook/` (via `FeaturePageTemplate.jsx` + `src/data/features.js`)
- `/pricing/` (`page.jsx` + `PricingClient.jsx` with Monthly/Yearly + USD/INR toggles + comparison matrix + `Offer` schema)
- `/blog/` (`page.jsx` + `BlogHubClient.jsx` with search & category filters) + `/blog/[slug]/` (`generateStaticParams` for all 8 slugs) + `/ai-for-study/` + `/best-free-ai-tools/` (via `ArticleTemplate.jsx`)
- `/about/`, `/our-mission/`, `/privacy-policy/`, `/terms/`, `/contact/`

### Task 5: Verify Build, ESLint, SEO Audit Scripts, and Existing Tests
- Run `npm --prefix landing run lint` (target: **0 errors**), `npm --prefix landing run build`, `npm --prefix landing test` (updated for all 24 routes + `/blog/`, `/terms/`, `/contact/`), and run `seo_checker.py` on exported HTML pages.
- Update `.github/workflows/ci.yml` to enforce `npm run lint` on `landing` as well now that ESLint passes cleanly.
- Commit and push to `origin/main` (note: Render `studeq` static site auto-deploys from `main`).
