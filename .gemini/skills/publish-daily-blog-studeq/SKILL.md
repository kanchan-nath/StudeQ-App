---
name: publish-daily-blog-studeq
description: Autonomous daily SEO blog pipeline for StudeQ (https://studeq.onrender.com). Discovers low-competition long-tail study/edtech keywords with PubMed & OpenAlex evidence, writes humanized cognitive-science articles (no em-dashes, no AI slop), audits via quality_guard.py, injects into landing/src/data/articles.js, and verifies Next.js static export + tests. Trigger with /publish-daily-blog-studeq or "publish today's StudeQ blog".
license: MIT
metadata:
  version: 1.0.0
  author: StudeQ
  category: marketing
---

# StudeQ Daily SEO Blog Publisher

Automates the complete daily SEO & GEO pipeline for **StudeQ** (`landing/` Next.js static export deployed at `https://studeq.onrender.com`):
1. **Part A (Keyword & Evidence Discovery)**: Finds low-competition long-tail study/AI-learning queries via Google Autocomplete and fetches live peer-reviewed cognitive science studies from PubMed + OpenAlex.
2. **Part B (Humanized Article Generation)**: Writes a 1,000+ word, evidence-backed, humanized article in `scripts/seo-pipeline/draft.json` following StudeQ's `articles.js` schema.
3. **Part C (Quality Guard Gate)**: Audits `draft.json` against `scripts/seo-pipeline/quality_rules.json` (zero em-dashes, zero AI slop, internal StudeQ links, academic citations, no broken relative auth links).
4. **Part D (Static Export & Verification)**: Injects into `landing/src/data/articles.js`, runs `npm run build` (generating `landing/out/blog/<slug>/index.html` and updating `sitemap.xml`), runs `npm test`, and optionally commits/pushes.

Supporting skills bundled in `.gemini/skills/` (read if deeper guidance is needed):
- `.gemini/skills/seo-content/SKILL.md` (E-E-A-T, readability, AI-slop cleanup)
- `.gemini/skills/seo-geo/SKILL.md` (AI Overviews / GEO citability & passage structure)
- `.gemini/skills/seo-schema/SKILL.md` (JSON-LD Article / FAQPage schema)
- `.gemini/skills/li-human/SKILL.md` (humanizer rules)

---

## Operational Execution Protocol

Run all commands from the `StudeQ-App` repository root.

### Step 1: Discover Today's Winning Topic (Part A)
```bash
python3 scripts/seo-pipeline/daily_runner.py --step discover
```
Read `scripts/seo-pipeline/current_topic.json`. It contains:
- `keyword`: target long-tail query
- `slug`: URL-safe slug (verified not to duplicate `landing/src/data/articles.js`)
- `category`: one of `Memory Science`, `AI Study Workflows`, `AI Frameworks`, `Study Techniques`
- `evidence`: list of real PubMed / OpenAlex studies with `title`, `journal`, `pubdate`, `first_author`, and `url`

### Step 2: Draft `scripts/seo-pipeline/draft.json`
Write a comprehensive, practical, humanized article (minimum **950 words** total across sections) saved to `scripts/seo-pipeline/draft.json` using this exact JSON schema:

```json
{
  "slug": "<slug from current_topic.json>",
  "route": "/blog/<slug>",
  "kind": "blog",
  "category": "<category from current_topic.json>",
  "readingTime": "7 min read",
  "publishedAt": "YYYY-MM-DD",
  "updatedAt": "YYYY-MM-DD",
  "author": "Kanchan Nath",
  "featured": false,
  "title": "<SEO title <= 60 chars>",
  "description": "<Meta description 140-160 chars>",
  "h1": "<Clear H1 headline>",
  "takeaway": "<1-2 sentence key takeaway box>",
  "sections": [
    {
      "id": "section-slug",
      "heading": "Clear Section Heading",
      "paragraphs": [
        "Paragraph 1 with inline markdown links like [Smart Quiz Maker](/features/quiz/) and [PubMed study](https://pubmed.ncbi.nlm.nih.gov/...).",
        "Paragraph 2..."
      ],
      "items": [
        "Optional actionable bullet point 1",
        "Optional actionable bullet point 2"
      ]
    }
  ],
  "faqs": [
    {
      "q": "Direct question students search for?",
      "a": "Concise, direct answer."
    }
  ]
}
```

#### Strict Editorial & Humanizer Rules
1. **Zero Em-Dashes (`—`)**: Never use `—`. Use commas, parentheses, or hyphens (`-`) instead.
2. **Zero AI Slop Words**: Never use `delve`, `delving`, `tapestry`, `game-changer`, `game changer`, `beacon of`, `testament to`, `furthermore`, `moreover`, `unlock your full potential`, `revolutionize`, `in today's fast-paced world`, `in today's digital age`, `it is crucial to remember`, `it goes without saying`.
3. **Zero Code Blocks or ASCII Art**: Never put ```` ``` ````, `+---`, or `+===` inside article text.
4. **At Least 2 Internal StudeQ Links** in markdown format `[Anchor Text](/path/)`:
   - `[AI Smart Notes](/features/note/)`
   - `[Smart Quiz Maker](/features/quiz/)`
   - `[SM-2 Flashcards](/features/flashcard/)`
   - `[Cited RAG Notebook](/features/notebook/)`
   - `[AI for Study Guide](/ai-for-study/)`
   - `[Best Free AI Study Tools](/best-free-ai-tools/)`
   - `[StudeQ Pricing](/pricing/)`
   - **CRITICAL**: Never use relative `/register`, `/login`, `/signup`, or `/dashboard/` links! If linking to the app signup, use `https://app-studeq.onrender.com/register`.
5. **At Least 2 Real Academic Citations** in markdown format `[Study Title or Author](https://pubmed.ncbi.nlm.nih.gov/...)` using the real URLs from `current_topic.json` (or verified PubMed/DOI/APA/ERIC URLs).
6. **Structure**: At least 4 `sections` and at least 2 `faqs`.

### Step 3: Run Quality Guard Gate
```bash
python3 scripts/seo-pipeline/quality_guard.py scripts/seo-pipeline/draft.json
```
If it fails, fix every reported violation in `scripts/seo-pipeline/draft.json` and re-run until it prints `QUALITY GATE PASSED: AUDIT APPROVED`.

### Step 4: Publish, Build Static Export & Verify
```bash
python3 scripts/seo-pipeline/daily_runner.py --step publish --post-json scripts/seo-pipeline/draft.json
```
This command automatically:
1. Re-runs `quality_guard.py`
2. Injects the humanized post into `landing/src/data/articles.js`
3. Runs `npm run build` in `landing/` (builds `landing/out/blog/<slug>/index.html` and regenerates `landing/out/sitemap.xml`)
4. Runs `npm test` in `landing/` (`tests/static-export.test.mjs`, verifying single `<h1>`, canonical URL, navbar/footer sync, and valid JSON-LD)

### Step 5: Branch, Atomic Commits, Push & Open PR
Never commit directly to `main`. Create a dedicated branch for the blog post, commit and push one change per commit, and open a Pull Request to `main` for manual review and merge:

```bash
git checkout -b feat/blog-<slug>

git add scripts/seo-pipeline/current_topic.json
git commit -m "chore(seo): record discovered topic for <slug>"
git push -u origin feat/blog-<slug>

git add scripts/seo-pipeline/draft.json
git commit -m "feat(seo): add audited draft for <slug>"
git push origin feat/blog-<slug>

git add landing/src/data/articles.js
git commit -m "feat(blog): publish SEO guide on <slug>"
git push origin feat/blog-<slug>
```

Then open a Pull Request from `feat/blog-<slug>` into `main` (via `gh pr create` or GitHub REST API) and present both the PR URL and expected live URL (`https://studeq.onrender.com/blog/<slug>/`) to the user.
