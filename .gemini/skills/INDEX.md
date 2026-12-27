# StudeQ-App Bundled Skills Index (`.gemini/skills/`)

All skills below are self-contained inside `StudeQ-App/.gemini/skills/` so Gemini Desktop can load them directly without external `~/.gemini` access.

## A. Full-Stack Feature, Private Pages & Debugging Skills
| Skill | Path | When to Use |
|-------|------|-------------|
| **studeq-frontend-theme** | `.gemini/skills/studeq-frontend-theme/SKILL.md` | **Always** before creating or editing any frontend UI (`client/` or `landing/`); enforces Academic Violet Studio tokens (`docs/design-research/DESIGN.md`, `stitch-private-screens.md`) and ask-first rule |
| **kanchan-backend-style** | `.gemini/skills/kanchan-backend-style/SKILL.md` | **Always** when writing, refactoring, or debugging `server/` Node.js/Express/Prisma/Mongo/Redis/BullMQ/Zod/Jest code |
| **studeq-mcp** | `.gemini/skills/studeq-mcp/SKILL.md` | **Always** when building, testing, or extending StudeQ's Remote MCP server, OAuth 2.1 flow, Personal API Tokens, or MCP Settings UI |
| **systematic-debugging** | `.gemini/skills/systematic-debugging/SKILL.md` | **Always** when encountering any bug, test failure, or unexpected behavior in `client/` or `server/` before proposing fixes |
| **test-driven-development** | `.gemini/skills/test-driven-development/SKILL.md` | Before writing new feature or bugfix code in `client/` or `server/` |
| **brainstorming** | `.gemini/skills/brainstorming/SKILL.md` | Before building new features or modifying private page behavior |
| **writing-plans** | `.gemini/skills/writing-plans/SKILL.md` | For multi-step feature/refactor plans before editing code |
| **verification-before-completion** | `.gemini/skills/verification-before-completion/SKILL.md` | **Always** before claiming a task is fixed/done or committing/pushing |
| **requesting-code-review** | `.gemini/skills/requesting-code-review/SKILL.md` | After completing major features or before merging/pushing |
| **receiving-code-review** | `.gemini/skills/receiving-code-review/SKILL.md` | When acting on code review feedback |
| **finishing-a-development-branch** | `.gemini/skills/finishing-a-development-branch/SKILL.md` | When feature work is complete and all tests pass |

## B. Daily SEO Blog & Marketing Skills (`landing/`)
| Skill | Path | When to Use |
|-------|------|-------------|
| **publish-daily-blog-studeq** | `.gemini/skills/publish-daily-blog-studeq/SKILL.md` | End-to-end daily SEO blog discovery, writing, audit, static export & test |
| **seo-content** | `.gemini/skills/seo-content/SKILL.md` | E-E-A-T, readability, thin content, AI slop cleanup |
| **seo-geo** | `.gemini/skills/seo-geo/SKILL.md` | AI Overviews / ChatGPT / Perplexity citability |
| **seo-schema** | `.gemini/skills/seo-schema/SKILL.md` | Schema.org JSON-LD validation & generation |
| **li-human** | `.gemini/skills/li-human/SKILL.md` | Strip AI fingerprints, em-dashes, and slop words |
| **google-flow-reel-architect** | `.gemini/skills/google-flow-reel-architect/SKILL.md` | Two-mode competitor Reel/Short frame-by-frame reverse-engineering into reusable 9:16 Google Flow Templates, plus humanized script + <=10s clip prompt generation |
