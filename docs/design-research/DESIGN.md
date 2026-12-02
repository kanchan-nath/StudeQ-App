# StudeQ Design System — Academic Violet Studio

## 1. Visual Philosophy & Aesthetic
StudeQ combines editorial academic clarity with tactile, student-friendly interactivity—synthesized from top AI study platforms (Mindgrasp, Turbolearn, RemNote, Scholarly, StudyFetch).
- **Mode:** Light-first warm paper canvas with soft lavender hero atmosphere.
- **Voice:** Clear, trustworthy, focused on retention and source-cited accuracy (no hypey countdown bars, no cluttered neon dark backgrounds on public pages).

## 2. Color Tokens
- **Canvas Background (`--bg-canvas`):** `#fbfaf6` (Warm Paper)
- **Hero Wash Gradient:** `radial-gradient(ellipse at top, #efe9fd 0%, #fbfaf6 65%)`
- **Primary Card Surface (`--bg-surface`):** `#ffffff`
- **Secondary Surface (`--bg-surface-muted`):** `#f3efe6` (warm stone for secondary buttons, tabs, and input areas)
- **Lavender Tint (`--bg-lavender-tint`):** `#efe9fd` (pills, active badges, subtle feature highlights)
- **Butter Marker Highlight (`--bg-butter`):** `#fff4cb` (inline text marker highlight for key phrases)
- **Primary Ink (`--ink-heading`):** `#1c1926`
- **Body Ink (`--ink-body`):** `#3e3a47`
- **Muted Ink (`--ink-muted`):** `#726c7d`
- **Primary Brand Violet (`--brand-violet`):** `#7c3aed` (hover `#6d28d9`)
- **Tactile CTA Shadow Edge (`--brand-violet-edge`):** `#5b21b6` (`box-shadow: 0 3px 0 #5b21b6`)
- **Borders:** `--border-subtle: #e9e4d9`, `--border-strong: #d9d2c2`, `--border-lavender: #d9ccf8`
- **Format / Feature Accents:**
  - Notes / Docs: `#3b82f6` (Cobalt Blue on `#eff6ff`)
  - Flashcards / Memory: `#7c3aed` (Violet on `#efe9fd`)
  - Quizzes / Testing: `#10b981` (Emerald on `#ecfdf5`)
  - Notebook / PDF RAG: `#f59e0b` (Amber on `#fffbeb`)

## 3. Typography
- **Display Font (`h1`, `h2`):** `Besley`, serif (`600` weight on H1 `clamp(2.5rem, 5vw, 4.25rem)`, `line-height: 1.1`, `letter-spacing: -0.02em`), with italic `#7c3aed` emphasis for key emotional words.
- **UI & Body Font:** `Inter`, system-ui, sans-serif (`16px` body `line-height: 1.6`; `14px` weight `500` for nav items, pills, and buttons).
- **Mono / Citation / Formula Font:** `JetBrains Mono`, monospace (page citations, timestamps, badge tags).

## 4. Layout, Spacing & Elevation
- **Container Max Width:** `1200px` centered (`24px` mobile / `40px` desktop horizontal padding).
- **Floating Pill Header:** Sticky floating bar (`max-width: 1140px`, `border-radius: 9999px`, `background: rgba(255,255,255,0.9)`, `backdrop-filter: blur(14px)`, `border: 1px solid #e9e4d9`). Left: `StudeQ` brand mark; Center: `Features` dropdown, `Pricing`, `Blog`, `About`; Right: `Log in` ghost link + `Start Free ->` violet CTA.
- **Border Radius:** `12px` (`rounded-xl`) for inputs & small cards; `16px–24px` for Bento cards & Workbench panels; `9999px` for pills & floating nav.
- **Cards:** `#ffffff` surface, `1px solid #e9e4d9` hairline border, soft ambient shadow `0 10px 30px -10px rgba(28, 25, 38, 0.06)`.

## 5. Core Public UI Patterns
1. **Interactive Hero Study Workbench:** Directly under H1, an interactive two-pane preview card with input format chips (`PDF`, `Image`, `Notes`, `Web Link`) and 5 output tabs (`AI Notes`, `Flashcards`, `Smart Quiz`, `Cited Notebook`, `AI Tutor`) + primary `"Start Free Study Session ->"` CTA.
2. **Bento Feature Grid & Cognitive Science Strip:** 4-pillar learning science section (`Active Recall`, `Spaced Repetition`, `Source-Cited RAG`, `Practice Testing`) + asymmetric Bento showcase.
3. **Transparent Pricing Matrix:** Monthly / Yearly (`Save 20%`) toggle + USD / INR currency toggle across `Free ($0)`, `Pro ($9/mo, Most Popular)`, and `Premium ($19/mo)` + feature comparison table + FAQ.
4. **SEO-First Multi-Column Footer:** 4 organized columns (`Features`, `Study Tools`, `Resources`, `Company & Legal`) with zero dead links + structured breadcrumbs on all subpages.
