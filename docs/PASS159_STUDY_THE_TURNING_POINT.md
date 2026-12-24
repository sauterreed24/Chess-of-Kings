---
overview: "v0.5.151 (Pass 159): after a loss you can replay the game from its costliest move, a reload keeps the verdict and the score, rewards and records say what is true, pieces can be dragged, Back and Escape step out one thing at a time, and story passages are read by the page."
---

# Pass 159 — Study the turning point (v0.5.151)

**Status:** shipped. Session 10 of the improvement loop (`IMPROVE.md`).

## 1. Try again from the costliest move

The verdict sheet already named the move that cost a lost or drawn game the most. It now has a
button beside that line, **Try again from move N**, which puts the board back to just before it.
The rest is a study line: the game stays scored as it was (Pass 158), and the board guide repeats
the lesson. *Run it back* still starts a new, scored game.

## 2. The save knows a game was scored

`inProgress` has two new optional fields, written with the snapshot:

- `scored?: 'win' | 'loss' | 'draw'` — this game's result is already on the record;
- `study?: true` — the board is on a line played after it.

A study line taken back from a *draw* or a *duel loss* and reloaded before it ended used to come back
as a fresh game that could count again. The save key and version are unchanged. A save without the
fields is read as before (the result is inferred), and an unknown value is ignored.

History entries also keep `ratingDelta` and `turningPly`, both optional. A reload used to show a rating
change of 0 and no lesson, and could name another turning point than the one shown the first time.
(The lesson is worked out again after a reload, so a long game may name another of its costly moves.)

## 3. Things that are true

- The rival takes a mate in one even while following an opening script.
- Amara's first reward is a duel dossier. It was a piece skin every player already had.
- The Duel record counts campaign games against the same rival.
- "Sealed" no longer means both locked and finished: a file you cannot open is *locked*.
- Titles and archive notes, once shown only as they were won, are kept in a fold on the Chapters
  screen.
- Amara no longer says after the game that they castled: in many games they never do.

## 4. Hands

- **Drag** a piece with a mouse or a finger. Tap-tap, Move Guard and the promotion choice work as
  before. A drop on a square the piece cannot reach puts it back, still selected. The page scrolls
  from any square that is not one of your movable pieces.
- **Back** (Android, browser) closes a dialog, then a sheet, then puts a selected piece back, then
  asks before leaving the board. It used to leave the game.
- **Escape** puts a selected piece back before it offers to leave.
- The promotion choice follows its square when the phone is turned.

## 5. Reading

- The Advance button reads **Read on** while part of a new passage is still below the fold, and
  scrolls a page. A passage already read advances at once.
- Landscape phones showed about one line of story. They now show about seven, with the buttons beside
  the text. Short phones drop the chapter motto for the same reason.
- A passage opens with focus on its text (or on the board), not on "Chapters", where Enter left.
- Screen readers hear your own moves as well as the rival's. Two regions that repeated the turn were
  removed.

## 6. Look

Title: the main action comes before the facts, which no longer look like buttons; the diagonal
streaks are gone; the letters of "The" no longer collide. Board: soft light on the squares, file
letters in front of the pieces, focus and last-move rings that show on cream, no empty pills for
captured pieces, and a Prove button that is not gold until it works.

## Deliberately left

- An opening script may still ignore a hanging queen: scripts are the rival's character, and only
  mate in one overrides them.
- The `coach-up` trial and the early-game ramp wait for the owner's verdict.

## Testing

See the pull request for the numbers. New: `boardDrag.test.ts`, `backButton.test.ts`,
`scriptMate.flow.test.ts`, `honors.test.ts`, more in `scoreOnce.flow.test.ts`,
`storage.migration.test.ts` and `mountApp.play.smoke.test.ts`, and five Playwright tests ("PASS 159").
Each new rule was broken on purpose once to see its test fail.
