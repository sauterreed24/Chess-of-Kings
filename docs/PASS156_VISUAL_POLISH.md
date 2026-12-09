# Pass 156 — Alexandrine Atelier Visual & Graphical Quality Pass (`v0.5.148`)

Date: 2026-12-09

## Overview

Pass 156 performs a targeted, live-rendered visual and graphical craft upgrade across every major screen of **The Calculus of Kings** — Title, Chapters Index, Duel Archive, Dialogue, Match/Puzzle Play (desktop `1280×800` and phone `390×844`), Chessboard & Carved Pieces (`2×` DPR closeup), and Verdict/Reward Overlays — while shrinking CSS gzip size, improving WCAG AA contrast, preserving all 44 px touch targets and reduced-motion / `perf-lean` safeguards, and keeping every Playwright E2E bounding-box and style contract green.

## Visual & Graphical Improvements

### 1. Chessboard Squares, Highlights, Frame & Carved Pieces (`src/chess/boardView.ts`, `src/chess/skins.ts`, `src/style.css`)
- **Smooth radial-gradient square facets**: Upgraded `squareFacetSvg()` from hard-edged flat ellipses (which read as circular spots on all 64 squares) to unique per-square `<radialGradient>` corner lighting (`sf(l|d)<N>(a|b)`) with a low-cost flat-fill fast path when `cok-visual-quality === 'lean'`.
- **Honed Parian marble & Alexandrine lapis**: Replaced overly steep light-to-dark per-square gradients with calm, museum-grade honed marble (`#f3ead6 → #e2d2b0 → #cfb88c`) and deep lapis slate (`#2d5f88 → #1c4264 → #122d46`) with delicate stone veining (`0.045` alpha). Measured coordinate-label WCAG contrast improved from ~2.0:1 → **5.64:1** (light squares) and ~3.0:1 → **5.08:1** (dark squares).
- **Crisp inlaid legal-move pearls & distinct capture reticles**: Refined `SQ_AIM_STYLE` so the visible quiet-move target reads as an inlaid ivory-gold pearl with a hairline bronze bezel inside the E2E-locked `20px–28px` (`58%`) envelope, neutralized the double-stacked `.sq-legal-dot::after` solid dot, refined `.sq-selected` to a clean `3px` luminous gold border, differentiated `.sq-legal-capture` as an unmistakable crimson-terracotta ring (`rgba(226,104,72,0.92)`), and softened `.sq-last-from` / `.sq-last-to` route rings while keeping the `5px` inset box-shadow contract.
- **Sculpted piece lighting harmony**: Softened `LAMP` bottom stops, `feDiffuseLighting` / `feSpecularLighting` intensities, lathe rings, umbra, cup, and pawn catch-lights in `src/chess/skins.ts` so carved ivory and lapis pieces read as sculpted stone rather than dark-banded stickers, preserving all SVG classes, filter clipping, `stroke-width="2.4"`, and E2E bounding-box dimensions.
- **Oiled bronze bezel & eval bar**: Removed the vertical pinstripe and corner glare from `.board-brass`, lowered `.board-brass::after` and `.sq::before` sheen intensity, and added a hairline bronze border to `.eval-bar`.

### 2. Verdict Overlay, Title Monument Typography & Surface Cohesion (`src/style.css`)
- **Verdict Sheet sticky-footer overlap fix**: Added a solid-backed dark-bronze divider header (`border-top`, `margin-top: 0.72rem`, `box-shadow: 0 3rem #090806` for iPhone safe-area coverage) to `.reward-actions` and tightened `.reward-sheet` / `.reward-hero` / `.reward-card` spacing so Verdict recaps fit cleanly above the fold on `1280×800` with zero text slicing.
- **Eliminated diagonal razor-line overlays**: Removed the 0.3%-wide hard diagonal streaks across `.ambient__grid`, `.title-hero__plate`, `.manuscript-panel::after`, `.move-ledger`, `.reward-sheet`, and `:is(.chapters-wrap,.duel-panel,.manuscript-panel,.reward-sheet)::before`, replacing them with calm warm gallery lighting.
- **Title typography & vertical balance**: Switched `.display-title` to `Cinzel` 600 (`font-variant-ligatures: none`, refined metallic gold-ivory gradient) to eliminate the `H`-`E` glyph collision in `"THE"` on desktop and phone; refined `.title-stats` plaques (including phone `"STRATARCHIA"` tracking) and `1280×800` vertical rhythm so bottom settings are never clipped.
- **Dialogue, Chapters, Duel & Status Pill craft**: Softened `.narrative-body--dialogue .line` from an opaque grey-tinted slab to atmospheric tinted parchment-ink while leaving `.line .who` contrast rules intact; calmed `.chapter-btn::before`, `.duel-panel`, and `.manuscript-panel`; refined `.dossier-quote`; replaced `.status-pill`'s bright blue gradient with inlaid obsidian-bronze; and upgraded `.primary` buttons to brushed Alexandrine gold (bottom-stop contrast improved from 4.52:1 → **5.73:1**).

## Verification

- **Visual before/after audit**: Captured and inspected 10 live Chrome screenshots (`1280×800` desktop, `390×844` phone, and `2×` DPR board closeup) across Title, Chapters, Duel Archive, Dialogue, Match, and Verdict screens before and after changes.
- **Bundle gzip budgets**: `index.*.css` reduced from `18,398 B` → **`18,231 B`** (`-167 B`, `169 B` below the `18,400 B` ceiling); `index.*.js` within `101,376 B` ceiling.
- **Automated & E2E checks**:
  - `npm run quality:gate` (all 7 steps green).
  - Live Playwright E2E visual tests in headless Chrome (`obsidian-neon`, `alexandrine-ornate`, `last-move route rings`, `legal aim pearls`, `echo board keeps carved facets`): 5/5 passed.
  - Independent adversarial code & accessibility review: 0 blockers; minor safe-area shadow and `perf-lean` SVG facet findings addressed.
