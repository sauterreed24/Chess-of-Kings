---
overview: "v0.5.152 (Pass 160): moves are smooth because nothing redraws the whole board any more; new pieces on a larger board that never shifts; you can pick up a piece while the rival thinks; Take back and replays glide."
---

# Pass 160 — The board is the room (v0.5.152)

**Status:** shipped. Session 11 of the improvement loop (`IMPROVE.md`). The owner asked for better
graphics, no lag on moves, and very good play.

## 1. Why moves lagged

A 60 px `filter: drop-shadow` sat on `.board-stage`, the box around the board. Changing one square
made the browser draw the whole board again through that blur. Animated `box-shadow`s, drifting
blurred backgrounds and `backdrop-filter`s did the same on a smaller scale.

| Measured in Chromium | Before | After |
|---|---|---|
| Drawing work for one changed square, phone | 870 ms | 79 ms |
| The same, 1440×900 at 2x | 2,085 ms | about 200 ms |
| Tap to response, phone slowed 4× | 200–280 ms | 72–120 ms |
| Longest frame during a move, phone slowed 4× | 133–183 ms | 33–66 ms |

Rules that keep it so (tested in `reducedMotion.test.ts`):

- no `filter` or `backdrop-filter` on anything that holds the board;
- an endless animation may change only `opacity` or `transform`;
- squares have no transitions.

Also: the piece that moves is the real piece, carried by `transform` alone (no stand-in to swap back);
the hanging-piece check is faster; the panels update after the move is painted.

## 2. New look

- All six pieces redrawn in one style, in all four sets, with shared gradients (`#pc-*` in
  `shellMarkup.ts`) and an outline that reads on both square colours.
- The board is larger: 291 → 327 px on a 390 px phone, 341 → 490 px at 1280×800, 590 px at 1440×900.
- Wide screens show story, board and live panel side by side. From 961 to 1199 px (tablets on their
  side) the board and panel fill the screen and the story follows below.
- Captured pieces overlap in one row with the lead in material (`+3`).

## 3. A board that holds still

The board does not move by a pixel from the first move to the verdict, in rival games, lessons and
puzzles (it jumped 27 px in lessons and 44 px at the end of puzzles on phones). The page no longer
scrolls 1,300 px behind the verdict sheet. When a board is won, **Advance** comes to the foot of the
screen on phones and tablets.

## 4. Play

- **Pick up early.** While the rival thinks you can pick up one of your pieces, by tap, drag or
  keyboard. Its targets show the moment the reply is in, and one tap then plays the move. Nothing can
  be played before the reply, so a surprise cannot make you blunder (this is not a premove).
- **Take back** walks the pieces home. Stepping through a replay glides too, on a larger board.

## Deliberately left

- The `coach-up` trial still waits for the owner's verdict.
- A finished duel loss shows its sheet again after a reload.

## Testing

See the pull request for the numbers. New Playwright tests: one unbroken glide, picking up while the
rival thinks, and a proved board that stays put at three sizes. Not tested on a real phone or in Safari.
