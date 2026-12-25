---
overview: "v0.5.154 (Pass 162): an illustrated place for every chapter and the title, boards cut from each chapter's own stone, and a review that steps through your finished game and shows the better move wherever you slipped."
---

# Pass 162 — Places and game review (v0.5.154)

**Status:** shipped. Session 13 of the improvement loop (`IMPROVE.md`). The owner asked for more, both
visuals and gameplay.

## 1. Places

The story describes its rooms closely, but every chapter looked the same. Now each has its picture,
drawn from the text: rain on Reed's window, the scholars' colonnade, the forge, the professor's tall
windows, the caravan roads that go around an empty centre, desks and clocks, gears behind glass, the
practice hall at dusk, the city of towers, the engine. The title has the harbour with its lighthouse.

- **Where** — behind story passages, on the chapter cards, and at the head of the title. Boards keep a
  plain dark room, so nothing is drawn behind a move.
- **How** — `src/data/art/places.ts` draws layered SVG silhouettes from shared parts: 11 pictures, 8 KB
  gzip, no image files. `src/app/ui/places.ts` turns each into an image once and hands it to
  the styles (`ui/places.css`). It loads after the screen is up and is cached for offline. Without it
  every screen is complete, only plainer.
- They are still, hidden from screen readers, and never under text without a plate or a dark fade. The
  gold line over a chapter's title is gone: the bar above already said it.
- On screens up to 800 px tall a chapter opens with the compact title line, so the text keeps its room.

## 2. Stone

Each chapter's board has its own dark squares: slate, lapis, terracotta, grey marble, malachite, amber,
teal, porphyry, amethyst, old gold (`--stone` in `src/style.css`). A duel is played on the board of the
rival's own chapter. The veins are now plain light and shadow, so they suit any stone.

## 3. Review the game

The verdict sheet named one lesson. **Review the game** steps through all of it.

1. It opens on the sheet's lesson, or on the first position when there is none.
2. Arrow buttons, arrow keys, Home and End, a slider, or a finger on the evaluation curve move through
   the game. Each of your moves gets a verdict: the strongest, good, playable, or what it cost.
3. **Next mistake** jumps between the costly moves, which are marked on the curve.
4. **Better move** takes the move back and plays the stronger one, with the rival's best answer in words.
5. **Play from move N** puts the live board there as a study line. The result stands, as it does for a
   take-back. After a win it is not offered: a win is final.

Back or Escape returns to the verdict sheet, on the button that led there.

| Part | File |
|---|---|
| What is said about a move; which are mistakes | `src/app/practice/reviewGame.ts` |
| The screen, loaded on demand and cached for offline | `src/app/practice/reviewScreen.ts`, `review.css` |
| The game and the study line | `GameFlow.reviewGame()`, `GameFlow.studyFrom()` |
| A sheet that leads back to another | `onBack` / `dismiss` in `src/app/rewardOverlayController.ts` |

- Moves are judged by the practice worker on a fixed budget (20,000 nodes per search), the likeliest
  mistakes first, and the move being looked at before the rest. Where there is no worker only the four likeliest are judged, and the heading says how many were.
- A mistake costs 1.2 pawns or more, or allows or throws away a forced mate. In a decided game (nine
  pawns or more either way) a little more or less is not called one.
- The move the sheet named is described in the same words in both places, unless this deeper look finds
  that the sheet's better move was not better. Then the review shows the real one.
- The move that wins the game is never called a mistake. Sealing the king is a win here, though an engine
  calls it a draw.
- Nothing is saved. Ratings, records, the campaign and the practice store are untouched.

## 4. Tests

- `reviewGame.test.ts`, `places.test.ts`, and cases in the overlay, verdict sheet and score-once suites.
- `e2e/review.spec.ts`: the whole review at 390×844, 360×640, 844×390 and 1440×900 (board never moves,
  44 px targets, all controls in view), Back, Tab, a won game, the places, and offline.
