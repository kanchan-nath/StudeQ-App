# StudeQ Production SEO & JSON-LD Schema Blueprint

**Purpose:** Replace StudeQ's hand-written, non-standard schemas with production-grade, interconnected Schema.org `@graph` entities modeled after Mindgrasp, StudyFetch, RemNote, Scholarly, and Turbolearn.

---

## 1. Competitor Schema Patterns Observed

- **Mindgrasp (`mindgrasp.ai`):** Uses a unified `@graph` with `@id` cross-references linking `WebSite` -> `#organization`, `SoftwareApplication` -> `#organization`, `SiteNavigationElement` (explicitly listing every top-nav feature/solution URL), and `FAQPage`.
- **RemNote (`remnote.com/pricing`) & Scholarly (`scholarly.so/pricing`):** Use `SoftwareApplication` / `WebApplication` with explicit `Offer` + `UnitPriceSpecification` for Free (`$0` / `₹0`) and each paid monthly/annual plan, plus `BreadcrumbList` on subpages.
- **Scholarly (`/features/*`):** Uses **8 coordinated schemas** on feature pages: `Organization`, `WebSite`, `WebApplication`, `WebPage` (with `about` `Thing` entities), `BreadcrumbList`, `FAQPage`, `HowTo` (`HowToStep` 1-2-3), and `VideoObject` where applicable.
- **Turbolearn (`/blog`):** Uses `@graph` containing `Blog` (with nested `BlogPosting[]`) and `ItemList` (`ListItem[]`) for crawlable article discovery.
- **Anti-pattern (QuizCat):** Zero JSON-LD (`[]`), duplicate `<h1>` tags on the homepage (`AI Study Assistant` + `Choose Your Plan`) — **strictly avoid duplicate `<h1>` tags on StudeQ**.

---

## 2. StudeQ Production Schema Architecture (Per Route Type)

### Global Rules (Every Public Page)
1. **Exactly one `<h1>` per page**; strict `H1 -> H2 -> H3` hierarchy (never skip heading levels for styling).
2. **Consistent canonical domain:** `https://studeq.onrender.com` (with trailing slash matching `trailingSlash: true` in `next.config.mjs`).
3. **Interconnected `@id` Graph** rather than disconnected duplicate objects:
   - `https://studeq.onrender.com/#organization` (`Organization`)
   - `https://studeq.onrender.com/#website` (`WebSite`)
   - `https://studeq.onrender.com/#software` (`SoftwareApplication`)

### A. Homepage (`/`)
Include single `<script type="application/ld+json">` `@graph`:
- `Organization` (`name: "StudeQ"`, `url`, `logo`, `sameAs` LinkedIn/social, `contactPoint`)
- `WebSite` (`@id`, `name: "StudeQ"`, `publisher: { "@id": "...#organization" }`)
- `SoftwareApplication` (`applicationCategory: "EducationalApplication"`, `operatingSystem: "Web"`, `featureList`, `offers` referencing Free `0 INR/USD` + Pro + Premium)
- `SiteNavigationElement` (`hasPart` listing `/features/`, `/features/note/`, `/features/quiz/`, `/features/flashcard/`, `/features/notebook/`, `/pricing/`, `/blog/`)
- `FAQPage` (matching visible FAQ accordion items 1:1 — never include invisible Q&As or broken pricing claims)

### B. Feature Pages (`/features/`, `/features/note/`, `/features/quiz/`, `/features/flashcard/`, `/features/notebook/`)
`@graph`:
- `WebPage` (`url`, `name`, `description`, `isPartOf: { "@id": "...#website" }`)
- `BreadcrumbList` (`Home -> Features -> [Feature Name]`)
- `SoftwareApplication` (scoped to the specific tool, `offers: Free $0`)
- `HowTo` (3 `HowToStep` items: Upload Material -> Choose Mode -> Study & Retain)
- `FAQPage` (6-8 visible Q&As)

### C. Pricing Page (`/pricing/`)
`@graph`:
- `WebPage` + `BreadcrumbList` (`Home -> Pricing`)
- `SoftwareApplication` with full `offers[]` (`Free ₹0`, `Pro Monthly/Yearly`, `Premium Monthly/Yearly`, `priceCurrency: "INR"`) using `UnitPriceSpecification`
- `FAQPage` (billing, cancellation, free tier limits)

### D. Blog Hub (`/blog/`) & Article Pages (`/blog/[slug]/`)
- **Blog Hub (`/blog/`):** `CollectionPage` / `Blog` + `ItemList` of all published articles + `BreadcrumbList`
- **Blog Article (`/blog/[slug]/`):** `BlogPosting` (`headline`, `description`, `datePublished`, `dateModified`, `author` linking to `#organization` or founder `Person`, `publisher`, `image`, `mainEntityOfPage`) + `BreadcrumbList` (`Home -> Blog -> Article`) + optional `FAQPage` when the article has a Q&A section.

### E. About / Mission / Legal / Contact (`/about/`, `/our-mission/`, `/privacy-policy/`, `/terms/`, `/contact/`)
- `AboutPage` / `ContactPage` / `WebPage` + `BreadcrumbList` + `#organization` reference.
- **No fabricated ratings or user counts:** Only include `aggregateRating` or user count claims once verified/real, to satisfy Google Search Spam & Structured Data guidelines.
