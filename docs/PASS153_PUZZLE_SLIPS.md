---
overview: "v0.5.145: a teaching puzzle says when one wrong move let its proof slip, and its Hint marks the move that completes the proof."
---

# Pass 153 — Puzzles that tell you when the proof slipped (v0.5.145)

Session 4 of the improvement loop (`IMPROVE.md`). Found by playing Chapter I's puzzles as a careless
new player on a phone viewport.

## 1. "That move let the proof slip — Take back to try again."

Every teaching puzzle is a one-move proof (`chapters.validation.test.ts` enforces it). After a wrong
first move the archive replies and the puzzle plays on — and the goal line kept pointing at a
capture or square that no longer worked. In the very first puzzle, 1. Bd2? Ke7 leaves no capture that
wins the knight, but the board still said "Take the loose knight on d4 with the bishop."

Now, when it is the player's turn and no legal move reaches the goal any more, the guide says the
proof slipped and to take back (Take back already undoes the move and the reply in one tap), and Hint
says how many take backs bring the proof back. Nothing else changes: play-on, Take back, Reset and
"Proof spent" (board over) work as before.

**Measured (new check C12).** For every puzzle the evaluator plays up to four seeded non-solving first
moves, lets the archive reply, and compares the guide with its own reference goal test.

| C12 | Before | After |
| --- | --- | --- |
| Slips that lost the proof and were called out (59 of 92 wrong moves, tune) | 0.00 | 1.00 |
| Moves that did not lose it but were called out | 0.00 | 0.00 |

The check and the game share the definition ("no legal move reaches the goal"), so it proves the
wiring and guards against regressions rather than judging the rule.

A first design judged slips by an engine-eval drop. It fails on material puzzles: the engine scores
bishop-against-bare-king as a dead draw, so it prefers 1. Kd2 to the lesson's 1. Bxd4+.

## 2. The puzzle Hint marks the proof

Hint marked the engine's favourite move, which is not always the lesson: in Chapter I's castling
puzzle (the game's second) it marked Nc3 — "Develop a minor piece toward the centre"; the fianchetto
and luft puzzles also pointed away from their goals (3 of 23). Phones also never showed the puzzles'
authored hints, which the phone layout folds away.

In a puzzle, Hint now marks a legal move that reaches the goal (the engine's choice when it is one),
and from the opening position it says the puzzle's own authored hint, e.g. "Short castle: the king
moves two squares toward the h-rook." A test walks all 23 puzzles.

## 3. Trial early-relief on held-out seeds

Re-measured on the corrected evaluator clock (off → on, held-out seeds): walls 3 → 0, club first-try
score 0.16 → 0.32, tries per rival 2.8 → 2.05, comebacks 0.21 → 0.18. Still off by default.

## Tests

`gameFlow.ai.test.ts`: slip message and take-back count (one and two misses; a still-winning capture
is not called a slip), and every puzzle's Hint completes its proof in the authored words. Both were
checked to fail with the feature removed.
