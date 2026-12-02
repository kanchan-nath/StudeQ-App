# StudeQ-App Render Free-Tier Architecture & Monorepo Design

**Date:** 2026-12-02
**Status:** Approved (Approach 1 — Dual Static + API)

## 1. Problem & Goal
Deploy `StudeQ-App` on Render Free Tier without Render shutting down or cold-starting public routes when idle, matching the proven `scanbeforeeat` pattern while preserving zero migration risk for the existing Vite React client and Express API.

## 2. Architecture Overview (Approach 1)
1. **Clean 3-Package Monorepo:**
   - `landing/` (renamed from `app-studeq/`): Next.js 16 static export (`output: "export"`, `staticPublishPath: out`) deployed as Render **`runtime: static`** (`studeq`). Serves all public/SEO routes (`/`, `/features`, `/pricing`, `/blog`, `/about`, etc.) from Render's CDN with \$0 cost and zero cold start.
   - `client/`: Vite + React 19 SPA (`staticPublishPath: dist`) deployed as Render **`runtime: static`** (`studeq-app`) with a `/* -> /index.html` rewrite rule so React Router deep links never 404. Zero cold start.
   - `server/`: Express 5 + Socket.io API deployed as Render **`runtime: node`**, `plan: free` (`studeq-api`) with `healthCheckPath: /api/health` and optional in-process BullMQ worker via `RUN_EMBEDDED_WORKER=true`.
   - Root `package.json`: Unified `build`, `lint`, and `test` scripts across `landing`, `client`, and `server`.
   - Root `render.yaml`: Declarative Render Blueprint with external managed DB/service secrets (`sync: false`) and shared `CORS_ORIGINS` covering both static frontends.

2. **Server Free-Tier Hardening:**
   - Shared `getAllowedOrigins()` helper in `server/configs/cors.js` used by both Express (`server/app.js`) and Socket.io (`server/lib/socket.js`) with whitespace trimming.
   - Safe MongoDB URI connection in `server/lib/mongoClient.js` passing `{ dbName: process.env.MONGO_DB_NAME }` instead of concatenating `/${MONGO_DB_NAME}` (which breaks Atlas query strings like `?retryWrites=true`).
   - Lazy/safe initialization for `prisma.js`, `razorpay.js`, `groq.js`, `payment.controller.js`, `rateLimiter.middleware.js`, `queue.js`, and `queueEvents.js` so importing `app.js` in unit tests or without optional credentials does not crash at module load time, while failing clearly in production if a required endpoint is invoked without credentials.
   - Refactored `server/services/worker.js` exposing `startAIWorker()` and `stopAIWorker()`, invoked in `server/index.js` only when `RUN_EMBEDDED_WORKER=true`, and cleanly torn down during graceful `SIGTERM`/`SIGINT` shutdown.

3. **Client & Landing Fixes:**
   - `landing/next.config.mjs`: Keep `output: "export"` + `trailingSlash: true`; remove unused `async headers()` warning if incompatible or keep clean static export. Use `NEXT_PUBLIC_APP_URL` fallback to `https://app-studeq.onrender.com` for app CTAs.
   - `client/vite.config.js`: Set `visualizer({ open: false })` so CI and Render builds never attempt to launch a browser.
   - `client/src/App.jsx`: Add `<Route path="/" element={<Navigate to="/login" replace />} />` so opening `app-studeq.onrender.com/` directly does not render a blank route.
   - `client/.gitignore`: Stop ignoring `src/test` so Vitest test files are committed and run in CI.

4. **Verification, Testing & CI:**
   - `landing`: Static export smoke test verifying `out/index.html`, key public routes, `robots.txt`, `sitemap.xml`, and app CTA hrefs.
   - `client`: Vitest (`client/src/test/setup.js`) covering `apiFetch` (`VITE_API_URL`, `credentials: "include"`, 401 callback), `App` root `/` redirect, `AuthLayout` links, and `ProtectedRoute` behavior.
   - `server`: Jest + Supertest (`server/tests/jest.config.js`) covering `/api/health`, `/api/health/detailed` (mocked DBs), CORS origin matching for both Render static URLs, 404 JSON response, `mongoClient` URI/dbName connection options, and `RUN_EMBEDDED_WORKER` lifecycle.
   - `.github/workflows/ci.yml`: Runs lint, build, and tests across `landing`, `client`, and `server` on push/PR to `main` and `devmode`.
   - `.github/workflows/keep-render-awake.yml`: Updated to gently ping `https://studeq-api.onrender.com/api/health` (instead of the static site) with non-failing curl so API cold starts are minimized without spamming failed CI runs.
   - `.circleci/config.yml` & `docker-compose.yml` & root `.gitignore` updated to match `landing/`, `client/`, `server/`.
