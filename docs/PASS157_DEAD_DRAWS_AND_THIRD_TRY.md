---
overview: "v0.5.149 (Pass 157): matches that could never end now end (a dead draw rule for pawnless no-win endings; a lone king facing a rook resigns), and the 'Kallistos wall' traced to a 2-series sample; the third try against a rival now plays at rematch relief III (measured as a trial, switched on by the owner)."
---

# Pass 157 — Games that end, and what the Kallistos wall really was (v0.5.149)

**Status:** third-try relief shipped on by default (owner approved after the trial below).

Follow-up to session 7 (Pass 156). The owner asked to fix two things the session-7 scorecard showed:
the unfinished games against Iota (holdout C5 = 8/297) and the Kallistos wall (tune C1 = 1).

## 1. Unfinished games: a dead draw rule

**Cause.** All six unfinished skilled-bot games against Iota were the same deterministic game. The
bot won material but reached rook + pawn against bishop, lost the pawn at ply 248, and then shuffled
rook against bishop — a textbook draw — until the 300-ply cap. Matches have no 50-move or
repetition rule, and Iota was only ~1.7 pawns down, so it never resigned. Nothing could end the
game; a player would have had to press Reset.

**Why not the 50-move rule.** Replaying session 7's 582 recorded bot games (tune + holdout) against
candidate rules:

| Rule | Games it would end early | Finished results it would change |
|---|---|---|
| 50-move (100 quiet plies), lone kings exempt | 8 | 3 wins and 4 losses become draws (and it misses the Iota games by one ply) |
| Threefold repetition, lone kings exempt | 13 | 4 wins and 8 losses become draws |
| 75-move | 0 | — (misses the Iota games) |
| **Dead draw (kept)** | 7 | **none** — the 6 Iota games, plus 1 game that already ended drawn (24 plies sooner) |

**Rule** (`src/app/ai/deadDraw.ts`, `isDeadDrawFen`, as kept after review). A match is a dead draw
when all hold:

- no pawns;
- both sides still have a piece besides the king (a lone king can be mated, sealed — stalemating a
  lone king is a win in this game — or the rival resigns);
- at most four pieces besides the kings, a lead under a rook (350 cp), and not one of the long wins
  (a queen against minor pieces only, two rooks against minor pieces only, the bishop pair against a
  lone knight);
- ten moves (20 plies) since the last capture;
- nothing decided this ply: the side to move is not in check, has no mate in one, and has no capture
  that wins material (a free piece, or one worth more than the piece taking it).

It reads only the position, so it is the same on every device and after a reload. A finished match
refuses player moves, and a dead draw is final over the board like a win (no take-back). The status
pill reads "Dead draw"; the announcement and board guide say "neither side can force a win". Like any
draw it does not advance the scene and does not touch the relief streak.

**Smoke (holdout, skilled vs Iota, 2 series).** Each first try now ends as a draw at ply 268 (the
offline replay predicted 268); the retries then play differently and the bot clears Iota on its third
try in both series. Unfinished 6 → 0.

## 2. A lone king facing a rook resigns

The two other unfinished holdout games were the novice bot with rook or bishop + pawn against a lone
king (Soren, Voss). Endgame resignation needed a queen's worth of material. New leg in
`rivalShouldResign`: three rival turns with only its king against a queen or rook, confirmed by the
same fixed 4,000-node search at ≥ 4 pawns lost. K+R v K scores about −570 for the rival; a rook about
to be taken scores +15, so the rival plays on. Smoke: Voss → win by resignation at ply 259. Soren stays
unfinished: its rook was traded off at once, leaving K+B+P v K, and the 1-ply novice bot never pushes
the pawn (a human, or the Hint, would). Logged as a bot limitation.

## 3. The Kallistos wall

**Cause: a sampling artifact, not a Kallistos problem.** C1 marks a rival as a wall when the club bot
clears it within 3 tries in fewer than half its series — 0 of 2 by default. Measured with more series:

- Kallistos, club, tune: cleared in 5 of 8 series (`eval/results/club8-kallistos-tune.json`; 2 of 2 on holdout). Series 0 and 1 — the two
  the default run uses — are both failures (chance of that at a 5/8 rate ≈ 14%).
- All 22 rivals, club, 6 series (tune): Helia 2/6; Kallistos, Vega, the Chapter I boss, Iota and Soren
  3/6; Nysa, Prax, Voss and Bram 4/6. Kallistos is in the pack; the 6-series run flags Helia instead.

About half of the later rivals take a club-strength player more than three tries, and which one the
2-series check calls a wall is chance. Trimming Kallistos alone would move the wall to Helia.

**Third-try relief** (built as trial `third-try-relief`; the owner switched it on by default, so the
trial id is retired and a stored copy is ignored): the third try in a row against a rival (two
losses) and later plays at rematch relief III (its easiest step) instead of II. Tries one and two are
unchanged. The dossier says "rematch relief III". Applied at read time only; nothing new is saved.

Club, 6 series, tune, trial off → on (`eval/results/club6-tune.json` → `club6-thirdtry-tune.json`;
both runs used the first version of the dead-draw rule):

| | Off | On |
|---|---|---|
| Series cleared within 3 tries (all 22 rivals) | 100 / 132 | **125 / 132** |
| Walls (cleared in < half the series) | 1 (Helia) | **0** |
| Kallistos / Helia / Iota | 3/6 · 2/6 · 3/6 | **6/6 · 6/6 · 6/6** |
| Vega / Chapter I boss / Soren / Voss | 3/6 · 3/6 · 3/6 · 4/6 | 5/6 · 5/6 · 4/6 · 5/6 |
| First- and second-try games | — | all 239 identical (first-try scores unchanged) |

Prediction written before the run: the ~50% rivals rise to 75–85%, Helia to ≥ 3/6, first tries
unchanged. Met (larger than predicted). It is a balance change for every rival's third try, so it is
a trial: the owner decides whether third tries should be this much easier. **Owner verdict: on by
default.**

## Full evaluation (trials off; `eval/results/s8-final-*.json` vs `s7-final-*.json`)

Predicted before the runs: tune identical on every check (Kallistos still the 2-series wall — its games
do not change); holdout unfinished 8 → 1 (Soren × novice), Iota's first try a draw. Met.

| Check | Tune s7 → s8 | Holdout s7 → s8 |
|---|---|---|
| C1 walls | 1 → 1 (Kallistos, same games) | 0 → 0 |
| C2 skill gap | 0.84 → 0.84 | 0.72 → 0.74 |
| C3 ramp | 0.21 → 0.21 | 0.50 → 0.51 |
| C4 comebacks | 0.24 → 0.24 | 0.21 → 0.21 |
| **C5 unfinished** | 0 → 0 | **8/297 → 1/297** (Soren × novice, K+B+P v K) |
| C10 / C11 / C12 / C13 | unchanged | unchanged |

Holdout detail: Iota × skilled — draw at ply 268, then a win on a later try in both series (was six
unfinished); Voss × novice — win by resignation at ply 259 (was unfinished). Kallistos × club still
fails tune series 0 and 1, which is the sampling issue in section 3, not a change. `quality:gate`
passes (1,179 tests); index JS 101,335 B of the 101,376 B budget (41 B headroom).

## Full evaluation with third-try relief on (`s8-final-*` → `s8-default-*`)

| Check | Tune | Holdout |
|---|---|---|
| C1 walls | **1 → 0** | 0 → 0 |
| C2 skill gap | 0.84 → 0.84 | 0.74 → 0.74 |
| C3 ramp | 0.21 → 0.21 | 0.51 → 0.51 |
| C4 comebacks | 0.24 → 0.20 | 0.21 → 0.19 |
| C5 unfinished | 0 → 0 | **1 → 0** |
| C10 recap / C11 ledger / C12 slip | within noise (different third-try games) | within noise |

Comebacks fell a little (fewer long third-try fights); holdout sits just under the 0.20 band, inside
the ±0.06 noise. Worth watching, not acting on alone.

## Independent review

A fresh agent reviewed the commits from code alone (with sabotage runs). Resignation: no defects (120
random K+Q v K positions all score ≤ −933, 120 K+R v K ≤ −546). Dead draw: four real defects, all
fixed in `fix(play): dead draw review fixes` — lone K v two knights is a lockmate win here; a skewer or
mate in one on the 20th quiet ply was ruled away; Q v two minors, R+R v two minors and B+B v N were
ruled dead; undo after a dead draw re-recorded the draw each cycle (a rating farm). Also fixed: the
dead-draw reason was never shown, and the trial labelled the fourth try as its own. It also found an
older bug, fixed in `fix(ui)`: the UI used chess.js `isGameOver()` (which applies the 50-move rule),
so a live match past 100 quiet plies read "Proof sealed", showed a "Sealed" chip, and Hint did
nothing. Not fixed (low): an in-progress save that is a dead draw under the new rule restores as a
locked, drawn board without recording the draw.

## Tests

`ai/deadDraw.test.ts` (incl. the review's counterexamples), `deadDraw.flow.test.ts` (draw recorded once,
no take-back), `ai/resignation.test.ts` and `resignation.flow.test.ts` (lone-king leg),
`lossGuide.test.ts` and `ui/applyChessUi.test.ts` (dead-draw wording; a live match past 100 quiet
plies), `rematchRelief.flow.test.ts` (third try at relief III), `trials.test.ts` (the retired trial id is dropped). Each was checked to fail with its feature removed.
