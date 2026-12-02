# StudeQ-App Render Static + API Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure `StudeQ-App` into a clean `landing/` + `client/` + `server/` monorepo with a Render Blueprint (`render.yaml`) keeping all public and app UI routes on Render Free Static Sites (zero cold start), hardening `server/` for Render Free Web Service, adding full automated tests, and wiring GitHub Actions CI.

**Architecture:** `landing/` (Next.js `output: "export"`) and `client/` (Vite SPA with `/* -> /index.html` rewrite) deploy as two Render `runtime: static` services, while `server/` deploys as a `runtime: node` Free Web Service with optional embedded BullMQ worker (`RUN_EMBEDDED_WORKER=true`).

**Tech Stack:** Next.js 16, React 19, Vite 8, Vitest, Express 5, Socket.io, BullMQ, Prisma, Mongoose, Jest, Supertest, GitHub Actions, Render Blueprint (`render.yaml`).

**Spec:** `docs/superpowers/specs/2026-12-02-render-static-api-architecture-design.md`

## Global Constraints
- Public routes in `landing/` MUST export purely static HTML via `output: "export"`.
- `client/` MUST build cleanly in headless CI/Render (`visualizer({ open: false })`) and handle `/` cleanly.
- `server/` MUST NOT throw at module import time when optional env vars (`POSTGRES_URL`, `RAZORPAY_KEY_ID`, `GROQ_API_KEY`, `REDIS_URL`) are absent in test/CI environments.
- Every package (`landing`, `client`, `server`) MUST have working `build` and `test` scripts runnable from root `package.json` and `.github/workflows/ci.yml`.

---

### Task 1: Rename `app-studeq/` -> `landing/` & Add Root Monorepo Files
**Files:**
- Rename: `app-studeq/` -> `landing/`
- Create: `.gitignore`, `package.json`, `render.yaml`, `landing/.env.example`, `client/.env.example`, `server/.env.example`
- Modify: `.circleci/config.yml`, `.github/workflows/keep-render-awake.yml`

- [ ] Move `app-studeq` to `landing` via `git mv app-studeq landing` (or `mv` if untracked files exist).
- [ ] Create root `.gitignore` ignoring `node_modules/`, `.DS_Store`, `.env*` (except `!.env.example`), `coverage/`, `dist/`, `out/`, `.next/`, `repomix-output.xml`.
- [ ] Create root `package.json` with scripts for `build`, `test`, `lint` across `landing`, `client`, and `server`.
- [ ] Create `render.yaml` defining `studeq` (`static`, `landing`), `studeq-app` (`static`, `client` with SPA rewrite `/* -> /index.html`), and `studeq-api` (`node`, `free`, `server`, `healthCheckPath: /api/health`, `RUN_EMBEDDED_WORKER=true`, `CORS_ORIGINS=https://studeq.onrender.com,https://app-studeq.onrender.com`, external DB `sync: false` keys).
- [ ] Update `.circleci/config.yml` loop from `server client app-studeq` to `server client landing`.
- [ ] Update `.github/workflows/keep-render-awake.yml` to curl `https://studeq-api.onrender.com/api/health` safely.

### Task 2: Harden `server/` for Render Free Tier & Testability
**Files:**
- Create: `server/configs/cors.js`
- Modify: `server/app.js`, `server/lib/socket.js`, `server/lib/mongoClient.js`, `server/lib/prisma.js`, `server/lib/razorpay.js`, `server/lib/groq/groq.js`, `server/controllers/payment.controller.js`, `server/middlewares/rateLimiter.middleware.js`, `server/services/queue.js`, `server/services/queueEvents.js`, `server/services/worker.js`, `server/index.js`

- [ ] Extract `getAllowedOrigins()` in `server/configs/cors.js` and reuse in `server/app.js` and `server/lib/socket.js`.
- [ ] Update `server/lib/mongoClient.js` to pass `{ dbName: process.env.MONGO_DB_NAME }` in `mongoose.connect` options instead of concatenating `/${MONGO_DB_NAME}` onto `MONGO_URI`.
- [ ] Make `server/lib/razorpay.js`, `server/controllers/payment.controller.js`, `server/lib/prisma.js`, and `server/lib/groq/groq.js` safe on import when env vars are unset in `test` mode (lazy/guarded initialization, still throwing clear errors in runtime use when unconfigured).
- [ ] Update `server/middlewares/rateLimiter.middleware.js` to skip `RedisStore` (falling back to default in-memory store) when `NODE_ENV === "test"` or `!process.env.REDIS_URL`.
- [ ] Make `server/services/queue.js` and `server/services/queueEvents.js` lazily initialize BullMQ Redis connections rather than connecting at module import time.
- [ ] Refactor `server/services/worker.js` to export `startAIWorker()` and `stopAIWorker()` (keeping standalone execution when run directly), and wire `RUN_EMBEDDED_WORKER === "true"` in `server/index.js` with graceful shutdown.

### Task 3: Fix `client/` Build/Routing & `landing/` Export Config
**Files:**
- Modify: `client/.gitignore`, `client/vite.config.js`, `client/src/App.jsx`, `landing/next.config.mjs`, `landing/package.json`

- [ ] Remove `src/test` from `client/.gitignore`.
- [ ] Set `open: false` in `client/vite.config.js` `visualizer(...)`.
- [ ] Add `<Route path="/" element={<Navigate to="/login" replace />} />` in `client/src/App.jsx`.
- [ ] Clean `landing/next.config.mjs` for static export (`output: "export"`, `trailingSlash: true`, `images: { unoptimized: true }`).

### Task 4: Write Automated Tests Across `server/`, `client/`, and `landing/`
**Files:**
- Create: `server/tests/jest.config.js`, `server/tests/app.test.js`, `server/tests/infra.test.js`
- Create: `client/src/test/setup.js`, `client/src/test/App.test.jsx`, `client/src/test/api.test.js`
- Create: `landing/scripts/verify-export.mjs`
- Modify: `landing/package.json`, `client/package.json` (ensure `test` runs single pass `vitest run` in CI or keep `test:ci` / `vitest run`)

- [ ] Write `server` Jest + Supertest tests (health liveness/readiness, CORS allowlist for both static sites, 404 handler, `mongoClient` `dbName` option, `startAIWorker` / `stopAIWorker` lifecycle).
- [ ] Write `client` Vitest + React Testing Library tests (`apiFetch` URL + `credentials: "include"` + 401 handler, `/` redirect to `/login`, `AuthLayout` home link, `ProtectedRoute` unauthenticated redirect).
- [ ] Write `landing` verification test validating `out/` static export contains `index.html`, public routes (`/features`, `/pricing`, `/about`, `/blog`), `robots.txt`, `sitemap.xml`, and `app-studeq.onrender.com` links.
- [ ] Run all tests and verify they pass.

### Task 5: Create GitHub Actions CI Workflow & Run Full Verification
**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] Create `.github/workflows/ci.yml` with jobs for `landing` (install, lint, build, test), `client` (install, lint, build, test), and `server` (install `--legacy-peer-deps`, `prisma generate`, `npm test`), plus `render.yaml` structural validation.
- [ ] Run full local verification (`landing`, `client`, `server` lint, build, and tests).
- [ ] Commit cleanly and push to `origin` (`main` or check branch first), verifying git status is clean.
