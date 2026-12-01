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

Now, when it is the player's turn and no *sound* proof is left — the rule the validation tests hold
every puzzle's opening to: mate; a material win that survives every reply; a piece placed where no
reply takes it; a king goal reached by castling — the guide says the proof slipped and to take back (Take back already undoes the move and the reply in one tap), and Hint
says how many take backs bring the proof back. Screen readers hear the slip once. Nothing else
changes: the game still seals on any move that meets the goal, and play-on, Take back, Reset and
"Proof spent" (board over) work as before.

**Measured (new check C12).** For every puzzle the evaluator plays up to eight seeded non-solving
first moves, lets the archive reply, and compares the guide with a reference sound-proof rule
written separately in the harness (using the game's own material function).

| C12 | Before | After (tune / held-out) |
| --- | --- | --- |
| Slips that lost the proof and were called out (140 / 141 of 184 wrong moves) | 0.00 | 1.00 / 1.00 |
| Moves that did not lose it but were called out | 0.00 | 0.00 / 0.00 |

The rule is shared by design, so the check mostly guards the wiring; a version that accepts loose
proofs (king walks, recapturable captures) scores 0.87 and fails it. Every other check is identical
before and after on both seed sets.

A first design judged slips by an engine-eval drop. It fails on material puzzles: the engine scores
bishop-against-bare-king as a dead draw, so it prefers 1. Kd2 to the lesson's 1. Bxd4+.

## 2. The puzzle Hint marks the proof

Hint marked the engine's favourite move, which is not always the lesson: in Chapter I's castling
puzzle (the game's second) it marked Nc3 — "Develop a minor piece toward the centre"; the fianchetto
and luft puzzles also pointed away from their goals (3 of 23). Phones also never showed the puzzles'
authored hints, which the phone layout folds away.

In a puzzle, Hint now marks a sound proof move (the engine's choice when it is one). From the opening
position it says the puzzle's own authored hint, e.g. "Short castle: the king moves two squares
toward the h-rook."; later, the lesson's goal line. A test walks all 23 puzzles.

## 4. Trial (off by default): `?try=full-strength` — a court seal

The bolder idea of the session, from a new area (goals and progression). Rematch relief makes many
campaign wins eased ones, and after a win there was no way back to that rival. With the trial on:

- After a campaign win with relief, the verdict sheet reads "Won against rematch relief II. Beat
  Edred at full strength for the court's seal — the win already stands." and offers **Rematch at
  full strength** (Advance stays the default action for Enter).
- The rematch plays the rival as authored (no relief, and no early relief if that trial is on too),
  through Reset, until the game ends. Winning it — or any win without relief — reads "Full-strength
  seal — Edred beaten as authored."
- It never traps progress: a match scene with a recorded win can always be advanced (campaign match
  mode only). Nothing new is saved; rematches are ordinary games in match history.

Bots never press the button, so the evaluator's numbers are the same with the trial on and off;
this one is for the owner to judge by play.

## 5. Device gap (C9) on the corrected clock

At desktop speed (350 nodes/ms) the club bot meets the same two walls (Prax, Elara) as at the
reference phone speed: gap 0. Rivals are the same opponent on every device.

## Independent review

A fresh agent reviewed the commits from code alone. It found the Hint and slip test accepting loose
"proofs" after a wrong move (a king walk instead of castling, a capture the reply wins back) — both
now use the sound-proof rule; the C12 reference counting pure material where the game uses its full
evaluation — fixed; `--slip-only` deleting a concurrent run's output — own folder; the proof test
running on every screen update — cached per position (~7 ms once); the slip not reaching screen
readers — spoken once; and, pre-existing, a solved puzzle reading "Black to move" — now "Proof
sealed".

## 3. Trial early-relief on held-out seeds

Re-measured on the corrected evaluator clock (off → on, held-out seeds): walls 3 → 0, club first-try
score 0.16 → 0.32, tries per rival 2.8 → 2.05, comebacks 0.21 → 0.18. Still off by default.

A second review covered the full-strength trial: its "already won" Advance rule also fired in a
duel started while the won scene was current (fixed: campaign match mode only); Reset mid-rematch
dropped full strength when early-relief was also on (fixed); Enter focused the rematch button
(Advance is now the marked default); the card's relief name disagreed with the dossier under early
relief (fixed).

## Tests

`gameFlow.ai.test.ts`: slip message and take-back count (one and two misses; a recapturable capture
is a slip, a safe one is not; a king walk is not the castling lesson), and every puzzle's Hint
completes its proof in the authored words; `applyChessUi.test.ts`: the slip is spoken once. Each was
checked to fail with its fix removed.
