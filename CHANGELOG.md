# Changelog

All notable changes to **StudeQ** are documented in this file.
Versioning follows [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`), synchronized across `package.json`, `client/package.json`, `server/package.json`, and displayed subtly in the private workspace footer (`vX.Y.Z`).

## [2.9.2] - 2027-01-01
### Added
- Added **TinyLaunch** (`tinylaunch-launching-soon`, `width=202`, dofollow `rel="noopener"`) badge to `LAUNCH_BADGES` in `landing/src/data/site.js` and updated `landing/tests/launch-badges.test.mjs`.

## [2.9.1] - 2027-01-01
### Added
- Reusable `LaunchBadges` component and `LAUNCH_BADGES` registry (`landing/src/data/site.js`, `landing/src/components/LaunchBadges.jsx`, `landing/src/components/LaunchBadges.module.css`) rendered in `PublicFooter.jsx` across the homepage and all public pages, keeping future platform badge additions config-driven.
- Added Fazier **Launched** (`width=120`) and **Featured** (`width=250`) side-by-side dofollow backlink badges pointing to `https://fazier.com/launches/studeq.onrender.com`, covered by `landing/tests/launch-badges.test.mjs`.

## [2.9.0] - 2026-12-31
### Added
- Manual Cornell note creator and editor (`/notes/new` and `/notes/:id/edit`) wired to `createManualNote` (`POST /api/notes`) and `updateNote` (`PATCH /api/notes/:id`), automatically recording version history snapshots on edit.
- Public read-only note sharing route `/shared/notes/:token` backed by unauthenticated `GET /api/notes/shared/:token` returning sanitized public note fields only (`SharedPublicNoteViewer` + `fetchSharedNote`).
- Dedicated `notesStateAndApi.test.jsx` Vitest suite, `notesBatch1.test.js` Jest+Supertest suite, and Desktop (`notes-desktop.spec.js`) + Mobile (`notes-mobile.spec.js`) Playwright E2E suites.

### Fixed
- Notes & Folders state sync (`WorkspaceProvider.jsx`, `workspaceApi.js`): unwrapped `GET /api/folders` `{ folders, counts }` and `POST`/`PATCH` `{ folder }` responses, fixed `restoreNoteVersion` to resolve `versionId` UUIDs instead of array indices, enforced `localOnly` trial isolation across Notes/Synthesis/Quiz/Deck flows, fixed initial hydration race merging concurrent local mutations, and skipped unauthenticated `/api/auth/me` on `/shared/` routes (`UserProvider.jsx`).
- Notes Studio UI & WCAG 2.2 AA (`NotesStudioPage.jsx`, `NoteActionMenu.jsx`, `FolderSidebarStrip.jsx`, `CuratedCatalogPanel.jsx`, `SlideDeckStudioPanel.jsx`, `AppShell.jsx`, `global.css`): fixed Curated Note Pack cloning (`cloneCuratedPack` -> Note instead of Deck), Bionic Reading KaTeX math (`transformToBionicSegments`), dynamic Mind Map SVG layout/wrap/zoom, mobile `NoteActionMenu` bottom sheet, `FolderSidebarStrip` touch targets, `AppShell` 320px header, `:focus-visible` outlines, and `scroll-padding`.
- Backend Notes, Mind Map & DB hardening (`batch2.validator.js`, `notes.controller.js`, `noteService.js`, `folderService.js`, `aiStudio.route.js`, `prisma.js`, `health.controller.js`, `redisClient.js`, `rateLimiter.middleware.js`): removed `.partial()` defaults wiping omitted fields on `PATCH /api/notes/:id`, refunded credits on invalid IDs or empty LLM mind maps, validated `POST /api/ai/slide-deck`, bumped Postgres connection timeout to 15s, and deduped Redis `lazyConnect` handshake.

## [2.8.2] - 2026-12-27
### Fixed
- Persistent 90-day sessions across tabs and popups: added `maxAge` to `accessToken` (1d) and `refreshToken` (90d) cookies in `server/controllers/auth.controller.js`, updated default token lifetimes in `server/helpers/generateToken.js` and `render.yaml`, and returned `refreshToken` in login/refresh payloads for cross-site browser compatibility.
- Stored `studeq_access_token` and `studeq_refresh_token` in `localStorage` (`client/src/lib/api.js`, `Login.jsx`, `firebase.js`) with silent refresh body fallback so new tabs/popups opened from ChatGPT or Claude stay signed in even when browsers block third-party cookies.
- Updated `ProtectedRoute.jsx` to preserve `/oauth/consent?...` (and all protected routes) across `/login` redirects, and `UserProvider.jsx` to hydrate existing stored sessions automatically.
- Matched MCP OAuth refresh token lifetime to 90 days (auto-rotating on each use) in `server/services/mcpAuthService.js`.

## [2.8.1] - 2026-12-27
### Fixed
- `client/src/lib/mcpApi.js`: parsed `Response.json()` and checked `res.ok` across all MCP token and OAuth consent API helpers instead of returning raw `Response` objects.
- `client/src/components/settings/McpIntegrationsSection.jsx`: resolved fallback MCP Server URL via `resolveApiUrl()` instead of `window.location.origin` (the static SPA host).
- `server/configs/env.js` and `render.yaml`: configured `PUBLIC_API_URL` and `PUBLIC_APP_URL` with safe production fallback so `/oauth/authorize` redirects to the live StudeQ consent screen instead of `localhost:5173`.
- `server/app.js` and `server/routes/mcpWellKnown.route.js`: enabled public CORS on `/.well-known/*`, added `/.well-known/openid-configuration` discovery alias, and allowed ChatGPT/Claude origins on `/mcp` and `/oauth`.

## [2.8.0] - 2026-12-27
### Added
- Remote MCP Server (`/mcp`, Streamable HTTP via `@modelcontextprotocol/sdk`) allowing ChatGPT, Claude, Cursor, and CLI agents to save AI-generated answers directly into StudeQ Notes & Folders with 0 credits charged (`list_folders_and_courses`, `create_folder`, `save_note`, `list_recent_notes`) with Anthropic/OpenAI directory-compliant tool annotations.
- Dual MCP authentication: OAuth 2.1 + PKCE (`S256`) with RFC 9728 Protected Resource Metadata, RFC 8414 Authorization Server Metadata, RFC 7591 Dynamic Client Registration (`/oauth/register`), RFC 9207 `iss` responses, refresh token rotation, and `/.well-known/openai-apps-challenge` domain verification, plus SHA-256 hashed Personal API Tokens (`sq_mcp_...`).
- New Prisma models (`McpApiToken`, `OAuthClient`, `OAuthAuthorizationCode`, `OAuthRefreshToken`) and `Note` model `"MCP"` sourceType + `mcpMeta` provenance tracking.
- New **AI Connectors (MCP)** tab in Settings (`McpIntegrationsSection.jsx`) with one-time Personal API Token reveal, copy-ready Claude/ChatGPT/Cursor setup guides, and `/oauth/consent` approval screen (`OAuthConsentPage.jsx`).

### Fixed
- Removed stray merge conflict marker in `SettingsHubPage.jsx`.

## [2.7.0] - 2026-12-24
### Added
- Full-stack PostHog product analytics (`posthog-js` in `client/`, `posthog-node` adapter in `server/adapters/analytics/posthogAdapter.js`) with strict Session Replay privacy masking (`maskAllInputs: true`, `maskTextSelector: "*"`).
- Automatic React Router SPA route tracking (`AnalyticsTracker.jsx`) and non-PII `user_id` synchronization to both PostHog and GA4 (`G-EPFWDB8HYE`) on login and logout (`client/src/lib/analytics.js`, `client/src/lib/logout.js`).
- Ad-blocker-proof server-side PostHog events (`user_registered`, `user_logged_in`, `checkout_order_created`, `payment_succeeded`, `quiz_generated`, `quiz_completed`, `note_created`, `mindmap_generated`) with graceful flush on server shutdown (`server/index.js`).
- Render environment variable declarations (`VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `POSTHOG_API_KEY`, `POSTHOG_HOST`) in `render.yaml`.

## [2.6.1] - 2026-12-23
### Added
- Subtle footer version tag (`v2.6.1`) across all StudeQ private workspace pages (`AppShell.jsx` + `client/src/lib/appVersion.js`).
- `CHANGELOG.md` and synchronized SemVer versioning rule across root, client, and server packages.

### Fixed
- Active `NavLink` white-text contrast in Tailwind v4 (`client/src/pages/styles/global.css`).
- Separate Command Search (`⌘K`) vs. Quick Capture modal modes (`WorkspaceProvider.jsx`, `StateOverlays.jsx`, `AppShell.jsx`).
- Responsive header, sidebar, mobile safe-area bottom nav, Billing Cycle / promo code feedback, Quiz marking scheme wrapping, `+ Add Task`, and `Back to Dashboard` layouts.
- Non-blocking registration OTP request (`Register.jsx`).
- Settings route aliases (`security`, `notifications`) and active tab auto-scroll (`SettingsHubPage.jsx`).
- Singular/plural grammar across Dashboard and Flashcards (`1 card`, `1 day`).
- Explicit Socket.IO `websocket` + `polling` transports on client and server.
- Landing hero pill wrap and free-tier credit copy alignment (`15 daily free AI credits + 50 welcome bonus`).

## [2.6.0] - 2026-12-20
### Added
- US-targeted organic SEO pipeline v2, Google Search site name signals, and Quick AI Study bar across blog guides (PRs #301–#302).

## [2.5.0] - 2026-12-16
### Added
- Dual-gateway billing system: Razorpay INR (+18% GST) with receipts and PayPal USD flow (PR #300).

## [2.4.0] - 2026-12-14
### Added
- Unified Brand Logo system, Settings Hub, Timetable Studio, AI Credits ledger, and two-sided Referrals (PR #299).

## [2.3.0] - 2026-12-12
### Added
- FSRS Flashcards Studio, Source-Cited RAG Notebooks, Audio Podcasts, Collaborative Study Rooms, and Live Quiz Battle (PR #298).

## [2.2.0] - 2026-12-10
### Added
- Real-time Notification Center and Adaptive Quizzes Studio with timed simulator & remediation (PR #297).

## [2.1.0] - 2026-12-08
### Added
- Dedicated PDF drag-and-drop synthesis pipeline and all 6 capture sources: PDF, Photo OCR, YouTube, Audio Rec, Paste, and Topic (PRs #292, #295).

## [2.0.0] - 2026-12-01
### Changed
- Full Academic Violet Studio workspace redesign (Batches 1–8, credit-based AI architecture).

## [1.0.0] - 2026-10-01
### Added
- Initial production release of StudeQ full-stack AI study platform.

## [0.1.0] - 2026-08-01
### Added
- Early prototype (`v0.1`).
