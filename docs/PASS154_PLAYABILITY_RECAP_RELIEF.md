---
overview: "v0.5.146 (Pass 154): playtest-driven UX/gameplay fixes (undo, skins, en passant, duel dossier, loss verdict), single-PV + horizon back-step recap lesson verification, and relief/tuning alignment that clears all pre-finale campaign walls."
---

# Pass 154 — Playtest Fixes, Honest Recap Verification, and Wall-Breaking Rematch Relief (v0.5.146)

Session 5 of the improvement loop (`IMPROVE.md`). Grounded in live phone (`390×844`) and desktop (`1280×800`) headless-Chrome playtesting, offline C10 lab diagnostics, targeted wall evaluations on both seed sets, and an independent adversarial code review.

## 1. Gameplay, Board, and Accessibility Fixes (found by live playtesting)

- **Undo never strands the board on the rival's turn (`src/app/gameFlow.ts`)**: `hasUndoablePlayerMove()` and `undo()` now step back to the player's latest decision ply. Playing as Black hides Take back before Black has moved (preventing a frozen board on White's opening turn), and undoing after a game-ending player ply pops 1 ply back to the player's turn rather than 2 plies onto the rival's turn.
- **Settled AI turns always re-emit UI state (`src/app/gameFlow.ts`)**: `executeAiTurn().finally()` now re-emits after clearing `aiThinking = false` when the turn settles on the player's turn or a terminal position, so `canUndo`, `canHint`, and status chips never stay stuck on thinking.
- **Live piece-skin refresh (`src/chess/boardView.ts`, `src/app/ui/applyChessUi.ts`)**: `BoardView.setSkin()` invalidates `lastPieceSig` when the skin changes so unchanged squares redraw immediately, and `applyChessUi` keys captured-row caching by `${skin}|${fen}`.
- **En passant capture styling (`src/chess/boardView.ts`)**: En passant target squares now render with `sq-legal-capture`, announce `"legal capture target"`, and count in `captureCount`.
- **Tap-to-deselect & promotion picker focus (`src/chess/boardView.ts`)**: Tapping an already-selected piece clears selection (or expands a narrowed Hint selection back to all legal moves). Dismissing the promotion picker via `Escape` or backdrop restores focus and roving `tabIndex` to the promoting pawn's `from` square and stops `Escape` propagation so it never exits the lab.
- **Reduced motion parity (`src/chess/boardView.ts`, `src/app/audio/sfx.ts`, `src/app/mountApp.ts`)**: Piece-flight animations, event SFX cues, and smooth scrolling now honor the in-app `force-reduced-motion` class alongside the OS `prefers-reduced-motion` media query.
- **Puzzle completion & announcement fixes (`src/app/gameFlow.ts`, `src/app/ui/applyChessUi.ts`)**: Solved non-mate puzzles (castling, checking forks) now show `"Sealed"`, suppress `inCheck` / `canHint` / `"Black to move."`, and announce `"Proof sealed. Advance when ready."`. Spent puzzles show `"Proof spent"` and never announce `"Proof sealed"`. Rival replies fold with slip/outcome announcements into a single live-region `say()` call so replies never clobber the Pass 153 slip warning.
- **Duel screen & loss Verdict Sheet (`src/app/ui/renderDuelUi.ts`, `src/app/ui/showRewardBundles.ts`, `src/app/chronicleReplay.ts`, `src/app/recap/styleGrade.ts`, `src/app/ui/renderScene.ts`)**:
  - Duel mode no longer leaks the underlying campaign puzzle guide into `#board-guide`.
  - 0-game rivals display `—` instead of a bogus `S` Common grade; `.duel-odds` recomputes live when Pressure Band changes; `"Preview Skin"` renders a live 6-piece swatch strip with a mounted screen-reader status region.
  - Campaign match loss/draw Verdict Sheets offer direct **"Run it back"** (`#btn-reward-retry`, autofocused) and **"Inspect board"** (`#btn-reward-close`), strictly gated to empty-bundle recaps so chapter/victory reward overlays keep `"Advance"`. Pending recap timers cancel cleanly on overlay close.
  - Loss-recap **"Turning point"** (`turningPointIndex`) now picks the largest eval drop *against* the player (matching the loss story instead of naming a rival move) and shares one unified grade/turning-point implementation between live recaps and saved history.
  - Chronicle Echo mini-boards now use standard chess square parity (`a1` dark, `a8` light), and `renderScene` names Black when `scene.playerColor === 'b'`.

## 2. Recap Lesson Verification (C10) — Matched Single-PV + Horizon Back-Step

Diagnosing the Session 4 C10 failures (`c8-match-elara:club#1.0` wrongly blaming `24. Kd2` with true `-4cp`, plus missed ≥3-pawn blunders on Elara and Vega) revealed three root causes:

1. **Spectrum vs. single-PV depth mismatch**: `scoreRoots(fen)` split 6,000 nodes across ~30 legal moves (~depth 2), then compared against a full 6,000-node `scorePosition(afterReply)` (~depth 4–6), blaming fine moves for already-existing deficits.
2. **Horizon delay on 3-ply UI traces**: a 3-ply trace frequently notices a 4-ply blunder one full move late (`ply + 2`), when the position is already lost.
3. **Terminal scoring & 50-move rule**: `scorePosition` returned `null` on checkmate instead of `-30_000`.

`src/app/recap/lessonEngine.ts` and `src/app/recap/costliestMoment.ts` now:
- Score positions honestly on hard terminals (`-30_000` checkmate, `0` stalemate/insufficient material) without letting 50-move halfmove clocks abort verification in no-move-cap matches.
- Compare matched-depth single-PV `scoreBest(fen)` against `-scorePosition(afterMove)` (and `afterReply` when drop < 300cp), verify an alternative at identical depth via `scoreAlternative(fen, san)` whenever `scoreBest` initially agrees with a move that immediately collapses, and step back one player move (`ply - 2`) when a trace cliff lands on an already-lost position (`<= -150cp` with `< 100cp` drop). Evaluations are cached in a `Map` and capped at `maxChecks = 8` per recap.

**Measured (30k-node C10 judge on 18 real `GameFlow` club losses across Prax, Elara, Vega, and held-out Voss):**

| Metric | Before (17 Prax/Elara/Vega losses) | After (18 losses incl. held-out Voss) |
| --- | --- | --- |
| Shown lessons | 14 / 17 | **18 / 18** |
| Accurate (true drop ≥ 1 pawn) | 13 / 14 (0.93; 1 wrong: `24. Kd2`, `-4cp`) | **18 / 18 (1.00; 0 wrong)** |
| Top (within 1 pawn of worst) | 9 / 14 (0.64) | **15 / 18 (0.83)** |
| Missed (silent despite ≥ 3-pawn blunder) | 2 | **0** |

## 3. Rematch Relief & Backlog #5 — Clearing All Pre-Finale Campaign Walls

Two coupled issues kept late-game rivals (`Prax`, `Elara`, `Vega`, `Voss`) as 3-try walls for club players:
- `tuneProfileForMatch` (`src/app/gameFlow.ts`) applied `memoryRamp` (up to `+0.16`) from `rivalMemory.punished*` counters that accumulate on **losses**, actively hardening a rival during rematch relief, while `antiTiltRelief` read live `recentLossStreak` instead of the frozen `matchReliefStreak`.
- `rematchRelief(2)` (`src/app/ai/rematchRelief.ts`) kept `depthCut: 1` (identical to step 1), leaving depth-5 rivals at 6 plies on Try 3.

Now `memoryRamp` is suppressed whenever rematch relief (or a Duel losing streak) is active, `antiTiltRelief` reads the frozen `matchReliefStreak` (preserving softening across draws and preventing mid-game undo drift), and `rematchRelief` steps `depthCut` monotonically (`0, 1, 2, 3`, floored at `2`) with smooth `blunderFloor` / `thinkScale`. **Step 0 (Try 1) is 100% untouched.**

**Measured (official 2 series × 3 attempts, club bot, virtual clock 150 nodes/ms):**

| Rival (seed set) | Before (Try 1 / 2 / 3 clear rate) | After (Try 1 / 2 / 3 clear rate) |
| --- | --- | --- |
| `c6-match-prax` (tune) | 0.00 (wall: `l54 l108 l52`, `l72 l86 l52`) | **0.50** (`l54 l108 w103`, `l72 l86 l60`) |
| `c8-match-elara` (tune) | 0.00 (wall: `l50 l62 l44`, `l66 l80 l44`) | **0.50** (`l50 l62 w79`, `l66 l80 l28`) |
| `c2-match-vega` (holdout) | 0.00 (wall: `l36 u300 l76`, `l100 l114 l48`) | **0.50** (`l36 u300 l76`, `l100 l114 w61`) |
| `c6-match-prax` (holdout) | 0.00 (wall) | **1.00** (`l42 l52 w131`, `l16 l76 w149`) |
| `c8-match-voss` (holdout) | 0.00 (wall) | **1.00** (`l42 l50 w139`, `l64 l34 w71`) |

All five pre-finale walls across tune (`2 → 0`) and holdout (`3 → 0`) clear on Try 3 while Try 1 and Try 2 outcomes remain identical. C12 puzzle-slip verification stays at `recall 1.00 / false alarms 0.00` (140 losing slips, 44 fine moves).

## 4. Independent Adversarial Code Review

A fresh read-only reviewer audited the full diff and caught three high-priority and four medium-priority issues — all fixed before sign-off:
1. Gated `canCampaignRetry` on `bundles.length === 0` so chapter/victory overlays never render a dead `"Run it back"` button after a prior loss.
2. Suppressed `inCheck` and `canHint` on solved non-mate puzzles (fixing empty crimson check pills on `c8-puzzle-fork`, `c9-puzzle-census`, and `c9-puzzle-compile`).
3. Replaced a tautological `force-reduced-motion` jsdom test with a positive-controlled animation test in `boardView.animation.test.ts`.
4. Cancelled the deferred 60 ms recap-lesson timer on overlay close, checked `.recap-study` before invoking engine verification, capped `verifyCostliestMoment` at `maxChecks = 8`, cached `evalPly` in a `Map`, aligned 50-move terminal checks in `lessonEngine.ts`, synced roving `tabIndex` + stopped `Escape` propagation in the promotion picker, mounted a persistent `sr-only` live region for skin preview announcements, and cleared `rivalResignedFen` on `startDuel()` / `refreshScene()`.

## Tests

Added/updated unit and integration tests across `boardView.test.ts`, `boardView.animation.test.ts`, `chronicleReplay.test.ts`, `styleGrade.test.ts`, `costliestMoment.test.ts`, `rematchRelief.flow.test.ts`, `gameFlow.ai.test.ts`, `applyChessUi.test.ts`, `showRewardBundles.test.ts`, and `renderDuelUi.test.ts`, plus headless Chrome verification on phone (`390×844`) and desktop (`1280×800`) and full `npm run quality:gate`.
