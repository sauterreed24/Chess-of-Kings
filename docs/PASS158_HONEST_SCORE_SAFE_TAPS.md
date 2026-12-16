---
overview: "v0.5.150 (Pass 158): one game is scored once (a take-back after a recorded result is a study line), no '!' in lost positions, no one-tap loss of a live game or a story passage, the rematch-relief handicap and the Hint reason stay visible, the verdict sheet lets the final move land, and an off-by-default trial lifts the coach line and Hint/Take back under the board on phones."
---

# Pass 158 — Honest score, safe taps (v0.5.150)

**Status:** shipped fixes plus one trial (`?try=coach-up`, off by default).

Session 9 of the improvement loop (`IMPROVE.md`). Five lens playtests (novice on a phone, returning
player, keyboard/screen reader/small screens, feel/look/sound, break-it) each with a verifier found
49 issues, 46 verified real. Five candidates were built in parallel worktrees, each attacked by an
independent break-it reviewer, merged, fixed, reviewed again across four lenses (state, UI, layout,
save compatibility/tests) with adversarial verifiers, and fixed again.

## 1. One game, one score

**Problem (verified live).** After a mate, Take back and get mated again: the game was recorded
twice (two losses, the rating hit twice, rival memory 2 games). A later win on that line counted.

**Now.** Each game is scored once. Take back still works after a loss or a draw, so the game can be
studied, but the board guide says *"Study line — this game is already scored as a loss. Run it back
for a new game."* On a study line:

- a second mate records nothing (no history entry, rating, rival memory or relief change);
- mating the rival does not count: no Advance, no rewards, no verdict sheet;
- the end of the line reads **Study line** in the turn chip, plays no victory/defeat sting, and the
  announcer reads the study-line guide (not "Match lost to …");
- Run it back starts a fresh, scored game; so does Reset.

**Reloads** need no save-format change:

- a saved finished board counts as recorded only when the latest history entry for this scene (or
  duel variant and opponent) has the same result and move count; otherwise it is a study line of
  that entry (draw → take back → mate → reload stays a draw);
- an unfinished match whose saved relief streak is lower than the one the history implies is a study
  line of the loss recorded since it started (both sides compared under the history cap of 120).

Known gap (documented in `restoreScoredOutcome`): an *unfinished* study line from a recorded draw,
or from a duel loss, reloads as an unscored game. Closing it needs a new snapshot field.

## 2. Honest marks in lost positions

**Problem.** The eval bar clamps at ±12 pawns and the ledger graded from the clamped value, so in a
lost game every move "lost 0" and got `!` (529 such marks in the quick tune games).

**Now** (`src/app/moveGrading.ts`):

- Grading reads the raw probe score, clamped to [−30, +12] pawns from the mover's side (the winning
  side keeps the bar's cap, so converting a won game is not nitpicked).
- No `!`/`!!` when the position before or after the move is ≤ −5 pawns.
- In a lost position (≤ −5) a `?`/`??` needs confirmation, else it is capped at `?!`: the move allows
  mate next move; or the probe still read material before (above −9) and finds a mate after; or the
  probe reads material on both sides and the move hangs material (≥ 1.6), loses ≥ 1.2 pawns, or starts
  above −8.

Measured (full evaluator, both seed sets, 30k-node judge for C11):

| Check | v0.5.149 tune / holdout | v0.5.150 tune / holdout |
|---|---|---|
| `!`/`!!` on moves from lost positions | 529 / — (quick tune) | **0 / 0** |
| C11 blunder / mistake precision | 0.93 / 0.83 · 0.97 / 0.83 | 0.93 / 0.83 · 0.97 / 0.83 |
| C11 recall (≥ 3-pawn moves marked) | 0.80 · 0.86 | 0.80 · 0.86 |
| C11 false alarms | 0.01 · 0.02 | 0.01 · 0.02 |
| `?`/`??` in lost positions | — | 347 / 346 |
| Lost-zone `??` that a 60k-node re-search confirms (≥ 1.5 pawns) | — | 0.82 / 0.75 |

The first version of the confirmation rule cost C11 recall (0.80 → 0.77 tune, 0.86 → 0.79
holdout): seven real blunders were material before and a long mate after. The "mate first found from
above −9" clause restored all seven; 5 of the 23 marks it adds are moves where the deep judge already
saw the mate (drop 0). Trade-off kept: a move that improves a lost position but stays below −5 gets
no `!`.

## 3. No one-tap loss

- **Reset asks first** in a live match or duel ("Start this game over? … Keep playing / Start over"),
  not in puzzles or calibration.
- **"Restore Stable" is gone** (a second one-tap wipe). The restored-game strip reads *"Game restored
  where you left off."* with an OK button; Start over clears it.
- **Take back and Hint keep their slots** while the rival thinks (Reset no longer stretches into Take
  back's place).
- **One tap moves one passage.** A second Advance press within 400 ms (monotonic clock) is ignored,
  also on the chapter-complete and verdict sheets, so a double tap cannot skip a passage or close a
  sheet unseen. A double press on dialogue still being revealed only reveals it.
- **Focus stays on Advance** after Advance and after the sheets close (the chapter heading when a
  proof disables Advance), instead of falling to the page body.

## 4. Feedback a struggling player can see

- **Mentor insight only before the first move.** After three losses a "stability protocol" line used
  to replace every coach tip and the Hint reason for the whole game; now the Hint reason and move tips
  own the coach slot once play starts.
- **Rematch relief is visible.** The note sits after the rival's name in a two-line dossier, and the
  scene reveal keeps the dossier under the lab bar while the board still fits (always on phones; on
  desktop in relief games, so elsewhere the ledger end still meets the fold). The verdict sheet says
  *"Next try: Amara plays at rematch relief I."* and, after a relieved win, *"This game: Amara played
  at rematch relief III."*
- **Calibration** no longer says "Proof sealed" and "Black to move" together: *"All 4 moves recorded.
  Advance to continue."*

## 5. The mate moment

- The verdict sheet opens about 0.75 s after a game-ending move, once the piece has landed (it opened
  at 40 ms, under the flying piece). Under reduced motion it opens at once.
- Any board or leave input during that beat (Advance, Reset, Take back, Run it back, Escape,
  Chapters, Title, Duel, a square) opens the sheet at once and does nothing else, so rewards are never
  lost and a sheet never opens over another game. A held or doubled Escape cannot close it within
  400 ms. If a dialog is open when the beat ends, the sheet waits for it.
- The reward chime follows the victory/defeat sting about 0.7 s later instead of clashing.

## 6. Trial: `?try=coach-up` (off by default)

On phones, in a rival game, the coach line and Hint/Take back sit directly under the board instead of
below the fold. The tip is a fixed two-line box (full text for screen readers) whose space stays
reserved, so the tray and ledger below do not move between plies. While the rival thinks, Hint and
Take back hide and Reset fills the tools row; the tip stays under it.

| 390×844 | Off | On |
|---|---|---|
| Hint / Take back | 861–905 (below the 844 fold) | 704–748 |
| Coach tip | 995–1033 | 753–792 |
| Hint press scrolls the board away | yes (553 px) | no |

Also fits at 375×667, 390×664 and 360×640 (Hint row and a two-line tip above the fold). In a non-relief
game on short phones the dossier then opens under the lab bar (−29 px at 360×640); in relief games the
dossier wins. Compare: is the coach line worth reading now that you can see it?

## Evaluator

- `eval/score.mjs` prints `!`/`!!` and `?`/`??` counts on moves from lost positions (C13 second line,
  `lost.bang` / `lost.flagged` in `--compare`).
- `eval/boardJump.mjs` (C14) reports `dossierBelowBarPx` and fails if the dossier opens under the bar
  (relief games always; others when the coach tip is not lifted).

## Testing notes

- `npm run quality:gate` passes (lint, typecheck, deterministic tests, UI smoke, build, pages
  assertions, bundle budgets). Index JS 101,135 B gzip (budget 101,376; fixed copy moved to the
  `game-data` chunk), CSS 18,662 B (budget 18,700).
- Vitest 1,287 passed. Every behaviour fix has a test that fails with the fix reverted.
- Playwright smoke `e2e/play-smoke.spec.ts` 107/107 (Advance presses go through one gate-aware
  helper; the recovery test checks the new strip).
- C14 board stability: 0 px at 390×844, 360×640, 844×390 and 667×375, trial on and off.
- Full evaluator tune + holdout (`eval/results/s9-final2-*.json`): every check identical to v0.5.149
  except the new lost-position lines.
- Save format unchanged; older save shapes load (tested with optional fields stripped).
