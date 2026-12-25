# IMPROVE.md — improvement loop memory

Read this first each session. Keep sections short; condense old rounds.

## The game
**The Calculus of Kings** — narrative chess RPG (TypeScript/Vite PWA, offline, no backend).
For: story-curious chess players from beginner to club strength, mostly on phones.
Core loop: read a short story scene → solve a teaching puzzle or beat a rival in a full game
(only a *win* advances a match scene) → verdict sheet explains the result → next rival.
10 chapters (Prologue + I–IX), 22 campaign matches, 22 puzzles, plus a Duel archive.

Run: `npm run dev` (play) · `npm test` (unit) · `npm run quality:gate` (release gate).

**Evaluate: `npm run eval`** (≈15 min on 4 free cores; `--seedset holdout` for held-out seeds;
`--quick` = 1 series; `--compare a.json b.json`; `--label x --recap-only` re-runs only C10;
`EVAL_TRY=<trial>` measures a trial switched on). It drives the real `GameFlow` with three seeded
bots — **novice** (greedy 1-ply), **club** (3-ply, soft sampling), **skilled** (40k-node engine) —
on a virtual clock (150 nodes per budget-ms), so two runs give identical game records. Records
(start FEN, moves, trace) go to `eval/out/` (gitignored); scorecards to `eval/results/`.
See `eval/README.md`. Phone feel check C14: `npx vite build && npx vite preview --port 4173
--base /Chess-of-Kings/` then `node eval/boardJump.mjs` (also `C14_VIEWPORT=360x640|844x390`).

## Constraints (never break)
- Save key `calculus-of-kings-progress-v3` and its migrations; never reset or reinterpret saved
  progress, rank points, rival memory or match history. Trials live under
  `calculus-of-kings-trials-v1`, never in the save (a test enforces the snapshot side).
- Board controls: tap/click-to-move, drag, keyboard roving focus, promotion picker, undo/reset,
  Run it back, hint. Screen-reader announcements, reduced motion, 44px phone targets.
- Offline-first PWA, no backend/analytics/ads; gzip JS budget enforced by `quality:gate`.
- Identity: alt-history chess RPG, manuscript/marble art, rivals with persona AI (never random
  moves; Boltzmann sampling inside a bounded band). Matches end only by mate / dead draw /
  endgame resignation; only wins advance a match scene.
- AGENTS.md: lint + typecheck + relevant tests before any PR; docs for gameplay changes in `docs/`.

## Scorecard
`npm run eval` (2 series × 3 attempts per match×bot), **virtual clock = engine nodes / 150**
(corrected in session 3; every number below uses it — older files used a clock that stopped the
UI probe at depth 1). Noise between seed sets: walls ±2, ramp ±0.3, comebacks ±0.06, skill gap
±0.13, unfinished ±1 game, C10 accurate ±0.1. Files: `eval/results/s3c-*.json`.

| # | Check (kind) | Target | Session start tune / holdout | Now tune / holdout |
|---|---|---|---|---|
| C1 | Walls: pre-finale matches the club bot fails to clear in 3 tries (fairness). 2 series = noisy; 6-series club run is the reference | 0 | 1 / 0 (Kallistos) | **0 / 0** with third-try relief on by default (`s8-default-*`; was 1 / 0, Kallistos). 6-series club: 100 → 125/132 series cleared, walls 1 (Helia) → 0 |
| C2 | Skill gap: skilled − novice first-try score (skill matters) | ≥ 0.50 | 0.84 / 0.72 | 0.84 / 0.74 |
| C3 | Ramp: Spearman(order, first-try difficulty) (pacing) | ≥ 0.50 | 0.21 / 0.50 | 0.21 / 0.51 ✗ (tune) |
| C4 | Comebacks: decisive club/skilled games won from ≥1.5 pawns down (tension) | 0.20–0.50 | 0.27 / 0.21 | 0.20 / 0.19 (third-try relief; within ±0.06 noise, holdout just under the band — watch) |
| C5 | Unfinished: no result in 300 plies | 0 | 0 / 8 | **0 / 0** (Soren × novice's K+B+P v K game no longer comes up with relief III on the third try; the bot limit remains) |
| C6 | Puzzles: clear rate skilled / club / novice | 1.00 / ≥0.80 | 1/1/1 | 1/1/1 (guard) |
| C7 | Pacing: words to first rival; club match plies p50 | p50 40–140 | 1419 w; 78 | 1419 w; 78 |
| C8 | Rival wait p95, virtual ms | ≤ 2000 | 1506 / 1514 | 1506 / 1514 |
| C9 | Device gap: club walls at 350 nodes/ms minus at 150 | ≤ noise | not re-run on the new clock | 0 (2 vs 2, tune) |
| C10 | Recap lesson: names a move that truly cost ≥1 pawn / names the costliest / ≥3-pawn mistakes unnamed (30k-node judge) | ≥0.90 / ≥0.70 / 0 | 0.81/0.70/1 · 0.83/0.72/1 | **1.00/0.83/0** (18/18 on Prax, Elara, Vega + held-out Voss; was 0.93/0.64/2 on same set) |
| C11 | Ledger marks: blunder / mistake precision, recall (≥3-pawn moves), false alarms (quiet moves) | ≥0.80 / ≥0.80, ≥0.55, ≤0.03 | 0.89/0.84, 0.87, 0.02 · 0.96/0.79, 0.84, 0.02 | 0.93/0.83, 0.80, 0.01 · 0.97/0.83, 0.86, 0.02 (session 9: identical to v0.5.149 after the recall fix; the first lost-position rule dropped recall to 0.77 / 0.79) |
| C12 | Puzzle slip told: after a natural wrong first move that loses the one-move (sound) proof, the guide says so (recall) / says so wrongly (false alarms); reference rule in the harness | ≥0.90 / ≤0.05 | 0.00 / 0.00 (old code has no such message) | **1.00 / 0.00 · 1.00 / 0.00** (140 / 141 losing slips of 184) |

| C13 | Honest praise: `!!` per 100 player moves / given when the game had the player ≤ −5 (deep judge also counts sampled `!!` already lost / costing ≥ 1 pawn). Second line (session 9): `!`/`!!` on moves from lost positions, and `?`/`??` there | ≤ 1.5 / 0; lost `!` 0 | 4.8 / 327 of 509 (tune) | **0.9 / 0** of 92 · holdout 1.0 / 0 of 122. Lost-position `!`: **529 → 0** (quick tune), 0 / 0 full; `?`/`??` there 347 / 346, of which a 60k-node re-search confirms 0.82 / 0.75 of the `??` |
| C14 | Board stability (phone feel): board movement over 6 verified moves in a live match, 390×844 (also 360×640, 844×390, 667×375). Session 9: also fails if the rival dossier opens under the lab bar | 0 px; dossier ≥ 0 | 62 px | **0 / 0 / 0 / 0 px**, trial coach-up on and off; dossier +117 / +12 / +6 / +8 px |

Session 9 (Pass 158) start = `s8-default-*` (quick: `s9-quick-base`), now = `s9-final2-*` (every C1–C12 value identical to `s8-default-*`; `s9-final-*` = before the recall fix; `s9-final3-*` = the final code, identical to `s9-final2-*`).
Session 8 (Pass 157) start = `s7-final-*`, now = `s8-default-*` (third-try relief on; `s8-final-*` = same code with it off). C10–C14 within noise of session 7.
Session 7 baseline (tune, `s7-baseline-tune`): Pass 155's search fix moved the club wall from
Prax/Elara to **Kallistos** (C1 = 1); C10 1.00/0.94/0; all other game checks as listed above.
All measured by bots. C10/C11 judges discriminate: a random-move lesson scores 0.03.

## Backlog (top first)
0. **Third tries are hard for club players** (session 8): with 6 series per rival the club bot
   clears 100/132 series within 3 tries; Helia 2/6, Kallistos/Vega/Ch. I boss/Iota/Soren 3/6. The
   2-series C1 picks one of them by chance (the "Kallistos wall" was that). Third-try relief (relief
   III on the third try) → 125/132, walls 0 — **shipped on by default** (owner approved).
0c. **C1 sample size**: 2 series cannot tell a 50% rival from a 75% one. When judging walls, run
   `EVAL_BOTS=club EVAL_SERIES=6 npm run eval -- --label club6-x` (~28 min) and compare with
   `eval/results/club6-tune.json`.
0d. **Soren × novice (holdout) still unfinished**: K+B+P v lone K, the 1-ply novice bot never pushes
   the pawn. Bot limitation (a human or Hint would push). Fix the bot only if it hides a game issue.
0e. (low) An in-progress save that is a dead draw under Pass 157's rule restores as a drawn, locked
   board without recording the draw (only games open across the update).
0b. **Leftovers after session 10** (verified real, not fixed): 360×640 squares 37 px and landscape
   ~31 px (KS9-4); play screen aria-modal without a focus trap; returning
   to a beaten rival replays the whole chapter; a reload during the landing beat brings the sheet back
   without its reward cards; a finished duel-loss board re-shows its sheet on every reload; Edred's
   title v lines (FLC-6, part); low items NP6–NP9, RP8, RP9, KS9-8, KS9-9, FLC-11, BI-8.
0f. **Session 10 review leftovers** (low): after a reload the lesson is re-read from depth-1 probes, so a
   long game may name another costly move (1 of 13 simulated); when the game is the first page of its
   window, Back needs a second press to leave once everything is closed; an opening script may still
   ignore a hanging queen (left on purpose: only mate in one overrides a script).
1. **Ramp is flat** (C3 0.22 / 0.50; ±0.3 noise): the club bot loses the first try to most
   rivals from Edred (3rd) on. `early-relief` lifts it to 0.68 (tune). Otherwise re-order/re-tier
   rivals as a trial.
2. **Full 22-match eval refresh**: run full `npm run eval` (tune + holdout) on a 4-core runner to
   refresh all 22-match aggregate checks after Pass 154's relief II/III step and C10 upgrade.
3. Main-thread work per player move (two 12 ms eval searches + scans): measure on a phone.
4. Raise the bar once full C1 = 0 is confirmed across all 22 matches: club clears in ≤ 2 tries;
   novice clears Chapter I rivals 1–2.
5. *(Done in Pass 154)* **Walls** (Prax, Elara / Vega, Prax, Voss), **C10 missed/wrong**,
   **"Turning point" on losses** (old #4), and **"Punished tendency" memory hardening + live
   anti-tilt** (old #5).

## Alternatives (strong versions that lost)
- Lost-position marks v1 (session 9): cap `?`/`??` from ≤ −5 unless mate next move or a material
  probe confirms. Precision in the lost zone rose, but 7 real blunders (material before, a long mate
  after) became `?!` and C11 recall fell 0.80 → 0.77 / 0.86 → 0.79. Kept v2 adds "a mate first found
  from above −9 confirms"; 13 rules were replayed offline (−700 … −1200 gates, "both sides lost",
  "mate within 3/5 plies") — −9 was the only one restoring recall without losing precision.
- Verdict sheet parking (session 9): rewards held when you left the board during the landing beat,
  shown when that board came back. The break-check opened "Victory over Amara" over a fresh duel and
  showed an "Advance" that only closed. Kept: any input during the beat opens the sheet at once.
- Landscape relief-only header margin (session 9): kept Hint at the fold in ordinary games but put the
  dossier 11–17 px under the lab bar (C14 dossier check failed). Kept: the margin is repaid inside
  the header's own spacing for every game.
- Restore Stable as "a fresh game" (session 9): with the reload inference it turned a new game into a
  study line of the old loss. Removed the control instead (it was a one-tap wipe anyway).
- Steady board v1 (session 7): reserve the Thinking-pill row (visibility hidden). Range 62→19 px
  but pushed the board 93 px lower; the kept version makes the pill sr-only (dossier line already
  says "Reading the board…") and reserves only guide/pulse/captured lines.
- Rival-voice v1 (session 7): reacted to single captures; review showed an even trade drew a
  gloat then a concession. Kept v2 uses net material across the player's move + reply.
- Trial `true-marks` (session 3, removed): parity-matched ledger grading. Looked like 0.63 → 0.87
  blunder precision in a lab, but the lab's baseline was the old clock's depth-1 trace; on the
  corrected clock the existing marks already meet C11. Revisit only if C11 regresses.
- Recap lesson, depth-matched after-reply search (cap two plies below the root depth): more accurate
  but silent more often — held-out 0.82 / 6 missed (10k nodes), 0.95 / 11 (14k) vs kept 0.74 / 2 on
  the lab sample. Revisit if players prefer fewer but surer lessons.
- Recap lesson, verify-only (no rival-reply term): 0.81–0.88 accurate but 13–14 of 60 losses with a
  big mistake got no lesson. Parity-matched trace with no search: 0.58 (free, but too noisy).
- Relief v1 (blunder floor only): weaker relief for some rivals and an untrue label; v2 kept.
- Resignation without the endgame condition: skill gap 0.78 → 0.58. Endgame-only kept.

## Strategy (kinds of change → hit rate)
- **Parallel worktree builds, each attacked by a break-it reviewer (session 9)**: 5/5 candidates kept
  with fixes; ~21 real problems found before merge (2 high). Then a 4-lens review of the merged round
  found 7 more, a break-check of those fixes 1, and the next 2 minor — diminishing, stop after two
  rounds without a medium. Builders never ran the e2e suite: 38 of 107 broke unnoticed.
- **Full eval on both seed sets for any grading change (session 9)**: the quick tune run (21 big
  moves) showed C11 identical; the full runs showed recall 0.80 → 0.77 / 0.86 → 0.79. Quick eval is a
  smoke test for grading, not a check.
- **Re-measure a flagged check with 3–4× the sample before fixing it (session 8)**: the "Kallistos
  wall" was a 2-series draw (Kallistos clears 5/8; Helia is lower). A Kallistos trim would have moved
  the wall, not removed it. 90 s for one rival with `EVAL_ONLY … EVAL_SERIES=8`.
- **Offline replay of a candidate rule over saved records (session 8)**: 7 game-ending rules judged on
  582 games in minutes, before any full eval; picked the one that changes no finished result.
- **Parallel lens playtests (session 7)**: 4 Playwright agents (novice phone, returning player,
  keyboard/SR, feel/look) + a verifier each → ~45 verified issues in one pass, 5 kept fixes this
  round. Best yield of any method so far; run it first every session.
- Independent review of the round (session 7): 3 lenses + verifiers → 11 real findings, incl. 3
  medium (fork-with-check `!!`, rival-voice misread trades, C13 tautological). Keep doing it.
- Evaluator correctness / new checks: 6/6 changed conclusions. C10 found real wrong lessons; the
  virtual-clock bug (found by an independent reviewer) had distorted every UI-probe number since
  session 1 and inflated rival time ~3×. Review the *harness* as hard as the game.
- New checks on text the game tells the player: 3 built (C10, C11, C12); C10 and C12 led to kept
  fixes, C11 showed the marks were fine once measured correctly.
- Playing the first minutes as a careless novice: 4/4 sessions-3–4 finds were real (stuck puzzle,
  recap scrolled away, slipped proof unannounced, Hint marking a non-solution). Highest yield per
  hour here — do it first every session.
- Difficulty/fairness in the persona layer: 3/3 kept (sessions 1–2); now built as trials.
- Playing the first minutes as a careless novice on a phone viewport: 2/2 found real bugs this
  session (stuck puzzle, recap scrolled away) — bots never see UI state. Do it every session.
- Copy/consistency fixes: 2/2. Rule changes at match edges: 1/1 (needed a skill-gap guard).
- Prediction accuracy: 6/10 (session 4: C12 recall 0→≥0.9 met; definition shared with the game, so
  this mostly proves wiring) (session 3: recap met on both clocks but its size was 4× overstated on
  the broken one; C3 "too coarse" and the true-marks diagnosis were evaluator artifacts).

## Playbook (provisional unless marked)
- An element added to `.board-stage` takes a grid row even at 0×0: the shared-gradient `<svg>` pushed the
  landscape board 30 px down. C14's dossier line caught it, no test did. Run all four viewports. (session 10)
- jsdom cannot see layout, focus loss on hide, or `inert`/visibility: anything about focus on entry or a
  hidden panel needs a Playwright test. Three focus bugs passed unit tests. (session 10)
- In Playwright, `boundingBox()` + `mouse.move` measures a sheet mid-slide; use `hover()`. (session 10)
- CSS room: hard-stop diagonal gradients were both ugly and ~20 B gzip each. (session 10)
- Builder briefs must include `npm run test:e2e` (or the scratch config pointing Playwright at
  `/opt/pw-browsers/chromium_headless_shell` — the local `@playwright/test` wants another revision) and
  `node eval/boardJump.mjs` (its fixture needs port 4173). (session 9)
- After merging parallel branches, run full vitest before anything else: two branches each passing
  can fail together (a test mock lacking the other branch's `trials`). (session 9, confirmed)
- Offline re-grade: wrap the real `gradeMoveByEval` with `vi.mock`/`importOriginal` in a throwaway
  eval to log its raw inputs once, then replay candidate rules over the log through the shipped
  function (not a hand copy — the session-9 copy happened to match). Minutes per rule. (session 9)
- Bundle room: move fixed copy (strings, markup) from index-chunk modules into `src/data/strings.ts`
  (the `game-data` chunk). Session 9 freed ~1 KB this way without raising budgets. (confirmed)
- Reward sheets and delays: anything that defers a sheet must never drop the rewards it consumed;
  prefer "any input shows it now" over parking. (session 9)
- Before a full run, smoke one hard rival per bot: `EVAL_ONLY=c5-match-helia EVAL_SERIES=1
  EVAL_VERBOSE=1 npm run eval -- --quick --label smoke`. (confirmed)
- A/B game code with `git worktree` (old commit in one tree, new in the other; run both with
  `--shards 2`). Never `git stash`, and never `git checkout -p` (interactive; it hung here). (confirmed)
- Sabotage every new test (restore the old bug, watch it fail). Session 3: one sabotage passed —
  the "never blame the best move" guard was untested until a test for that case was added. (confirmed)
- For a heuristic with a ground truth (recap lesson, hints), build an offline lab over saved
  records with a cached deep judge first: six variants cost minutes, not six full evals. Let the
  lab call the game's own module (`recap/lessonEngine.ts`) so it measures what ships.
- Before trusting "the check is too coarse", compute 2–3 graded variants on saved records and
  their split-half reliability; if they agree, the problem is the game, not the check.
- Before trusting a lab baseline, check it was produced the way the game produces it: the
  true-marks lab compared a fresh 1800-node search against depth-1 harness traces. (confirmed)
- When a number changes a lot after a harness fix, re-measure old and new code on the fixed harness
  (graft only the harness + engine counter onto the old commit in a worktree).
- Assert on side effects (history, rewards, snapshot fields), not just the end state.
- Anything a trial changes must be applied at read time, never written into the snapshot/save.
- Puzzles are one-move proofs (validation tests enforce it): "can any legal move reach the goal?"
  is an exact, engine-free test — prefer it over eval drops (the engine scores B-vs-bare-king as a
  draw, so it "prefers" Kd2 over the lesson's capture). (provisional)
- Harness reads of the UI payload: re-emit after the AI settles; the turn's last emit fires while
  `aiThinking` is still set. (provisional)
- Phone UI: every visibility rule in `applyChessUi` has a twin in `labModal.syncPhonePuzzleLesson`
  (runs on resize). Change both.
- New checks of game feedback must use a judge independent of the game's own numbers (deep engine,
  reference rule); a check derived from the same eval proves only wiring. (provisional, session 7)
- Run `npx vite build && node scripts/report-bundle-gzip.mjs` right after the first UI/CSS change;
  CSS had 2 B of headroom at v0.5.147. (provisional)
- Launch long evals with the Bash tool's background mode; a `( … ) &` chain died with its shell.
- Replaying saved records: `s7-baseline-tune` and `s7-final-tune` hold the same games — count over
  one file per seed set, or numbers double (session 8 reported 4 lost wins that were 3). (confirmed)
- A rule that ends games must respect this game's own terminal rules (stalemating a lone king is a
  win here: K+N+N v K is not a draw). Read `isTerminalMatchPosition` before writing one. (confirmed)
- Measure a game-ending rule by replaying the shipped function over saved records through a
  throwaway vitest file (it can import TS): `src/app/ai/_replay.tmp.test.ts`, deleted after. (confirmed)
- Playwright: `require('playwright')` with the pre-installed Chromium; drive the board by reading
  square aria-labels into chess.js (build castling rights from piece placement, not "KQkq").

## Trials (built behind a switch, waiting for the owner's verdict)
| Trial | Switch | What changes | Measured off → on (corrected clock, tune) |
|---|---|---|---|
| full-strength | `?try=full-strength` | After a campaign win with relief, the verdict sheet offers "Rematch at full strength" (as authored, also overriding early-relief) for a "court seal"; any unrelieved win reads "Full-strength seal". A won match scene can always be advanced (campaign mode only). Nothing new saved. | Bots never press it: evaluator numbers identical on and off (s4-fullstrength-tune). Compare: does the seal make you want to replay a beaten rival? |
| rival-voice | `?try=rival-voice` | The rival speaks mid-game in their own lines when, across your move and their reply, material swings a minor piece+ (or you blunder); ≤ 1 line per 6 plies, no repeats. Text only. | Off → on, quick tune (`s7-quick-off-tune` vs `s7-rivalvoice-tune`): every check identical (text only). Compare: does the rival feel alive, or is it noise? |
| coach-up | `?try=coach-up` | Phones, rival games: the coach line (fixed 2-line box, full text for screen readers) and Hint/Take back sit right under the board instead of below the fold; the tip's space stays reserved so nothing below moves. | Bots never see layout: evaluator identical. Live 390×844: Hint 861→704, tip 995→753 (fold 844); a Hint press no longer scrolls the board away (553 px → 0); fits 375×667, 390×664, 360×640; C14 0 px on and off. Cost: in a non-relief game on short phones the dossier opens under the lab bar (−29 px at 360×640). Compare: do you read the coach line now? |
| early-relief | `?try=early-relief` (off: `?try=off`) | Rematch relief one loss earlier: first meeting with a campaign rival at step I, 3rd try at III. Dossier says "early relief (trial)". Wins count normally (no marker). | Tune / holdout: walls 2→1 / 3→0; club first-try 0.14→0.23 / 0.16→0.32, tries per rival 2.6→2.3 / 2.8→2.05; ramp 0.22→0.68 / 0.50→0.52; skill gap 0.85→0.95 / 0.72→0.95; comebacks 0.27→0.24 / 0.21→**0.18** (below band); unfinished 0→0 / 2→1. Compare: do early rivals feel fair on the first try, or too soft? |

## Decisions for me
- **coach-up trial** (session 9): keep it off, make it the default, or drop it? (open)
- **PR 180**: close it, or rebase what is left of it? (open, session 10)
- *(Decided 2026-12-16: the owner approved merging Pass 158 and asked for the optional save field
  next session — now Backlog item 00.)*

## Checks for me (need a human or a real device)
- Session 11: are moves smooth on your phone (iOS Safari was not tested)? Do you notice that you can pick
  up a piece while the rival thinks? Do the new pieces read well at a glance?
- Session 10: drag a piece with your finger on a real phone (iOS Safari was not tested); does the piece
  above the fingertip feel right? Does "Read on" help, or is it one press too many?
- Session 9: does the ~0.75 s beat before the verdict sheet feel right after a mate, and the reward
  chime after the victory sting? Is "Start this game over?" on Reset welcome or a nag? Try
  `?try=coach-up` on your phone.
- Session 7: do the victory/defeat/solved/slip sound cues feel right (volume, length)? Does the
  steady board header look right on your phone (reserved space above the board)?
- Recap: does the "Study this" line feel right after a loss? Does the lesson appearing a moment
  after the sheet opens look fine on your phone?
- Real phone engine speed (eval assumes 150 nodes/ms); feel, look and sound of the board.

## Log
### Session 13 (Pass 162, v0.5.154) — one round, owner: "continue improving, both visuals and gameplay" (gain: chapters with a picture of their own 0→10; moves of a finished game that get a verdict 1→all; boards that look alike 10→0)
- The story text already described each room, so the pictures follow it. They are drawn in code (8 KB) and only
  behind text screens; a move still redraws nothing but the board.
- Text over a picture was measured, not judged by eye: contrast was near 1:1 in several chapters although it
  looked passable. A fade under the words fixed the numbers but looked like a stain; a proper title plate did both.
  Lesson: put words on a surface, and give the picture its own clear space.
- Browser tests written with the screen found three defects before review: the sheet moved when a button label wrapped,
  Escape did nothing while the slider had focus, and then closed two sheets at once because the event went on.
  Lesson: a control inside a form field needs its own way out, and a handled key must stop there.
- One independent reviewer (code, a real browser, about 960 judged positions) found 8 defects, all fixed: a second Enter
  threw the finished game away, arrows died when the focused button switched off, a "better move" worse than the one
  played (the sheet's quick lesson was trusted unchecked), a winning stalemate called a blunder, a dead "Next mistake",
  "No costly moves" when only four were checked, cut picture edges and faint title text on small landscape phones.
  Lesson: never repeat a quick verdict in front of a deeper one without comparing them.
- Evaluator (`s13-quick` v `s12-quick`): every check identical; input latency p95 30.7→25 ms.
- C14 0 px at four sizes; chapter cards scroll at 17 ms a frame on a phone slowed four times.

### Session 12 (Pass 161, v0.5.153) — one round, owner: "continue improving, both visuals and gameplay" (gain: characters with a face 0→23; costly moves that come back to be solved 0→3 a game; boards in dialogs left by Tab in 64 steps→1)
- Gameplay idea taken from the player's own games: the recap already named the costly move, now it returns as
  a position to solve, with the reply that punishes a wrong answer.
- Evaluator (`s12-quick` v `s11-quick`): every check identical (input latency p95 28→30.7 ms, noise). C14 0 px
  at four sizes.
- A browser test found that duels had no rival portrait: the live header's text does not start with the name there.
  Lesson: give a view the fact it needs (who the rival is), do not read it back out of a label.
- One independent reviewer (code, a real browser, 52 simulated games: 50 kept positions, none a false mistake)
  found 10 defects, all fixed: the promotion picker outlived the screen on Back, a position proven late
  scrambled the last round, focus lost when nothing was left, hints that praised the centre for a move to h5
  (older text, also in rival games), a clipped third line beside the portrait, dialog name, stalemate not
  explained, a worker left running, damaged records, stale "Finish".
- Lesson: anything a board appends to `document.body` needs dismissing by every screen that hosts a board.

### Session 11 (Pass 160, v0.5.152) — one round, owner: "better graphics, no lag on moves, incredibly good gameplay" (gain: drawing work per move on a phone 870→79 ms; board shift in lessons 27→0 px, puzzles 44→0 px; phone board 291→327 px)
- Cause of the lag: `filter: drop-shadow` on the board's holder. Found with CDP Tracing `RasterTask` after
  the script timings had been fixed and moves were still slow. Lesson: measure raster work, not only
  long tasks; a filter on a parent makes every child change redraw the parent.
- A browser test that samples every frame of one move ("one unbroken glide") found the lesson shift that
  C14 missed: C14 plays only a rival game. Lesson: run layout checks in each kind of scene.
- Evaluator (`s11-quick` v `s10-quick`): every check identical; input latency p95 41.9→28 ms.
- One independent reviewer (code and a real browser) found no way to play early or illegally, and 4 defects,
  all fixed: side panel collapsed at 961–1024 px × 621–700 px, the reply pulled keyboard focus back to the
  picked-up piece, a dragged piece returned with motion under reduced motion, the outcome ring too.
- After the merge the browser suite failed on `main` (passed on the PR): the board opened small and not square for
  80–300 ms until its fit was measured. A real pop, not a flake; CSS now guesses the measured size exactly.
- Kept simple: pick up early instead of premoves (a premove can blunder into a reply not seen).
- A scripted CSS edit once deleted 950 lines (the end anchor matched a later rule); found by comparing
  selectors with the previous build. Lesson: compare the rule list after bulk CSS edits.

### Session 10 (Pass 159, v0.5.151) — one round, owner: "improve over a long horizon and merge" (gain: landscape story lines 1→~7; study lines rescored after a reload 1→0; leftovers fixed: 17 of session 9, 7 of session 7)
- First the owner's save field (`scored`, `study`), then the idea it opened: *Try again from move N*.
- Then the verified leftovers of sessions 7 and 9: rewards and records, dialogue, speech, focus, drag,
  Back/Escape, rotate, title, square light.
- Evaluator (`s10-quick` v `s9-f1-quick`): every check identical but one more flagged mark (158→159).
  Mate in one over a script is rare in bot games. C14 0 px at four sizes, dossier +117/+12/+6/+8.
- Two independent reviewers (flow/data; input/layout in a real browser) found 9 issues, 7 fixed: wrong move
  number in scenes whose FEN starts late, the script not rewinding, Back unguarded on a board opened by
  itself or after a drag, invisible hint on the blocked button, calibration end not spoken, focus lost on
  phones, blocked button without a reason on phones.

### Session 9 (Pass 158, v0.5.150) — one round (gain: lost-position `!` 529→0; double-recorded games 1→0; one-tap wipes 3→0; double-tap skips 1→0; sheet over the flying piece → after it lands)
- Baseline: main = `s8-default-*` code; quick tune `s9-quick-base` (walls 0, skill gap 0.84, ramp 0.30,
  unfinished 0/143). Quick mode took 436 s, not ~2 min.
- Played: 5 lens playtests (novice phone, returning player, keyboard/SR/small screens, feel/look/content,
  break-it) + a verifier each → 49 findings, 46 verified real (`s9/playtest.json` in the session
  scratchpad). Known K1–K12 rechecked: all still present except the eval-bar minus sign (fixed).
- Candidates and predictions (written before building):
  1. score-integrity (bug): one game scored once — take back after a recorded loss then mate again
     recorded the game twice (rating hit twice; a later win would count); `!` on moves in lost
     positions (eval clamp ±1200 → loss 0 → "good"). Predict: double records 1 → 0; `!`-or-better from
     positions ≤ −5 pawns many → 0; C11 no worse.
  2. no-one-tap-loss (bug/a11y, first minutes): Reset and "Restore Stable" wipe a live game in one tap
     (Reset even stretches into Take back's spot while the rival thinks); double-tap Advance skips a
     passage (the pieces primer); focus falls to body after every Advance. Predict: one-tap wipes 3 → 0,
     skips 1 → 0, focus BODY 4/4 → button 4/4, C14 0 px.
  3. visible-feedback (bug/readability): a 3-loss "stability protocol" line hides every coach tip and
     the Hint reason all game; the relief note is clipped off the 1-line dossier on phones (handicap
     hidden); calibration says "Proof sealed" and "Black to move". Predict: all three visible/fixed.
  4. mate-moment (feel/sound): the verdict sheet covers the board 40 ms after the mating move (piece
     still flying, drawn over the sheet); victory sting and reward chime clash. Predict: sheet at
     0.6–0.9 s with the final position seen; cues ≥ 250 ms apart.
  5. TRIAL coach-up (bold, readability layout): on phones the coach line and Hint/Take back sit under
     the board instead of below the fold. Predict: visible without scrolling no → yes; C14 0 px.
- Built: 5 candidates in parallel worktrees, each with an independent break-it reviewer (all
  "keep with fixes", ~21 real problems incl. 2 high: stacked confirm + verdict sheet trapping focus,
  38/107 e2e failing). Merged, fixed one agent at a time on the shared branch, e2e 107/107.
- Results against predictions:
  1. score-integrity: double records 1 → 0 ✓; `!` from ≤ −5 529 → 0 ✓ (full: 0 / 0); C11 no worse ✓ only
     after a fix — the first lost-position rule dropped recall 0.80 → 0.77 / 0.86 → 0.79 (full eval;
     the quick run showed nothing). Fixed by "a mate first found from above −9 confirms" → identical
     to v0.5.149. Lost-zone `??` precision (60k re-search) 0.82 / 0.75.
  2. no-one-tap-loss: one-tap wipes 3 → 0 ✓, double-tap skips 1 → 0 ✓, focus BODY 4/4 → Advance 3/4 +
     chapter heading 1/4 (Advance disabled at a proof) ~✓, C14 0 ✓.
  3. visible-feedback: Hint reason visible under a 3-loss streak ✓; relief note visible at 390×844 ✓,
     at 360×640 after a reload and at 1280×800 only after the reveal fix ✓; calibration contradiction
     1 → 0 ✓.
  4. mate-moment: sheet 40 ms → ~750 ms (82 ms reduced motion) ✓; sting → chime 699 ms apart ✓.
  5. coach-up (trial): Hint/tip visible without scrolling at 390×844 no → yes ✓; shorter phones only
     after the 2-line fix ✓; C14 0 ✓.
- Independent review of the merged round (4 lenses + adversarial verifiers): 10 findings, 7 real
  (2 medium: a reloaded study-line win advanced with nothing recorded; landscape margin pushed Hint
  below the fold). All fixed; their break-check found the "parked" sheet opening over a duel (fixed by
  "any input opens the sheet now"), and the last check 2 minor (a tap on a finished board, a doubled
  Escape) — fixed.
- Gates: quality:gate pass, vitest 1,287, e2e 107/107, C14 0 px (4 viewports, trial on/off), full
  eval `s9-final2-*` identical to `s8-default-*` on C1–C12. Index JS 101,135 B (was 101,287).
- Process: 5/5 kept (prediction accuracy 4/5 first time; C11 missed). Quick eval takes ~436 s.
  Workflows: playtest ~54 min, build ~105 min, fixes ~143 min, review ~40 min.

### Session 8 (Pass 157, v0.5.149) — owner asked: fix the unfinished Iota games and the Kallistos wall (gain: holdout unfinished 8→1; Kallistos traced to sampling; third-try trial 100→125/132)
- Iota: all six unfinished games were one deterministic game — skilled bot up R+P v B, lost the pawn,
  shuffled R v B (a textbook draw) to the cap; no 50-move rule, Iota 1.7 pawns down so no
  resignation. Replayed 7 candidate rules over 582 saved games: 50-move would change 3 wins + 4
  losses, threefold 4 + 8. KEPT (rule, owner asked to fix): dead draw — pawnless, ≤ 4 pieces, both
  sides armed, lead < rook, not a long win, 10 quiet moves, nothing decided this ply. Changes no
  finished result in the replay. Predicted holdout unfinished 8 → 1: met.
- Voss/Soren × novice: rook or bishop+pawn v lone king. KEPT (extends the approved resignation rule):
  a lone king facing Q/R resigns after 3 turns, search-confirmed. Voss fixed; Soren is a bot limit.
- Kallistos: clears 5/8 with 8 series; 6-series club run over all rivals puts it at 3/6 with four
  others, Helia lower (2/6). The 2-series C1 picks one by chance. NOT trimmed (would move the wall).
  TRIAL: third-try-relief (predicted ~50% rivals → 75–85%: got 100%/83%; walls 1 → 0; tries 1–2
  identical in 239/239 games).
- Review (fresh agent, code + sabotage): resignation clean; dead draw had 4 real defects (lone K v
  N+N is a lockmate win here; skewer/mate-in-1 on the 20th quiet ply ruled away; long wins ruled dead;
  undo re-recorded the draw — a rating farm) + the reason never shown + trial label. All fixed. It
  also found an older bug, fixed: the UI used chess.js `isGameOver()` (50-move rule), so a live match
  past 100 quiet plies read "Proof sealed" with a dead Hint.
- Full eval: tune identical on every check; holdout unfinished 8 → 1, skill gap 0.72 → 0.74.
- Owner verdict: third-try relief ON by default (trial id retired). Full eval with it on
  (`s8-final-*` → `s8-default-*`): walls 1 → 0 / 0 → 0; unfinished 0 / 1 → 0 / 0; skill gap and ramp
  unchanged; comebacks 0.24 → 0.20 / 0.21 → 0.19 (noise ±0.06; holdout now just under the 0.20 band).
  Bundle: index JS 101,335 of 101,376 B — 41 B headroom; the next main-chunk change needs a move.
- Process: (1) replay counts doubled because `s7-baseline-tune` and `s7-final-tune` hold the same
  games; a mid-session number was wrong (4 lost wins, really 3). (2) My first dead-draw rule ignored
  this game's lockmate rule; only the reviewer caught it. (3) Ran a subset of tests after the second
  fix and missed that it changed the first fix's flow test. Prediction for next session: running the
  full suite after each commit and counting one record file per seed set avoids both.

### Session 7 (Pass 156, v0.5.148) — one round (gain: false `!!` 327→0; board jump 62→0 px; win sheet one tap to advance)
- Baseline full eval (tune): Kallistos is the new club wall after Pass 155 (C1 1); C10 improved
  to 1.00/0.94/0 with no recap change (engine fix).
- Played: 4 parallel lens playtests with verifiers (see Strategy). Built candidates from the top
  verified issues; predictions written before each.
- KEPT (bug, C13 new): no `!!` when |eval| ≥ 5 pawns, after a forced escape from check, or for
  material already hanging on the same square. Predicted lost-position `!!` 327→0: met. 509→95
  marks; C11 unchanged. New check fails on old code (327).
- KEPT (bug/copy): loss/draw board guide ("only a win advances — Run it back"), no "Converted
  faster" after a loss, endgame advice only after 40+ moves, mated king ringed.
- KEPT (feel, C14 new): steady board header in live rival games. Predicted ≤ 4 px: 62→0 px at
  390×844, 0 px at 360×640 and 844×390 after review fixes. Old build fails C14.
- KEPT (readability/feel): verdict headline names the winner; the sheet's Advance advances one
  scene (verified in Chrome: win sheet → next passage). Sound cues for victory/defeat/solved/slip.
- TRIAL: rival-voice (bold, content). REJECTED: steady v1 (see Alternatives).
- Build: strings.ts → game-data chunk (index JS 102.0→100.6 KB gzip); CSS budget 18,400→18,700 B
  (v0.5.147 had 2 B of headroom).
- Review (fresh agents, code + live UI + harness): 11 real findings, all fixed (see commit
  "independent-review findings") incl. C13 now also judged by the deep engine and C14 verifying
  every move. Game checks after all changes: tune identical to baseline on every
  check (bot play unchanged); holdout walls 0, skill gap 0.72, ramp 0.50, comebacks 0.21, C10
  0.98/0.91/1, C11 0.97/0.82, 0.72, 0.02, **unfinished 8/297** (6 = skilled vs Iota at the 300-ply
  cap; last holdout, session 4 before Pass 155's engine fix, had 2). No old-code holdout this
  session, so the cause is unconfirmed (see Backlog 0c).
- Process: (1) first eval chain was killed by my own pkill pattern and the restarted chain died
  with its shell — launch long evals with the tool's background mode, not `&`. (2) Bundle budget
  was found only at quality:gate — run `node scripts/report-bundle-gzip.mjs` after the first UI
  change. (3) A check computed from the game's own eval (C13 v1) was true by construction; the
  reviewer caught it. Prediction for next session: running the bundle report early and judging new
  checks with an independent source will avoid one late rework each.

### Session 6 (Pass 155) — full-codebase bug & regression elimination sweep (`v0.5.147`)
- Whole-codebase audit uncovered and fixed 17 concrete player-visible bugs: Crown Engine v2 root
  aspiration fail-high window inversion (`search.ts`), Chapters V–IX Duel Archive unlock gap
  (`RewardGrantService.ts`), 4 unmapped Chapter I Duel AI profiles (`aiProfiles.ts`, verified
  across all 26 `DUEL_ROSTER` variants without growing the worker bundle), confirm-dialog `Escape`
  propagation (`confirmDialogController.ts`), `<summary>`/`[role="button"]` and open-modal
  `Enter`/`Space` guards (`globalShortcuts.ts`), resumed-Duel rematch persistence (`DuelManager.ts`),
  solved puzzle / completed calibration reload lock (`gameFlow.ts`), win-undo rating/RP farming lock
  (`gameFlow.ts`), Duel chrome reset (`.play-crawl`, `#btn-skip-ahead` in `mountApp.ts`), negative /
  fractional save index clamping (`storage.ts`, `CampaignOrchestrator.ts`), `BoardView.showLegalFrom`
  roving `tabIndex` + guard clear and Move Guard 1600 ms expiry drift removal (`boardView.ts`),
  legal-recapture hanging-piece detection (`hangingInsight.ts`), Chronicle Echo focus restoration,
  autoplay focus stability, and step-0 timeline (`rewardOverlayController.ts`, `renderDuelUi.ts`),
  Chapter Complete stale Quick Rematch guard (`showRewardBundles.ts`), promotion tactical motifs
  (`motifs.ts`), and desktop-resize empty `.board-tools` hiding (`labModal.ts`).
- Independent adversarial code review verified zero P0/P1 regressions and caught 3 P2 + 2 nit test
  and defensive improvements (exact depth-4 non-PV fail-high FEN `7k/8/8/P7/3p4/8/5B2/6K1 w - - 0 1`,
  `listFocusable(el)` visibility check in `replaceInner`, same-origin-square `showLegalFrom` guard
  test, `last?.mode !== 'duel'` on `canCampaignRetry`, and `mountBoard()` terminal-reload test) — all
  fixed. Verified via `npm run quality:gate` (1,139 tests, `index.js` `100,889 B <= 101,376 B`),
  `eval --slip-only` (`1.00 / 0.00`), and 22/22 live headless Chrome E2E checks. See
  `docs/PASS155_BUG_REGRESSION_SWEEP.md`.

### Session 5 (Pass 154) — playtest UX/gameplay fixes, C10 single-PV + back-step, wall-breaking relief & Backlog #4/#5
- Played phone (`390×844`) and desktop (`1280×800`) builds in headless Chrome: fixed Black-side &
  terminal-ply `undo()`, settled `executeAiTurn().finally()` re-emit (Playbook line 125 fixed in
  the game itself), live piece-skin redraw + captured row cache key, en passant capture highlight,
  tap-to-deselect, promotion picker focus/roving `tabIndex`/`Escape` stopPropagation, `force-reduced-motion`
  parity across board/SFX/scroll, solved non-mate & checking puzzle pills/announcements, unified
  live-region `say()` so rival replies never clobber puzzle slips, Duel puzzle-guide leak, 0-game
  grade `—`, live `.duel-odds`, live 6-piece `"Preview Skin"` swatch strip, Chronicle Echo square
  parity, Black-side `renderScene`, loss Verdict Sheet `"Run it back"` + `"Inspect board"`, and
  loss-aware `"Turning point"` (Backlog #4).
- KEPT (C10): replaced spectrum-vs-single-PV mismatch in `verifyCostliestMoment` / `lessonEngine`
  with matched-depth single-PV `scoreBest` + `-scorePosition(afterMove)` (+ `afterReply` when
  drop < 300cp), matched-depth `scoreAlternative` when the root search agrees with a collapsing
  move, honest terminal scores (`-30_000` checkmate, `0` stalemate, 50-move non-terminal), `Map`
  caching + `maxChecks = 8`, and 2-ply horizon back-step (`ply - 2`) on already-lost trace cliffs.
  Measured on 18 real club losses (Prax, Elara, Vega + held-out Voss): **18/18 accurate (1.00),
  15/18 top (0.83), 0 missed, 0 wrong** (`c8-match-elara:club#1.0` `24. Kd2 -4cp` eliminated).
- KEPT (C1 walls + Backlog #5): suppressed `memoryRamp` during active relief / Duel loss streaks,
  aligned `antiTiltRelief` onto frozen `matchReliefStreak`, and stepped `rematchRelief` `depthCut`
  monotonically (`0, 1, 2, 3`). Measured across all 5 pre-finale walls (tune Prax/Elara, holdout
  Vega/Prax/Voss): **5/5 walls now clear on Try 3** (`2→0` tune, `3→0` holdout) with Try 1–2
  bit-identical; C12 slip check stays `1.00 / 0.00`.
- Independent adversarial code review caught 3 HIGH + 4 MEDIUM issues (chapter-bundle retry leak,
  checking solved puzzles showing empty crimson pill, tautological jsdom reduced-motion test,
  uncancelled 60 ms recap timer, 50-move terminal mismatch, `checked` cache / `refScore` back-step,
  promotion roving `tabIndex` + `Escape` bubbling, hidden live-region reveal) — all fixed and
  verified via `npm run quality:gate` + live Chrome re-test. See `docs/PASS154_PLAYABILITY_RECAP_RELIEF.md`.

### Sessions 1–2 (2026-11-25/26) — summary
Built `eval/` (seeded bots on the real GameFlow, virtual clock) after fixing 4 harness bugs.
Kept: rematch relief v2 (walls 14→1 tune / 12→4 holdout), node-budget rival strength (same rival
on every device), endgame-only resignation (unfinished 7→1), Chapter I finale cap (walls 3→2).
Independent reviews found and fixed: undo exploit, draw wiping the streak, resignation lost on
reload, undo after resignation, device-dependent resign check. Owner approved all three
session-2 decisions.

### Session 4 (2026-12-01) — one round (gain: puzzle slips told 0→1.00; puzzle Hint marks the proof in 23/23 puzzles, was 20/23)
- Baseline reproduced s3c-new-tune exactly. Played Chapter I as a careless novice on a phone viewport.
- New check C12 (puzzle slip feedback): 59 of 92 natural wrong first moves lose the one-move proof;
  the guide said so in 0 (it kept naming the capture that no longer works).
- KEPT: "That move let the proof slip — Take back to try again." + Hint counts take backs; spoken
  once for screen readers. C12 recall 0 → 1.00, false alarms 0 (tune and holdout). Rejected first
  design (engine eval drop): the
  engine prefers Kd2 over the lesson's Bxd4 (B vs bare king = dead draw), so eval can't judge slips.
- KEPT: puzzle Hint marks a move that completes the proof (was the engine's favourite: Nc3 in the
  castling lesson, d4 in the fianchetto, a "checkmate" line in the luft puzzle — 3/23), using the
  authored hint text at the start (phones never showed it). Test walks all 23 puzzles.
- MEASURED: early-relief on holdout with the corrected clock (walls 3 → 0; comebacks 0.21 → 0.18).
Round 2 (owner: "continue")
- C9 re-run on the corrected clock: desktop-speed walls = phone-speed walls (Prax, Elara): gap 0.
- TRIAL (bolder, goals & progression): full-strength court seal + "Rematch at full strength" after a
  relief win (previously no way back to a beaten rival). Review found: the Advance bypass fired in
  duels (HIGH, fixed: match mode only); Reset dropped full strength under early-relief (fixed);
  Enter focused the rematch (Advance now the marked default); wording vs early relief (fixed).
- Review (fresh agent, code only): Hint/slip used "any move that meets the goal" (king walk instead
  of castling, recapturable captures) → both now use the validation tests' sound-proof rule; C12's
  reference used pure material → now the sound rule with the game's materialAdvantage, 8 slips per
  puzzle (a loose-proof sabotage scores 0.87, failing the target); `--slip-only` wiped a concurrent
  run's output → own folder; proof test uncached on every emit → cached (~7 ms once per position);
  slip not announced → spoken once; pre-existing: solved puzzle said "Black to move" → "Proof sealed".
- Final full eval, tune and holdout: every game check identical to the session start.
- Process: (1) harness read a stale payload (fixed by re-emitting; Playbook line); (2) the first slip
  judge used engine eval and was wrong for material puzzles — check the goal definition first.

### Session 3 (2026-11-27) — two rounds (gain: recap lesson 0.81→0.98 tune / 0.83→1.00 holdout; 2 UI dead ends removed; evaluator clock fixed)
Round 1
- New check C10 (recap truth). KEPT: verified recap lesson (re-check the 4 largest trace dips with a
  fixed 6k-node search incl. the position after the rival's reply; silent when nothing verifies).
  Old clock: 0.44→0.88 tune / 0.38→0.80 holdout. Corrected clock: 0.81→0.98 / 0.83→1.00, top
  0.70→0.77 / 0.72→0.81, missed 1→3 / 1→4. All game checks identical. Chosen from 9 lab variants.
- KEPT: spent puzzle → "Proof spent … Reset" + Reset on phones (found by playing Chapter I's first
  puzzle wrong). KEPT: verdict sheet opens at its top with Advance pinned (found by playing).
- TRIAL: early-relief (see Trials). REJECTED: graded C3 variants (agreed with C3; misdiagnosis).
- Review 1 (fresh agent): trial leaked into snapshot, resize re-hid Reset, lesson searched in the
  final move's frame, 1.5× wall-clock cap → all fixed. Depth-matched lesson tried → Alternatives.
Round 2
- New check C11 (ledger marks). Trial true-marks built from a lab → review 2 (fresh agent) found
  the evaluator's virtual clock charged per read, so the UI probe never passed depth 1 in any eval
  since session 1. Fixed (clock = engine nodes / 150), old vs new re-measured. On the corrected
  clock the ledger already meets C11 → true-marks code removed. Review 2's trial bugs (stale marks
  on unmarked plies, threefold read as a draw) were fixed before removal.
- Process failures: (1) the harness clock bug survived 3 sessions — nobody reviewed the harness as
  code (Strategy line); (2) a lab baseline not produced the way the game produces it (Playbook);
  (3) a sabotage test passed until a missing case was added; (4) a Python edit silently missed its
  anchor (assert anchors); (5) an interactive `git checkout -p` hung; (6) a phone-resize twin of a
  UI rule was missed until review.
- Prediction for next session: reviewing the harness alongside each new check should stop
  evaluator artifacts from steering a round (two did this session).

## Playtest notes (from the owner, dated)
- 2026-12-16 (session 9): "Yes merge, and add the save field next session" — Pass 158 merged (#183);
  the optional scored snapshot field is Backlog 00. Trial coach-up has no verdict yet.
- 2026-12-16: "Yes merge, and switch third-try relief on by default" — trial `third-try-relief` kept
  (now default, switch removed); Pass 157 merged (#182). Earlier verdicts: session-2 decisions all
  approved. Open trials (full-strength, rival-voice, early-relief) have no verdict yet.
