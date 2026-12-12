---
name: studeq-frontend-theme
description: Mandatory frontend design system and Google Stitch template compliance skill for StudeQ-App (client/ and landing/). Enforces Academic Violet Studio tokens, typography, component patterns, and the ask-before-inventing rule when templates are missing.
---

# StudeQ Frontend Theme & Stitch Template Compliance

Load this skill before creating or editing ANY React/Next.js UI file in `client/` or `landing/`.

## 1. Saved Design Sources Inside Repo
All Google Stitch design decisions and theme tokens are stored locally in:
- `docs/design-research/DESIGN.md` — Academic Violet Studio color palette, typography, elevation, and spacing.
- `docs/design-research/stitch-private-screens.md` — 50 synchronized Desktop + Mobile private workspace screens (Batches 1–8).
- `docs/design-research/stitch-public-screens.md` — Public marketing & landing screen specs.
- `docs/design-research/stitch-screens/` — Visual PNG references (`private-dashboard-desktop.png`, `private-dashboard-mobile.png`, `private-motion-loader-desktop.png`, etc.).
- `client/src/index.css` — Live CSS variables and utility classes (`.card-paper`, `.btn-violet`, `.highlight-butter`, `.font-display-serif`, `.font-code-mono`, orbital animations).

## 2. Mandatory Token Checklist
- **Mode:** Light-first warm paper (`#fbfaf6`). Never introduce neon dark themes or off-brand gradients.
- **Surfaces:** `#ffffff` primary cards (`.card-paper`, `1px solid #e9e4d9`, `rounded-2xl`), `#f3efe6` muted controls, `#efe9fd` lavender pills/tints (`border-[#d9ccf8]`), `#fff4cb` butter highlights.
- **Primary CTA:** `.btn-violet` (`#7c3aed`, hover `#6d28d9`, `box-shadow: 0 3px 0 #5b21b6`).
- **Typography:** `Besley` serif headings (`.font-display-serif` with italic `#7c3aed` emphasis), `Inter` body, `JetBrains Mono` (`.font-code-mono`) for badges, citations, metrics, and progress percentages.
- **Semantic Accents:**
  - Notes: `#2563eb` on `#eff6ff`
  - Flashcards / AI: `#7c3aed` on `#efe9fd`
  - Success / Quizzes: `#059669` on `#ecfdf5`
  - Warning / RAG / Timer: `#d97706` on `#fffbeb`

## 3. Ask-First Rule (No Assumptions on Missing Templates)
Before building a brand-new screen or major UI pattern not already defined in `docs/design-research/` or `client/src/`:
1. Check `docs/design-research/stitch-private-screens.md` and `docs/design-research/DESIGN.md`.
2. If the template or color rule is missing or ambiguous, **ask Kanchan first** rather than inventing a new visual style.

## 4. Verification
After any `client/` edit, always run:
- `cd client && npm test`
- `cd client && npm run lint`
- `cd client && npm run build`
