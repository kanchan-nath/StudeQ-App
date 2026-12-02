# StudeQ Public Pages Scratch Rebuild & SEO Architecture Spec

**Date:** 2026-12-02
**Status:** Approved (`A1`–`A4` confirmed by user)
**Stitch Reference:** `projects/738777610540963450` (12 synchronized screens, `Academic Violet Studio` design system)
**SEO Reference:** `docs/design-research/seo-schema-patterns.md` + Google Search Central Guidelines

---

## 1. Scope & Route Map (`landing/`)
Rebuild `landing/src/` from scratch using Next.js 16 Static Export (`output: "export"`, `trailingSlash: true`, pure Light-first Academic Violet Studio) preserving all indexed URLs and adding missing hub/trust routes:

| Route | Source Stitch Screen / Template | SEO Schema `@graph` |
|---|---|---|
| `/` | Home (`ada19c67...`) | `Organization`, `WebSite`, `SoftwareApplication`, `SiteNavigationElement`, `FAQPage` |
| `/features/` | Features Hub (`d571de...`) | `CollectionPage`, `BreadcrumbList`, `SoftwareApplication` |
| `/features/note/` | AI Smart Notes (`b3cdc8...`) | `WebPage`, `BreadcrumbList`, `SoftwareApplication`, `HowTo`, `FAQPage` |
| `/features/quiz/` | AI Quiz Maker (`bb4009...`) | `WebPage`, `BreadcrumbList`, `SoftwareApplication`, `HowTo`, `FAQPage` |
| `/features/flashcard/` | AI Flashcards (`2dd9d3...`) | `WebPage`, `BreadcrumbList`, `SoftwareApplication`, `HowTo`, `FAQPage` |
| `/features/notebook/` | Cited RAG Notebook (`356e45...`) | `WebPage`, `BreadcrumbList`, `SoftwareApplication`, `HowTo`, `FAQPage` |
| `/pricing/` | Pricing (`013711...`) | `WebPage`, `BreadcrumbList`, `SoftwareApplication` w/ `Offer`/`UnitPriceSpecification` (`Free $0`, `Pro $9/mo`, `Premium $19/mo`), `FAQPage` |
| `/blog/` | Blog Hub (`6d1e53...`) | `Blog` + `ItemList` + `BreadcrumbList` |
| `/blog/[slug]/` (8 slugs) | Blog Article (`a401d1...`) | `BlogPosting` + `BreadcrumbList` + `FAQPage` (where applicable) |
| `/ai-for-study/` | Pillar Article (`a401d1...`) | `Article` + `BreadcrumbList` |
| `/best-free-ai-tools/` | Pillar Article (`a401d1...`) | `Article` + `BreadcrumbList` |
| `/about/` | About Us (`3bb7aa...`) | `AboutPage` + `BreadcrumbList` |
| `/our-mission/` | Our Mission (`ff9b66...`) | `WebPage` + `BreadcrumbList` |
| `/privacy-policy/` | Privacy & Trust (`3fa1b2...`) | `WebPage` + `BreadcrumbList` |
| `/terms/` | Terms of Service (`3fa1b2...` legal template) | `WebPage` + `BreadcrumbList` |
| `/contact/` | Contact & Support (`3fa1b2...` support template) | `ContactPage` + `BreadcrumbList` |

## 2. Google Search Central & Core Web Vitals Compliance
1. **Core Web Vitals (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`):**
   - Pure Light-first `#fbfaf6` canvas (no `ThemeProvider` / `ThemeToggle` / `ThemeScript` hydration flicker).
   - Fonts loaded via `next/font/google` (`Besley`, `Inter`, `JetBrains_Mono`) with `display: "swap"` — zero render-blocking `@import url(...)`.
2. **Crawlability & Indexing:**
   - Replace broken static `public/sitemap.xml` & `public/robots.txt` with Next.js `app/sitemap.js` and `app/robots.js` (`export const dynamic = "force-static"`), generating exact `https://studeq.onrender.com/<route>/` canonical trailing-slash URLs for all 24 static routes (fixing `/blog/ai-for-study` 404).
   - Preserve `public/google2c8f1c912f7fc167.html`, `verification.google`, `verification.other["msvalidate.01"]`, and `<GoogleAnalytics gaId="G-EPFWDB8HYE" />`.
   - Generate valid PNG social/favicon assets: `public/og-image.png` (`1200x630`) and `public/apple-touch-icon.png` (`180x180`).
3. **Structured Data Integrity & E-E-A-T:**
   - Zero fabricated student counts or fake `aggregateRating` scores (compliant with Google Structured Data Spam Policy).
   - Exactly **one `<h1>` per page**; strict `H1 -> H2 -> H3` outline.
   - All visible FAQ accordion items match `FAQPage` JSON-LD 1:1.
4. **Shared Synchronized UI Architecture:**
   - `BrandLogo` (custom [logo.svg](file:///Users/kanchannath/Coding/StudeQ-App/landing/public/logo.svg) + `StudeQ` wordmark inside `<Link href="/">`)
   - `PublicNavbar` (floating pill: `Features` dropdown, `Pricing`, `Blog`, `About`, `Log in`, tactile violet `Start Free ->`, mobile drawer)
   - `PublicFooter` (4 columns with zero dead links, `© 2026 StudeQ Inc.`)
   - `Breadcrumb`, `ConversionBanner`, `FaqAccordion`, `JsonLd`, `InteractiveWorkbench`, `FeaturePageTemplate`, `ArticleTemplate`
   - Clean `data-testid` attributes and exported schema/data helpers for downstream test agent coverage.
