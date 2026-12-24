---
overview: "v0.5.153 (Pass 161): every rival and speaker has a carved portrait; \"Practice your mistakes\" turns costly moves from your own games into positions to solve; clean dark panels, lit in each chapter's color."
---

# Pass 161 — Faces and mistakes (v0.5.153)

**Status:** shipped. Session 12 of the improvement loop (`IMPROVE.md`). The owner asked for more, both
visuals and gameplay.

## 1. Faces

No character had a face. All 23 now have a cameo: a
profile carved in pale stone on colored ground, in a gilt ring (`src/data/art/cameos.ts`). They are
drawn from shared parts as SVG, about 6 KB gzip together, with no image files.

- **Dialogue** — beside each line. The archive's narrator and the system have emblems.
- **The live board** — the rival sits beside their dossier. The face follows the evaluation: pleased
  when they are 1.5 pawns up, grim when you are. The board does not move for it.
- **Match card, ladder, Duel Archive, verdict, chapter cards** — a rival you have not beaten yet is a
  dark silhouette on the chapter cards and in the Duel Archive.

Portraits are decoration to a screen reader (`aria-hidden`); the names were already in the text.

## 2. Practice your mistakes

After each scored game the moves that look costliest (up to three) are noted, and a worker checks them
with the engine. A position is kept when the better move would have changed the game: it cost 1.5
pawns or more, the position was not already lost, and it was not still won. A missed forced mate is
always kept. Games finished before this version are read too, as far as their saved moves go
(campaign games only: the save does not say which color you had in a duel).

The button is on the title and Chapters screens once there is something to practice.

1. The rival's move is played on the board, and you are told what you played and what it cost.
2. You find something better. Any move within 0.6 pawns of the best counts.
3. A weak answer is met by the reply that punishes it, on the board and in words. Try again, or see
   the answer. Hint points at the piece.
4. A position you missed comes once more at the end, and again the next day. One you found at the
   first try rests 3 days, then 10, and is retired after the third.

| Part | File |
|---|---|
| Noting, checking, scheduling, storage | `src/app/practice/practiceStore.ts` |
| Fixed-budget scoring (20,000 nodes) | `src/chess/judgeMoves.ts` |
| A worker of its own, with a main-thread fallback | `src/app/practice/judgeHost.ts` |
| The session's positions, background checks | `src/app/practice/practiceKeeper.ts` |
| The screen, loaded on demand and cached for offline | `src/app/practice/practiceScreen.ts`, `practice.css` |

- It has its own storage key, `calculus-of-kings-practice-v1`. **The save is not touched.** A new
  chronicle clears both.
- Its worker is separate from the rival's, so a rival's search memory (and so its play) is unchanged.
- It never touches ratings, records or the campaign.

## 3. Cleaner screens

- One plain dark surface for every large panel in place of layered gold and blue glows behind text,
  with a Greek key along the top edge.
- Each chapter has its own light: its card, title bar and panels share one color. Tests hold small
  gold and grey text to WCAG AA (4.5:1) on all of them.
- The verdict opens with the rival's face and their last words; grade, turning point and result sit in
  one row under the arc.
- Tab leaves any board in a dialog in one step (it used to visit all 64 squares).
