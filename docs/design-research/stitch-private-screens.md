# StudeQ Private Workspace UI Screens — Google Stitch Registry (All 8 Batches)

- **Stitch Project ID:** `projects/16176143472206648730` (`StudeQ - Private Workspace (Academic Violet Studio)`)
- **Design System Asset:** `assets/98ef9ef1c6d645419c5ef8e4d51fe655` (built from [DESIGN.md](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/DESIGN.md))
- **Total Screens:** `50` synchronized pairs (`25 DESKTOP` at `2560px` + `25 MOBILE` at `780px` @ 2x / `390px` viewport)
- **Feature Spec Reference:** [studeq-private-powerhouse-features.md](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/studeq-private-powerhouse-features.md)

## Synchronized Navigation & Chrome Contract (`APP_SHELL_V1`)

- **Desktop App Shell:** `240px` collapsible left sidebar (`BrandLogo`, single `+ New Session` primary CTA, Course switcher, 9 navigation items: `Dashboard`, `Notes & Maps`, `Quizzes`, `Flashcards [12 due]`, `RAG Notebook`, `Audio Podcasts`, `Study Rooms`, `Timetable`, `Exam Plan & Tasks`, bottom Free Tier meter + Kanchan profile), sticky `56px` utility top bar (`Breadcrumb`, `⌘K Search`, `25m Focus`, `7d Streak`, Notifications, `KN`), and synced mini app footer (`StudeQ Workspace · © 2026 StudeQ Inc.` + `Help & Shortcuts · Privacy Policy · Terms · Upgrade Plan`). Exception: `7B-D Live Multiplayer Quiz Battle` keeps a distraction-free full-screen battle arena header.
- **Mobile App Shell (`390px` viewport):** Sticky `56px` top header (`Hamburger + StudeQ BrandLogo`, `25m`, `⌘K`, `+`), compact synced mini-footer (`StudeQ Workspace · © 2026 StudeQ Inc. · Help · Privacy · Terms · Upgrade`) padded cleanly above the fixed `60px` 5-tab bottom navigation bar (`Home | Notes | Quiz | Cards | RAG`). Exception: `1A-M Onboarding` uses a full-bleed guided wizard with sticky `Back` / `Continue` bottom action bar.
- **Verified Visual Spot-Checks:** [private-dashboard-desktop.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/stitch-screens/private-dashboard-desktop.png), [private-dashboard-mobile.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/stitch-screens/private-dashboard-mobile.png), [private-motion-loader-desktop.png](file:///Users/kanchannath/Coding/StudeQ-App/docs/design-research/stitch-screens/private-motion-loader-desktop.png).

## Batch 1: Onboarding, Dashboard & Universal Capture

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **1A** | `/onboarding` (Onboarding Wizard) | First Login -> Finish Setup -> 1B Dashboard | `493f68aa0ace48498c3a416d02f4da7a` | `projects/16176143472206648730/files/7c1900c930984cc2bd8fb0cf27185f0d` | `5e0e94e6fb6648a1bfd96a6148ea8dab` | `projects/16176143472206648730/files/5aa4ff74d54c44f2a5d452b0849baa7a` |
| **1B** | `/dashboard` (Command Dashboard) | + New Session / Search -> 1C; Start Review -> 4C; Format tabs -> 2A/3A/5A | `6f857e5230d346dd8a2d7b0111358129` | `projects/16176143472206648730/files/f26ebddabc6640eb83454137dcae2685` | `383c1f7eb28048d0b290dac2cbc49aff` | `projects/16176143472206648730/files/c828c2304e88443ca6cba4d64b201801` |
| **1C** | `/capture / ⌘K` (Universal Capture & ⌘K Palette) | Synthesize CTA -> 8A Motion Loader; Jump to Item -> 2B/3B/5B | `6514397f67824152a110b9bac8c327fc` | `projects/16176143472206648730/files/685461de291e4ee89e095f3ce3b4253a` | `e37987733d9d4321bd0f6ca84998dd23` | `projects/16176143472206648730/files/14230ab29e32450b9426e1d9087b43fc` |

## Batch 2: Notes Directory, Cornell/Bionic Studio & Mind Maps

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **2A** | `/notes` (Notes & Knowledge Directory) | Open Note -> 2B; View Mind Map -> 2C; + New -> 1C | `5509ec6f11bd4e6d845c70eea0e3a6f0` | `projects/16176143472206648730/files/fc87508f4e704062b062899e5a4d9e1c` | `2c46515616d74940a85f52474d673926` | `projects/16176143472206648730/files/3a190e9931b947af8022dcb04feb20c1` |
| **2B** | `/notes/:id` (Active Note Studio (Cornell / Outline / Bionic)) | Tab Switch (Cornell/Outline/Bionic); Convert to Quiz -> 5A; Mind Map -> 2C | `4af5db7218bd423ba6ca8eafd0eddcd9` | `projects/16176143472206648730/files/36fcf7ea217c4ce4b37ae9fc47274cc9` | `961a2bd56700485bb8dd367a03921889` | `projects/16176143472206648730/files/0696e6029100490bb3b3caa79ca2e1f0` |
| **2C** | `/notes/:id/mindmap` (Interactive Concept Mind Map Canvas) | Tap Node -> Node Concept Drawer -> Jump to Source Note 2B | `23420055078f4a5b8125894d9c76b84e` | `projects/16176143472206648730/files/270269f5915b4a22bd2d40b057847e44` | `797c76d01eba4d36a7529cf74cafaf42` | `projects/16176143472206648730/files/f33e37f5f34b4ac1bb9762e8d8689193` |

## Batch 3: Cited RAG Notebooks & Dual-Host AI Podcasts

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **3A** | `/rag` (RAG Notebook Directory) | Open Notebook -> 3B; + Upload Source -> 1C | `f5a110eec6bc468c89d5086cecca48f7` | `projects/16176143472206648730/files/b2e5424550b94364b743730d56644217` | `7852f6a4f5284fd4ada100194b8d96de` | `projects/16176143472206648730/files/406fdb793fb84d4a88ab01b2a9c3a2ba` |
| **3B** | `/rag/:id` (Split-Screen Cited RAG Studio) | Tap [p.14] Citation Chip -> Scroll PDF Page; Generate Podcast -> 3C | `8c3ad34a4a6c4b83b26268cb893fab31` | `projects/16176143472206648730/files/6a640ef4b7f64a88a493c5f4b614c4e4` | `d1fb3a55cb924d0e85f5aaa8b8a369a9` | `projects/16176143472206648730/files/76db3d27542b4fb880f8a86fdba9b5e2` |
| **3C** | `/podcasts/:id` (Dual-Host AI Study Podcast Studio) | Interactive Interrupt Mic / Jump to [mm:ss] Script -> Grounded RAG 3B | `5407985b9d704ab3a5e884a7de7ff98a` | `projects/16176143472206648730/files/e94dea5acd0c482a89cc3e343d88a8a1` | `d5ecb70e54f04eb680df89836a02b47a` | `projects/16176143472206648730/files/6242d65aecbd4bbf94b276dea2f9f3ca` |

## Batch 4: FSRS Flashcards, Creation & Image Occlusion

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **4A** | `/flashcards` (FSRS Due Queue & Decks Hub) | Study Due Queue -> 4C; + Create Deck -> 4B; Occlusion -> 4D | `c5222d6c5e074d339452c8f6afcaebf6` | `projects/16176143472206648730/files/4a3d6eb1262844249de3144258d840fb` | `82acc37bfe4f459fa23ffbe23d58f4f1` | `projects/16176143472206648730/files/23f5875914f0466b875aa24cec470ffb` |
| **4B** | `/flashcards/new` (Flashcard Creation Studio (Cloze / AI Extract / Manual)) | Cloze Bracket Tool / Save Deck -> 4A / Test Now -> 4C | `1eea33a1312f4685a3c1354ed678e1cc` | `projects/16176143472206648730/files/67a90c9f997f45bcb6f9600eba3a01e9` | `5eebf50e8f354e6db09bb4e4542645f4` | `projects/16176143472206648730/files/d6f128589e074279abf85a37f182f215` |
| **4C** | `/flashcards/:id/study` (Distraction-Free FSRS Card Runner) | Tap Reveal -> Grade Again/Hard/Good/Easy -> Next Card or Finish | `c0133f7e58094852844134f1ec03a312` | `projects/16176143472206648730/files/50c00a9b52fd492c9e93f289ee620cdc` | `ca68291040e143ccb7d693d632f0de87` | `projects/16176143472206648730/files/7e360df965894529bec609bc920dc28c` |
| **4D** | `/flashcards/occlusion` (Image Occlusion Anatomy/Diagram Mask Editor) | Draw/Select Box -> Generate Occluded Cards -> 4C | `42f8387705984930bf0fe8d137162cf8` | `projects/16176143472206648730/files/6334fea96e324094b2b52453f826ea0b` | `e68e1248017542d5b7a8f9ca31d0a1a8` | `projects/16176143472206648730/files/91a2171f613c49ee9ede5737dc7c13d1` |

## Batch 5: Adaptive Quizzes, Timed Simulator & Remediation

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **5A** | `/quizzes/new` (Adaptive Quiz Configurator) | Bloom Taxonomy + Exam Mode -> Launch Quiz -> 8A -> 5B | `3cf1a3925b4c4711a1349615d9bf6a01` | `projects/16176143472206648730/files/ac21c59c7c5d485fb5a040685874a761` | `b51aec3f58154a88b38d1b97a7522ba8` | `projects/16176143472206648730/files/5514c50405be4587b51c87fc585d6739` |
| **5B** | `/quizzes/:id/run` (Timed Exam Simulator & Rationale View) | Select Option / Submit Answer -> Live Confidence & Rationale -> 5C | `c3269ab4d278443790b3bcd8a13d067f` | `projects/16176143472206648730/files/40bce73fc4a242d5b4408d9571e9b4a0` | `73b631e02a06474dad5c4a822e1a0b1d` | `projects/16176143472206648730/files/0a0e2d54ea184ea5b072863eb40d102a` |
| **5C** | `/quizzes/:id/results` (Quiz Diagnostics & Weakness Remediation Hub) | Drill Weak Topics -> Filtered Flashcards 4C / Retake Missed -> 5B | `240f9054eb4a4dd7a0a6cf5f0cb520f5` | `projects/16176143472206648730/files/dc9817822fac4adeae56785a81a66b6b` | `e33caf7820a9446e8ff4b858eb35cde3` | `projects/16176143472206648730/files/be8be91949b34d31a993285f4fc4da23` |

## Batch 6: Timetable, AI Exam Plans & Analytics

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **6A** | `/timetable` (Study Timetable & .ics Calendar Hub) | Export .ics / Drag-Drop Session / Start Focus -> 25m Timer | `08f85e7ce4d545f5887c906930944900` | `projects/16176143472206648730/files/65a49cf29f17454799928e1aae4a4ff4` | `c3d27858d8324dcf84c4afeb40629fcc` | `projects/16176143472206648730/files/299edaf52b4b40688bdc581a991d1c46` |
| **6B** | `/exam-plan` (AI Exam Plan Generator & Syllabus Assignments) | Set Exam Date + Readiness -> Generate Day Plan -> Sync 6A | `3756a7a552724be6b9b8dd68b520bff4` | `projects/16176143472206648730/files/d15f4550c044473ebcfb3f868191ddb5` | `65af511592a74b31b08fd21a6843649e` | `projects/16176143472206648730/files/aae6e3b9a8fc4453990ba0e08e8f2c69` |
| **6C** | `/analytics` (Mastery Analytics & Academic Citation Search) | Topic Mastery Heatmap / DOI Search -> Pin to RAG Notebook 3B | `05b4ede9b4e44496bb4e348f918ff5ef` | `projects/16176143472206648730/files/29f453f68f494e7a9a7297a6903ff564` | `3cb67d01b5d74a6d905195b9f8e6bba6` | `projects/16176143472206648730/files/62f6a94deca24427aa9c360922e0718e` |

## Batch 7: Collaborative Rooms, Live Quiz Battles & Billing

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **7A** | `/rooms/:id` (Collaborative Study Room (Shared Timer & Deck Sync)) | Copy Invite / Shared 25m Pomodoro / Launch Quiz Battle -> 7B | `bc24e144c0f84b7bb0dc43a639eb22e7` | `projects/16176143472206648730/files/66087d885f524ffeb03bae0655d744a6` | `430cc448cadc4a3aa4c6bf8f740f7af3` | `projects/16176143472206648730/files/7b00f0cde43e4ff4ba7f1004d932f531` |
| **7B** | `/rooms/:id/battle` (Live Multiplayer Quiz Battle Arena) | Live Podium + Countdown + Answer Streak -> Results Summary | `e72f54d852c84a06a60d96845f538fc9` | `projects/16176143472206648730/files/a353ffb8ecc141ffaec35084b79f6762` | `2047ebd3ec8a4b13a4ad638373f9d1c3` | `projects/16176143472206648730/files/d26ed566e12b4bd892e4ba220fdcdcc1` |
| **7C** | `/settings/billing` (Subscription, Quota Meter & Account Settings) | Razorpay INR/USD Tier Toggle / Upgrade -> 8B Paywall Checkout | `da536c14b73d42f8a10efb531dfa0b97` | `projects/16176143472206648730/files/1d13b7aaeac14a8688ffbe89e21747dd` | `43e9aa4694a5420d92fd00cb3d393bf2` | `projects/16176143472206648730/files/e452448c2b2e4a89910bd3eacf6b71c6` |

## Batch 8: Motion-Graphic AI Loader, Paywall & Resilient Errors

| Code | Route / State | Interactive Transition Flow | Desktop Screen ID (`2560px`) | Desktop HTML Resource | Mobile Screen ID (`780px`) | Mobile HTML Resource |
|---|---|---|---|---|---|---|
| **8A** | `State: Loading` (Motion-Graphic AI Synthesis Loading Pipeline) | CSS Keyframe / SVG Orbital Ring + 4-Stage Pipeline + Shimmer Cards -> Target Workspace | `94dff3beffa74dc6a6c4963a821f438b` | `projects/16176143472206648730/files/a594e4043c7c4eb4b835a28dba7eeb1f` | `dc358d3cadf1423f9e2fed54bcf6616a` | `projects/16176143472206648730/files/d8e449e4f9c442d28ce214cd72df925b` |
| **8B** | `State: Paywall (402)` (Quota Reached & Instant Razorpay Paywall) | Feature Lock Preview -> Apply Coupon / Instant Checkout -> Unlocked | `a41c0e110938428087b20ada45e78cbc` | `projects/16176143472206648730/files/9e2493d395ae4e958bc38db89aa6232b` | `55401a0fd00c4e8486b5c471fb79df99` | `projects/16176143472206648730/files/2d6b19c25ac64035b4e7ef21dc4ca06d` |
| **8C** | `State: Error / Offline` (Resilient Error, Offline Cache & File Recovery) | 404 / OCR Failed / 429 Cooldown / Offline Queue -> Retry / Safe Redirect | `4110ddd476cb4c2ba47014252706c102` | `projects/16176143472206648730/files/66d69281b97040cf9872ad0c304606d4` | `5e546a49830747f48a503ba3a011564f` | `projects/16176143472206648730/files/a8dd2e0174b745d992e671d0001955ca` |

## Synchronization & Verification Log

- **Desktop Screens Registered:** `25` (`1A-D` .. `8C-D`)
- **Mobile Screens Registered:** `25` (`1A-M` .. `8C-M`)
- **Audit & Sync Edits Applied:** Audited cross-batch Stitch HTML downloads (`1A`, `1B`, `3B`, `5B`, `7A`, `7C`, `8A`, `8B`, `8C`); standardized Desktop sidebar CTA (`+ New Session`, fixing duplicate `+ +`), Desktop footer (`© 2026 StudeQ Inc.` + `Help & Shortcuts · Privacy Policy · Terms · Upgrade Plan`), and Mobile compact mini-footer above the fixed 5-tab bottom bar across all app-shell screens via `StitchMCP: edit_screens`.
- **Motion & Error State Coverage:** Batch 8 covers CSS/SVG animated multi-stage AI loading (`8A-D` verified `@keyframes`, `8A-M` verified Tailwind/SVG motion utilities), Razorpay paywall modal/bottom sheet (`8B-D/8B-M`), and HTTP 404/429/OCR/Offline recovery (`8C-D/8C-M`).
