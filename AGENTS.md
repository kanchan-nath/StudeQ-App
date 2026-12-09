# StudeQ-App Agent Instructions

Read `GEMINI.md` and `.gemini/skills/publish-daily-blog-studeq/SKILL.md` for the complete StudeQ Daily SEO Blog workflow, bundled skills (`.gemini/skills/`), and static-export verification (`cd landing && npm run build && npm test`).

For Next.js-specific rules inside `landing/`, also see `landing/AGENTS.md`.

## GitHub Workflow Rule
- Always create a separate branch per task (never commit directly to `main`).
- Commit and push one logical change/file per commit to that branch.
- After all commits are pushed, open a Pull Request into `main` for manual review and merge.
