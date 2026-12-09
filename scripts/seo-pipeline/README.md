# StudeQ - Autonomous SEO Blog Pipeline

A 100% free, local-first SEO engine tailored for **StudeQ** (`https://studeq.onrender.com`), built on Next.js static export (`landing/out/`).

## Architecture

1. **Part A (`keyword_engine.py`)**:
   - Google Autocomplete Alphabet Soup long-tail keyword discovery
   - Live PubMed E-Utilities + OpenAlex peer-reviewed cognitive science & learning research retrieval
   - Anti-cannibalization check against `landing/src/data/articles.js`
   - Outputs `scripts/seo-pipeline/current_topic.json`
2. **Part B (`quality_guard.py` + `blog_sync.py`)**:
   - Enforces zero em-dashes (`—`), zero AI slop words, minimum word count, internal StudeQ links, and academic citations
   - Injects validated article into `landing/src/data/articles.js`
3. **Part C (`daily_runner.py`)**:
   - Runs `npm run build` (static export to `landing/out/` + automatic `sitemap.xml`)
   - Runs `npm test` (`landing/tests/static-export.test.mjs`)

## Quick Start

```bash
# 1. Discover today's winning topic
python3 scripts/seo-pipeline/daily_runner.py --step discover

# 2. Audit draft.json
python3 scripts/seo-pipeline/quality_guard.py scripts/seo-pipeline/draft.json

# 3. Publish, rebuild static export, and run static export tests
python3 scripts/seo-pipeline/daily_runner.py --step publish --post-json scripts/seo-pipeline/draft.json
```
