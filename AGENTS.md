# StudeQ-App Agent Instructions

Read `GEMINI.md` and `.gemini/skills/publish-daily-blog-studeq/SKILL.md` for the complete StudeQ Daily SEO Blog workflow, bundled skills (`.gemini/skills/`), and static-export verification (`cd landing && npm run build && npm test`).

For Next.js-specific rules inside `landing/`, also see `landing/AGENTS.md`.

## GitHub Workflow Rule
- Follow `GIT_SYNC_WORKFLOW.md`: create a separate feature branch from `main`, commit and push 1 change = 1 commit = 1 push to that branch, open a Pull Request into `main`, and merge the PR into `main` (never commit directly to `main`).
