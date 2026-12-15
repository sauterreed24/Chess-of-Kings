---
overview: "v0.5.148 (Pass 156): honest move marks and loss text, a board that no longer jumps between moves, a verdict sheet that names the winner and advances in one tap, outcome sound cues, and the off-by-default rival-voice trial."
---

# Pass 156 — Honest feedback and a steady board (v0.5.148)

Session 7 of the improvement loop (`IMPROVE.md`). Every change here came from four
parallel phone/desktop playtests of the built game (novice, returning player,
keyboard and screen reader, art and feel), each finding checked by a second agent,
and every kept change went through an independent adversarial review.

## Player-visible changes

- **No more `!!` for losing moves.** In the evaluator's games, 509 moves were marked
  brilliant (4.8 per 100 player moves) and 327 of them came after the player was
  already lost: for example "Kd1!!" one move before mate, with the coach saying
  "Brilliant. Keep asking forcing questions." A brilliant mark now needs all of these:
  - the game is undecided (|eval| < 5 pawns before the move and > −5 after it);
  - the move was not a forced escape from check;
  - the move itself offers the material. Material already hanging on the same square
    does not count.

  Result: 95 marks (0.9 per 100 moves), none in lost positions (`src/app/moveGrading.ts`,
  `hangingBeforeMove` in `src/app/hangingInsight.ts`).
- **Honest text after a loss.**
  - The board guide no longer says "Continue when Advance appears" after a lost or
    drawn match. It says "Match lost — only a win advances. Run it back to try again."
  - The recap no longer praises "Converted faster" after a loss. It counts moves, not ply.
  - The mentor calls a game an endgame only after 40 or more moves.
  - The mated king keeps its crimson ring.
- **The board stays put.** On a phone, the board moved about 40 px on every move as the
  Thinking pill, dossier and pulse lines appeared and disappeared above it. During a live
  rival game the header now keeps its rows laid out:
  - the pill becomes screen-reader-only and is still a live region;
  - "Reading the board… — Amara" replaces it for sighted players;
  - the guide reserves two lines (three under 380 px);
  - captured pieces stay on one line.

  Measured with the new C14: 62 px → 0 px over 6 moves at 390×844, and 0 px at
  360×640 and 844×390.
- **The verdict sheet says who won.** The headline reads "Victory over Amara",
  "Defeat — Amara wins" or "Drawn with Amara". All three used to say
  "Rewards/Result/Verdict Inscribed".
- **The verdict sheet's Advance advances.** It used to only close the sheet, and the real
  Advance sat about 1,300 px further down a phone screen. It now advances the campaign scene.
  It does not advance in duels or while a chapter prompt is pending. "Inspect board" after
  a loss still only closes the sheet.
- **Sound cues:** a rising phrase for a victory, a falling one for a defeat, a chime for a
  solved proof and a low note for a slipped proof. They use the existing sound toggle and
  the reduced-motion envelope.

## Trial (off by default)

- `?try=rival-voice`: the rival speaks in their own words during the game.
  - It uses the rival's "audacious" lines when, across your move and their reply, they
    came out a minor piece or more ahead or you blundered.
  - It uses their "punished" lines when you came out ahead.
  - At most one line every 6 plies, never the same line twice in a game.
  - It changes text only, so the evaluator's numbers are the same on and off.

## Evaluator

- **C13 honest praise** (`eval/score.mjs`, `eval/recapTruth.eval.ts`) counts `!!` marks
  per 100 moves and those given when the game's eval had the player at −5 pawns or worse.
  It also counts, by the 30k-node deep judge, sampled `!!` marks that were already lost or
  that truly cost a pawn.
- **C14 board stability** (`eval/boardJump.mjs`, needs `vite preview`) measures board
  movement across 6 verified moves on a phone. It reports viewport and page movement
  separately. Run it at other sizes with `C14_VIEWPORT=360x640|844x390`.

## Build

- The UI copy module (`src/data/strings.ts`) moved into the `game-data` chunk, so the
  index JS is 100.6 KB gzip, under its 101.4 KB budget.
- The CSS budget went from 18,400 to 18,700 B. v0.5.147 used 18,398 B, and the
  steady-header and headline rules need about 210 B.

## Testing notes

- `npm run lint`, `npm run typecheck` and `npx vitest run src` all pass: 104 files,
  1,158 tests.
- New tests: brilliant rule (lost position, forced escape from check, already hanging),
  `hangingBeforeMove`, loss and win board guide, mated-king ring, steady header,
  verdict headline and one-tap Advance, draw and loss recap wording, and rival-voice lines.
  Sabotage was checked for the brilliant floors, the escape-from-check rule and the loss guide.
- Full `npm run eval` (tune): every game check is identical to the session baseline, so
  bot play did not change. See `IMPROVE.md` for holdout and trial runs.
