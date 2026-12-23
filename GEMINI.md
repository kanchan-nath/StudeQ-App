# StudeQ-App — Gemini Desktop Workspace Instructions

This repository is **StudeQ** (`https://studeq.onrender.com` & `https://app-studeq.onrender.com`), Kanchan Nath's full-stack AI study platform.
All skills, scripts, and verification suites are **self-contained inside this repository** so **Gemini Desktop** can execute both **private app (`client/` + `server/`) development** and **daily SEO blog publishing (`landing/`)** without external `~/.gemini` access.

## Skill Index (`.gemini/skills/INDEX.md`) & Agents (`.gemini/agents/`)

Read `.gemini/skills/INDEX.md` first, then load the relevant `SKILL.md`:
- **Private App / Frontend Theme / Backend / Debugging**:
  - `.gemini/agents/frontend-theme-guardian.md` & `.gemini/skills/studeq-frontend-theme/SKILL.md` (**mandatory** for all `client/` & `landing/` UI edits — follow saved `docs/design-research/DESIGN.md` + Stitch templates; ask Kanchan if a template is missing)
  - `.gemini/skills/kanchan-backend-style/SKILL.md` (mandatory for all `server/` edits)
  - `.gemini/skills/systematic-debugging/SKILL.md` (root-cause debugging before any fix)
  - `.gemini/skills/test-driven-development/SKILL.md` (write/run tests first)
  - `.gemini/skills/brainstorming/SKILL.md` & `.gemini/skills/writing-plans/SKILL.md` (new features / refactors)
  - `.gemini/skills/verification-before-completion/SKILL.md` (mandatory before commit/push)
  - `.gemini/skills/requesting-code-review/SKILL.md`, `.gemini/skills/receiving-code-review/SKILL.md`, `.gemini/skills/finishing-a-development-branch/SKILL.md`
- **Daily SEO Blog (`landing/`)**:
  - `.gemini/skills/publish-daily-blog-studeq/SKILL.md` (main orchestrator)
  - `.gemini/skills/seo-content/SKILL.md`, `.gemini/skills/seo-geo/SKILL.md`, `.gemini/skills/seo-schema/SKILL.md`, `.gemini/skills/li-human/SKILL.md`

---

## Architecture & Verification Commands

### 1. Private Study App (`client/` — Vite React SPA)
- Unit/Component Tests: `cd client && npm test` (`vitest run`)
- Lint: `cd client && npm run lint` (`eslint .`)
- Production Build: `cd client && npm run build` (`vite build`)
- E2E Tests: `cd client && npm run test:e2e` (`playwright test`)

### 2. Backend API & Workers (`server/` — Express + Socket.io + Prisma + Mongo + Redis + BullMQ)
- Unit/Integration Tests: `cd server && npm test` (`NODE_OPTIONS='--experimental-vm-modules' jest --config tests/jest.config.js`)
- Strictly follow `.gemini/skills/kanchan-backend-style/SKILL.md` (`asyncHandler`, `ApiResponse`/`ApiError`, ESM `.js` extensions, Zod `safeParse`, lazy singletons, non-fatal Redis guards).

### 3. Public Marketing & Daily SEO Blog (`landing/` — Next.js Static Export)
- Discover Topic: `python3 scripts/seo-pipeline/daily_runner.py --step discover`
- Quality Audit: `python3 scripts/seo-pipeline/quality_guard.py scripts/seo-pipeline/draft.json`
- Publish + Build + Test: `python3 scripts/seo-pipeline/daily_runner.py --step publish --post-json scripts/seo-pipeline/draft.json`
- Manual Build & Test: `cd landing && npm run build && npm test`

---

## Private App Versioning Rule (Mandatory)

- **Always bump `"version"` in `package.json`, `client/package.json`, and `server/package.json` + add an entry to `CHANGELOG.md` on every change** (bug fixes, UI tweaks, refactors, or new features):
  - `PATCH` (`2.6.x`) for bug fixes, copy/style tweaks, or refactors.
  - `MINOR` (`2.x.0`) for new user-facing features.
  - `MAJOR` (`x.0.0`) for breaking architecture or major releases.
- `client/src/lib/appVersion.js` reads `"version"` directly from `client/package.json` and renders the subtle `vX.Y.Z` tag (`data-testid="app-version-tag"`) in the bottom footer of `AppShell.jsx` across all private workspace pages.
- Include the version bump and `CHANGELOG.md` entry in every GitHub PR so GitHub stays in sync with the live private app footer.

---

## Git Branch, Atomic Commit & Pull Request Protocol

1. **Never commit or push directly to `main`.** Always create a separate feature/task branch from `main` for each distinct task or topic (e.g., `feat/blog-<slug>`, `fix/<issue>`, `chore/<task>`).
2. **Never** commit or push until all relevant test suites (`client`, `server`, or `landing`) pass after your final edit.
3. **One change per commit + push immediately**: Stage, commit, and push each logical change/file individually (`git add <file>` -> `git commit -m "..."` -> `git push -u origin <branch>`). Never batch unrelated changes into one commit, and never commit `.env`, `.DS_Store`, or secrets.
4. Use Conventional Commits (`feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`, `test(...)`).
5. **Open & Merge a Pull Request to `main`**: Once all atomic commits are pushed to the task branch, create a Pull Request targeting `main` and merge it into `main` via GitHub PR (`gh pr create` -> `gh pr merge --merge`, keeping the feature branch) per `GIT_SYNC_WORKFLOW.md`. Locally on macOS, `git` uses `osxkeychain` (and `gh` CLI). If running in an isolated container without Keychain, set `GH_TOKEN` / `GITHUB_TOKEN` or a fine-grained PAT scoped to `kanchan-nath/StudeQ-App`.

## Ready-to-Use Gemini Desktop Prompts

- **Improve / Debug Private Pages (`client/` + `server/`)**:
  > Read `.gemini/skills/INDEX.md`, `.gemini/skills/systematic-debugging/SKILL.md`, `.gemini/skills/kanchan-backend-style/SKILL.md`, and `.gemini/skills/verification-before-completion/SKILL.md`. Then <describe feature/bug>, run all relevant `client` and `server` tests until passing, create a dedicated branch, commit & push one change per commit, and open a PR to `main`.
- **Publish Daily SEO Blog (`landing/`)**:
  > Read `.gemini/skills/publish-daily-blog-studeq/SKILL.md` and execute Steps 1 through 5 to discover today's keyword, write a humanized 1,000+ word article in `scripts/seo-pipeline/draft.json`, pass `quality_guard.py`, publish to `landing/src/data/articles.js`, verify `npm run build && npm test`, commit & push atomically on a new branch, and open a PR to `main`.
