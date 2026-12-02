# StudeQ v2 Server Architecture & Implementation Roadmap

**Author Style Profile:** [kanchan-backend-style](file:///Users/kanchannath/.gemini/config/skills/kanchan-backend-style/SKILL.md) (Pure Node.js 22 ESM `.js`, `asyncHandler`, `ApiResponse` / `ApiError`, Zod `safeParse`, lazy singletons, non-fatal Redis & telemetry side effects, Jest 30 ESM + Supertest + DI).  
**Target UI Coverage:** All 50 private screens (`Batches 1–8`) synced across Desktop & Mobile.  
**Build Approach:** Clean ground-up rebuild (`server/`) modularized via **Provider Adapters** so no npm package break or free-tier migration ever requires rewriting business logic.

---

## 1. Senior Architectural Recommendations (Decisions on Open Questions)

### 1.1 Dual Database Decision (`Q3`): PostgreSQL (Supabase via Prisma) + MongoDB — *Or Pure PostgreSQL?*
**Senior Recommendation: Keep Dual-DB ONLY where each DB shines — OR use PostgreSQL (`pgvector` + `jsonb`) as Primary System of Record with Optional Document/Vector Adapter.**

Let's compare both honestly for scaling & free-tier safety:
| Concern | Option A: Pure PostgreSQL (Supabase + Prisma) | Option B: Hybrid PostgreSQL (Prisma) + MongoDB (Mongoose) *(Recommended if Mongo stays)* |
|---|---|---|
| **Vendor / Free-Tier Risk** | **Zero Mongo lock-in.** Postgres is ANSI SQL — move between Supabase, Neon, RDS, or local Postgres with zero code change via Prisma. | If MongoDB Atlas kills M0 free tier later, you must migrate or pay, though keeping queries behind `repositories/` makes migration easy. |
| **Data Modeling Fit** | `User`, `Course`, `QuotaLedger`, `Referral`, `StudyRoom`, `QuizBattle`, `Timetable`, `Subscription` fit relational ACID tables natively. Nested AI JSON (`MindMap`, `Quiz.questions`, `Note.sections`) works cleanly in `Json` (`jsonb`) columns with GIN indexes! | Mongoose excels at deeply evolving nested trees (`Note.sections`, `RagChatRoom.messages[]`, `Flashcard.cards[]`, `AIResponse` logs) without Prisma schema migrations on every AI prompt tweak. |
| **Final Verdict** | **Best Choice for Your Goal:** Store **all billing, daily credit ledger, referrals, courses, auth, streaks, study rooms, quiz battles, and timetable** in **PostgreSQL (Prisma)** so financial/quota invariants use **ACID SQL transactions**, AND store **AI-heavy variable artifacts (`Note`, `MindMap`, `Quiz`, `FlashcardDeck`, `Podcast`, `DocumentChunk`, `ChatTranscript`)** behind `repositories/` defaulting to **MongoDB** (with a swap-ready `Repository` interface so moving to Postgres `jsonb` later takes 1 folder change if Atlas ever changes free tier). |

### 1.2 Render `512MB` RAM Survival & Upgrade Strategy (`Q5`)
- **What to REMOVE / NEVER load inside Render Free Web Service (`512MB` RAM):**
  - Remove heavy in-process `@xenova/transformers` / `onnxruntime-node` (~1.2–1.5GB RAM spike on first embedding call -> guaranteed Render `512MB` OOM crash!).
  - Do NOT run heavy Chrome headless or ImageMagick multi-page bursts in the web request thread.
- **How to run cleanly under `512MB` RAM TODAY & scale to Render Pro LATER:**
  - **Embeddings (`EmbeddingAdapter`):** Call external free-tier embedding HTTP APIs (e.g., **HuggingFace Inference API `BAAI/bge-small-en-v1.5`**, **Nvidia NIM**, or **Google Gemini `text-embedding-004`**) in ~15MB RAM! When you upgrade to Render Pro (`4GB+` RAM), flip `EMBEDDING_PROVIDER=local-onnx` in `.env` — **zero business code changes**.
  - **Audio / Video / PDF (`StorageAdapter` & `Worker`):** Stream multipart uploads via temp cleanup + run heavy jobs (`PDF OCR`, `Whisper`, `Podcast TTS`) asynchronously inside BullMQ (`RUN_EMBEDDED_WORKER` on free tier with `concurrency: 1`, scaling cleanly to a dedicated Render Background Worker service with `concurrency: 5` on Render Pro).

### 1.3 Future-Proof Dependency Isolation & 5-Key LLM Rotation (`Q6`)
1. **Strict Adapter Pattern (`server/adapters/`):** Business services NEVER import `pdfjs-dist`, `tesseract.js`, `groq-sdk`, `@pinecone-database/pinecone`, `ioredis`, `bullmq`, `razorpay`, `nodemailer`, or `ics` directly! Every external package sits behind a single tiny adapter:
   - `adapters/llm/llmRouter.js` — Groq / Gemini / Nvidia key-pool router
   - `adapters/rag/vectorStore.js` — Pinecone / Qdrant / Mongo Hybrid fallback
   - `adapters/rag/embedder.js` — HF Inference / Nvidia NIM / Local BGE
   - `adapters/media/pdfParser.js` — `pdfjs-dist` today, swap to `unpdf`/`pdf-parse` anytime
   - `adapters/media/ocrEngine.js` — Vision LLM -> `tesseract.js` fallback
   - `adapters/media/youtubeTranscript.js` & `audioTts.js`
   - `adapters/billing/paymentGateway.js` — India Razorpay today + Stripe-ready interface
   - `adapters/cache/redisAdapter.js` & `adapters/mail/mailer.js`
2. **5+ API Key Rotation & Multi-Provider Failover Pool (`adapters/llm/llmRouter.js`):**
   - Reads `LLM_KEYS_GROQ=key1,key2,key3,key4,key5` (and optional `LLM_KEYS_GEMINI=...`, `LLM_KEYS_NVIDIA=...`) + maintains a **Redis cooldown hash** (`llm:cooldown:<provider>:<keyIndex>` with `EX <retryAfter>`):
     - Round-robin pointer stored in Redis (`INCR llm:rr:<provider>`) distributes load evenly across all healthy keys.
     - On `429 Rate Limit` or `401 / quota exhausted`: marks **only that key** in Redis cooldown (`60s` for `429`, `1h` for `401/daily cap`) and **transparently retries the next healthy key / fallback free model** (e.g. `llama-3.3-70b-versatile` -> `llama-3.1-8b-instant` -> Gemini Flash / Nvidia Llama) inside one request loop — **never fails while ANY key stays healthy!**

### 1.4 Production RAG Architecture (`Q7`) — Best-in-Class Inside Free Limits
How top study platforms (StudyFetch / NotebookLM / Penseum) achieve exact `[p. 14]` citations without hallucinations:
1. **Page-Aware Extraction (`pdfParser.js`):** Extract text **page by page (`[{ pageNumber: 1, text }, ...]`)**, never collapsing pages into one flat blob.
2. **Parent-Child Chunking (`chunkSize: 900 chars, overlap: 150`):** Every chunk carries `{ docId, userId, courseId, pageNumber, chunkIndex, text }`.
3. **Hybrid Retrieval (`vectorStore.js`):**
   - **Step A (Dense Semantic):** Query Pinecone (namespace `user_${userId}`, filter `{ docId }`) top-8 chunks.
   - **Step B (Keyword / BM25 Mongo Fallback):** Simultaneously score MongoDB `DocumentChunk` (`$text` / TF keyword overlap) top-5 chunks — guarantees technical acronyms (`SN2`, `DMSO`, `APC/C`, formulas) match accurately AND works cleanly if Pinecone is offline/disabled.
   - **Step C (Reciprocal Rank Fusion — RRF):** Merge semantic + keyword scores (`1 / (60 + rank)`), pick top 5 grounded chunks.
4. **Grounded Citation Output:** Instruct LLM via `<source page="14">` XML blocks to cite `[p. 14]` inline and **strictly return `"Not found in uploaded sources"`** if unsupported, cached in Redis (`rag:q:${docId}:${sha256(query+mode)}`, 24h TTL).

### 1.5 AI Audio Podcasts (`Q8`)
- `POST /api/podcasts/generate` creates a structured, citation-linked **Dual-Host Dialogue Script (`Maya` & `Leo`)** with `[mm:ss]` offsets via Groq, persisted in MongoDB `PodcastEpisode`.
- **Audio Synthesis (`audioTts.js`):** Plug-in TTS strategy supporting free **Microsoft Edge TTS (`msedge-tts` / REST)** or **OpenAI `tts-1`** (if key configured) storing short MP3 chunks, gracefully falling back to synchronized transcript + Web Speech playback when zero TTS keys exist.

### 1.6 Auth Roadmap (`Q2` — Deep Dive Planned Next)
- **Primary Identity Hub:** Verify Firebase ID Tokens via `firebase-admin` (`POST /api/auth/firebase-exchange`) supporting **Google OAuth**, **GitHub OAuth**, and **Firebase Email/Password**, linking `firebaseUid` -> Postgres `User`.
- **Manual Auth & Security Endpoints:** Keep manual `register` / `login` (`bcrypt` + normalized `email.toLowerCase().trim()`) + **`POST /api/auth/refresh-token`**, **`POST /api/auth/verify-otp`** (Redis `otp:verify:${email}`, 10m TTL, 5 attempts max), and **`POST /api/auth/forgot-password` / `reset-password`**. All paths converge on issuing StudeQ HTTP-only cookies (`accessToken`, `refreshToken`) so `verifyJWT` stays ultra-fast with Redis `user-cache:${userId}`.

### 1.7 Strict Daily Quota + Credit Economy + Referrals (`Q15`)
**Senior Recommendation: Combine a Free Daily Credit Allowance + Bonus Credit Wallet (`CreditLedger` in Postgres + Atomic Lua Cache in Redis)!**

Why this is **safer and better than rigid per-feature counters**:
1. **Simple, Unified Economy:** Every AI action costs explicit credits:
   - Generate Quiz = `2 credits`, Synthesize Note/MindMap = `2 credits`, Upload & Index PDF = `3 credits`, Podcast Episode = `4 credits`, RAG Query / Tutor Turn = `1 credit`.
   - **Free Tier:** **15 Daily Reset Credits** (renews automatically at `00:00 UTC` via date-partitioned Redis key `credits:daily:${userId}:${YYYY-MM-DD}` — zero midnight cron failures!) + **Permanent Bonus Wallet (`User.bonusCredits` in Postgres)**!
   - **Referral System:** New user signs up with `referralCode` -> **Inviter gets `+5 bonus credits` AND New User gets `+5 bonus credits`** recorded idempotently in a `CreditTransaction` audit table (anti-abuse: only unlocked after email/OTP verification!).
2. **Strict Unbreakable Atomic Gate (`requireCredits(cost)` middleware):**
   - Uses an **atomic Redis Lua check-and-deduct script** (`daily` consumed first, then `bonusCredits`; Pro/Premium tiers check higher caps or unlimited flag).
   - If insufficient balance -> **strict HTTP `402 Payment Required`** (`code: "QUOTA_EXCEEDED"`, returning `{ dailyRemaining, bonusCredits, upgradeUrl: "/settings/billing" }`) -> immediately pops the client `PaywallModal` (`8B`)!
   - If downstream AI fails (`5xx` / timeout) -> **automatic credit refund** (`refundCredits(userId, cost, txId)`).

### 1.8 India-First Razorpay & Geo-Restricted Checkout (`Q16`)
- Detect country via request geo/billing country code (`country === "IN"` or `X-Country-Code` header / user profile country, defaulting to `IN` locally).
- **India (`IN`) Checkout (`INR`):** Server-enforced INR catalog (`Free ₹0`, `Pro ₹399/mo` or `₹3,830/yr`, `Researcher ₹899/mo` or `₹8,630/yr`) + Coupon validation (`SCHOLAR20` = 20% off validated in DB/constants, never trusted from client!) -> Razorpay Order (`Math.round(totalInr * 100)` paise) + **mount `express.raw` BEFORE `express.json`** so Razorpay HMAC webhooks verify & enqueue `paymentQueue` reliably.
- **International (`country !== "IN"`):** Return HTTP `422` (`code: "REGION_UNSUPPORTED"`, message: `"International payments are launching soon in your country — India (INR) via Razorpay is currently active."`) behind `PaymentGatewayAdapter` so adding Stripe later requires zero frontend/order rewrites.

---

## 2. Proposed Clean Directory Structure (`server/`)

```text
server/
├── index.js                  # HTTP + Socket.IO boot, graceful shutdown, optional embedded worker
├── app.js                    # Webhook raw route BEFORE express.json(), helmet, CORS, versioned API mounts
├── configs/                  # env.js (validated Zod env), cors.js
├── constants/                # plans.constant.js (INR + coupons), credits.constant.js (costs), prompts/
├── prisma/schema.prisma      # Postgres: User, Course, CreditTransaction, Referral, StudyRoom, BattleScore
├── models/                   # MongoDB: Note, FlashcardDeck (FSRS + Cloze + Occlusion), Quiz, Document, DocumentChunk, RagChat, Podcast, TimetableEvent, ExamTask, DOIItem, Payment, AIUsageLog
├── adapters/                 # Swappable wrappers isolating npm libs & 5-key LLM pool
│   ├── llm/                  # llmRouter.js (5-key round-robin + cooldowns + JSON parser)
│   ├── rag/                  # vectorStore.js (Pinecone + Mongo BM25 RRF), embedder.js
│   ├── media/                # pdfParser.js (page-by-page), ocrEngine.js, youtubeTranscript.js, audioTts.js
│   ├── cache/                # redisAdapter.js (keys, Lua credit lock, pub/sub)
│   ├── billing/              # razorpayAdapter.js (India-only gate + webhook HMAC)
│   └── mail/                 # mailer.js (OTP & forgot password)
├── repositories/             # Data access layer abstracting Postgres & Mongo queries
├── services/                 # Pure engines: fsrsService.js, quizGrader.js, examPlanner.js, doiService.js, creditService.js, icsService.js, xpService.js
├── controllers/              # Clean asyncHandler + Zod + ApiResponse handlers mapped to Batch 1–8
├── routes/                   # Chained express.Router modules
├── validators/               # Strict Zod schemas (body, params, query)
├── middlewares/              # verifyJWT (+Firebase exchange helper), requireCredits(cost), rateLimiter (aiLimiter mounted!), multer
├── queues/ & workers/        # BullMQ async ingestion, AI synthesis, podcast & payment workers + Socket.IO progress emitter
└── tests/                    # Jest 30 ESM: unit/ (FSRS, credits, LLM rotator, RAG RRF), integration/ (Supertest + mongodb-memory-server), contracts/
```

---

## 3. Redis Keyspaces & Invalidation Matrix

| Purpose | Redis Key Pattern | TTL / Policy | Invalidated / Mutated By |
|---|---|---|---|
| **User Session Profile** | `user-cache:${userId}` | `USER_CACHE_TTL_SECONDS` (300s) | Login, Logout, Profile/Onboarding, Plan Upgrade, XP Grant |
| **Daily Credits Counter** | `credits:daily:${userId}:${YYYY-MM-DD}` | `86400s` (auto-resets daily!) | Atomic Lua `consume` / `refund` middleware |
| **Bonus Credits Cache** | `credits:bonus:${userId}` | `600s` | Referral unlock, admin grant, bonus spend |
| **LLM Key Cooldowns** | `llm:cooldown:${provider}:${idx}` & `llm:rr:${provider}` | `60s` (`429`) / `3600s` (`401`) | `llmRouter` on API key failure |
| **Dashboard Snapshot** | `dash:${userId}:${courseKey}` | `60s` | Any Note, Quiz, Deck, ExamTask, or XP mutation |
| **RAG Query Cache** | `rag:q:${docId}:${sha256(q+mode)}` | `86400s` | Document re-index or delete |
| **DOI Citation Cache** | `doi:q:${sha256(q)}` | `86400s` | Auto-expires |
| **OTP / Reset Tokens** | `auth:otp:${purpose}:${email}` & `auth:otp-tries:${email}` | `600s` | Verification / reset completion |
| **Study Room & Battle** | `room:${roomId}:presence`, `room:${roomId}:timer`, `battle:${roomId}:scores` | `14400s` | Socket.IO join/leave/timer/answer events |
| **Payment Webhook Lock** | `webhook:razorpay:${eventId}` | `86400s` `SET NX EX` | Webhook idempotency handler |
| **Rate Limiters** | `rl:general:`, `rl:auth:`, `rl:ai:` | Window-based | `express-rate-limit` + `rate-limit-redis` |

---

## 4. Phased Implementation & Testing Roadmap (Ready After Your Confirmation)

- **Phase 0 — Infra, Config & Adapter Foundation:** Zod-validated env config, clean `logger/`, `Async.js`, `asyncHandler.js`, Postgres Prisma schema migration (`User`, `Course`, `CreditTransaction`, `Referral`, `StudyRoom`, `QuizBattle`), `redisAdapter` + atomic Lua credit engine, `llmRouter` (5-key rotation pool + tests).
- **Phase 1 — Hybrid Auth (Firebase + Manual OTP/JWT/Reset) & Courses/Onboarding (`Batch 1`):** `firebase-admin` token verifier, manual email/bcrypt + `/refresh-token` + Redis OTP verification + password reset, Onboarding & Courses API, Unified Capture (`⌘K`) + BullMQ Motion Synthesis WebSocket stream (`8A`), Dashboard cached aggregation.
- **Phase 2 — Multi-Modal Ingestion, RAG & AI Podcasts (`Batches 2 & 3`):** Swappable `pdfParser` (page-by-page), OCR adapter, YouTube transcript adapter, Hybrid Pinecone + Mongo BM25 RRF RAG (`[p. N]` citations), Notes (Cornell/Outline/Bionic) + Mind Maps, Podcast Script + TTS adapter.
- **Phase 3 — Cognitive Mastery & Planning Engines (`Batches 4, 5 & 6`):** Full FSRS v4/v5 engine + Cloze/Image Occlusion/Anki `.csv`/`.apkg`, Bloom Adaptive Quizzes + weakness remediation loop, Weekly Timetable + `.ics` export + Cron, AI Exam Plan + Readiness score, Analytics + Crossref/OpenAlex DOI citation search.
- **Phase 4 — Realtime Collaboration, Credits/Referrals & India Billing (`Batches 7 & 8`):** Redis-backed Socket.IO Study Rooms (group Pomodoro, chat, Quiz Battle leaderboard), Strict Daily + Referral Credits (`402`), India-only Razorpay orders/coupons (`SCHOLAR20`)/raw-body webhooks + international `"coming soon"` gate.
- **Phase 5 — Full Jest Test Suite & Live Client Verification:** Comprehensive Jest unit + Supertest (`mongodb-memory-server` + DI mocks) suites across every endpoint/adapter + live end-to-end verification wiring [workspaceApi.js](file:///Users/kanchannath/Coding/StudeQ-App/client/src/lib/workspaceApi.js) to the running backend.
