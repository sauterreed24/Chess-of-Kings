---
overview: "v0.5.147 (Pass 155): full-codebase bug and regression elimination sweep covering Crown Engine v2 root aspiration windows, Chapters V–IX Duel Archive unlocks, Chapter I Duel AI profile resolution, keyboard/modal isolation, session reload & undo integrity, hanging-piece legal recapture probing, Chronicle Echo focus & timeline accuracy, promotion tactical motifs, and responsive board-tools layout."
---

# Pass 155 — Full-Codebase Bug & Regression Sweep (v0.5.147)

Session 6 of the improvement loop (`IMPROVE.md`). Grounded in a systematic whole-codebase audit across `src/`, live headless-Chrome verification, sabotage-verified regression tests across 18 suites, and an independent adversarial code review.

## 1. Engine, AI, and Progression Fixes (P0)

- **Crown Engine v2 root aspiration fail-highs (`src/chess/engine/search.ts`)**: When a non-PV root move (`i > 0`) at `depth >= 4` failed high against a narrowed `beta = lastScore + 45` (while `i = 0` settled inside `[alpha, beta]`), `score < beta` skipped the full-window re-search and updated `alpha = score >= beta`, inverting the aspiration window for all remaining root moves. Non-PV root fail-highs now widen `beta = INF` and complete an exact full-window re-search, keeping `alpha < beta` strictly invariant.
- **Chapters V–IX rivals unlock immediately in Duel Archive (`src/app/rewards/RewardGrantService.ts`)**: `matchRivalUnlockId()` previously mapped only Chapters I–IV rivals, leaving all ten Chapters V–IX rivals (`gage`, `helia`, `prax`, `iota`, `mira`, `soren`, `voss`, `elara`, `wren`, `bram`) sealed in Duel Archive until advancing and reloading. It now delegates to `inferRivalIdFromSceneId()` while preserving the `demetrios-return` and `boss`/`demetrios -> alexion` rules.
- **Chapter I Duel AI profile mapping (`src/chess/aiProfiles.ts`)**: `resolveProfileByDuelVariant()` missed `amara-initiate` (`novice_court`), `edred-guard` (`scholar_guard`), `marius-patience` (`veteran_scholar`), and `marius-relentless` (`advisor_boss`), silently downgrading all four to `apprentice_court` while the dossier displayed their authored traits. All 26 `DUEL_ROSTER` variants now resolve to their exact declared `profileId` without pulling `game-data` into the AI worker bundle.

## 2. Keyboard, Modal, Session, and Save Integrity Fixes (P1)

- **Confirm dialog `Escape` isolation (`src/app/overlays/confirmDialogController.ts`)**: Added `e.stopPropagation()` on `Escape` so dismissing a confirm modal no longer bubbles to `window` shortcuts and immediately re-opens exit confirmation or closes an underlying overlay.
- **Global `Enter`/`Space` shortcut guards (`src/app/keyboard/globalShortcuts.ts`)**: Deferred `Enter`/`Space` to focused `<summary>` and `[role="button"]` elements (so `<details>` folds open natively instead of advancing the scene) and suppressed scene advance while confirm or reward overlays are open.
- **Resumed Duel rematch parameters (`src/app/duel/DuelManager.ts`)**: `restoreSessionFromSnapshot()` now populates `lastSetup`, keeping "Run it back" and "Quick Rematch" working after reloading an in-progress Duel.
- **Reloading solved non-mate puzzles & completed calibration (`src/app/gameFlow.ts`)**: `isSceneTerminalForCurrentMode()` now treats `puzzleSolved()` and `calibrationSolved()` as terminal, and both `mountBoard()` and `refreshScene()` keep interaction disabled and skip `scheduleAiMove()` on terminal reloaded states so an AI reply can never un-solve a castling/advantage/pieceOn puzzle or advance completed calibration.
- **Prevent undo-farming after match/duel wins (`src/app/gameFlow.ts`)**: `canUndo` and `undo()` now block undo on any match or duel victory (`computeMatchOutcome() === 'win'`, covering checkmate, bare-king lockmate, dominance-sealed stalemate, and resignation) while keeping puzzle undo and match loss/draw undo intact.
- **Stale campaign chrome in Duel lab brief (`src/app/mountApp.ts`)**: `renderDuelLabBrief()` now unhides `.play-crawl` (hidden on puzzles) and clears/hides `#btn-skip-ahead` (shown on Prologue dialogue).
- **Negative/fractional save index hardening (`src/app/storage.ts`, `src/app/campaign/CampaignOrchestrator.ts`)**: Sanitized `chapterIndex`, `sceneIndex`, and `highestUnlockedChapter` with finite non-negative integer clamping in both `loadSave()` and `CampaignOrchestrator.hydrateFromSave()`.

## 3. Board, Coaching, Replay, Motif, and Responsive Polish (P2)

- **Hint focus & Move Guard hygiene (`src/chess/boardView.ts`)**: `showLegalFrom()` now clears any staged Move Guard and calls `applyRovingTabindex(from)` so roving keyboard focus stays synchronized after pressing Hint. Removed the silent 1600 ms Move Guard timeout (`guardStamp`) that left `.sq-guard` and ARIA staged labels visually stuck while rejecting confirmation for slower/screen-reader users; staged moves now remain confirmable until confirmed, deselected, or redrawn.
- **Legal-recapture hanging-piece detection (`src/app/hangingInsight.ts`)**: Replaced pseudo-legal `chess.attackers()` checks with legal-reply probing on each candidate capture so pieces "defended" only by a pinned piece or by a King against a defended capturer are accurately flagged as hanging.
- **Chronicle Echo focus & step-0 timeline (`src/app/rewardOverlayController.ts`, `src/app/ui/renderDuelUi.ts`)**: Echoes now open via `rewardOverlayCtl.open()` so closing restores focus to the triggering Echo button; `replaceInner()` preserves focus on matching focusable/visible control IDs (`listFocusable(el)`) so 700 ms autoplay ticks never yank focus off `#btn-echo-play` (Pause); step `0` passes `idx - 1` (`-1`) to `formatEchoTimeline()` so move 1 is not highlighted prematurely.
- **Chapter Complete reward overlay (`src/app/ui/showRewardBundles.ts`)**: Gated `canQuickRematch` on active Duel context (`flow.isInDuelMode?.()`) and non-chapter bundles (with a defensive `last?.mode !== 'duel'` guard on `canCampaignRetry`) so Chapter Complete overlays never render a stale Duel "Quick Rematch" button.
- **Promotion tactical motifs (`src/chess/motifs.ts`)**: `detectTacticalMotifs()` and `lineMotifsForSlider()` now inspect `move.promotion ?? move.piece`, accurately detecting forks, pins, skewers, checks, and king hunts created by pawn promotions.
- **Phone→desktop `.board-tools` cleanup (`src/app/labModal.ts`)**: Undocking `#btn-next` on desktop resize now hides `.board-tools` when `btnHint`, `btnUndo`, `btnRunBack`, and `btnReset` are all hidden.

## 4. Independent Adversarial Code Review

A fresh read-only reviewer audited the entire 35-file diff and verified zero P0/P1 regressions. Every P2 and nit finding was addressed before sign-off:
1. Replaced the initial `search.test.ts` FENs with an exact depth-4 non-PV root aspiration fail-high position (`7k/8/8/P7/3p4/8/5B2/6K1 w - - 0 1`, where depth 3 picks `f2d4` at `556`, `i = 0` settles inside `[511, 601]` at `596`, and `i > 0` `a5a6` fails high to `1060`).
2. Checked `listFocusable(el).includes(cand) && !cand.closest('.hidden')` inside `rewardOverlayController.replaceInner()` so hidden or non-focusable matching IDs fall back to `focusFirstOverlayControl(el)`.
3. Added a same-origin-square `showLegalFrom(chess, 'e2', 'e4')` guard-clearing assertion in `boardView.test.ts`, a `last?.mode !== 'duel'` guard on `canCampaignRetry`, and a `mountBoard()` terminal-reload assertion in `gameFlow.ai.test.ts`.

## 5. Verification

- `npm run quality:gate`: lint (0 warnings), typecheck, deterministic tests (**102 files / 1,139 passed**), UI smoke (47/47), production build, Pages build assertions, and strict bundle gzip budgets (`index.js` `100,889 B <= 101,376 B`; `aiSearch.worker.js` `22,400 B`; `index.css` `18,398 B <= 18,400 B`).
- `npm run eval -- --slip-only`: `recall 1.00 / falseAlarm 0.00` (140 losing slips, 44 fine moves).
- Live headless Chrome E2E verification: **22/22 checks passed** (7/7 Pass 155 + 15/15 Pass 154, zero console/page errors).
