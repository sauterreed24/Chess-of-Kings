/**
 * Engine-truthful move grading.
 *
 * Both evaluations bracket exactly one move and come from a (shallow)
 * engine search, so the score after the move already accounts for the
 * opponent's best reply. Consequences:
 *  - a capture that loses the queen to the recapture grades as the
 *    blunder it is (static counting used to call it "brilliant");
 *  - a sound sacrifice — material offered while the engine still
 *    approves — finally earns 'brilliant' instead of 'blunder'.
 *
 * All scores are centipawns from the mover's perspective, as the probe
 * returned them (not the eval bar's ±12-pawn display clamp).
 */
import type { MoveQuality } from './gameFlow'
import { MATE, MATE_BOUND } from '../chess/engine'

export interface MoveGradeInput {
  /** Engine eval of the position before the move, mover's perspective. */
  povBefore: number
  /** Engine eval after the move (opponent to play), mover's perspective. */
  povAfter: number
  /**
   * Material the move leaves en prise for the opponent (net static gain
   * of their best capture), 0 when nothing hangs. Used for the
   * sacrifice → 'brilliant' upgrade.
   */
  offeredGain: number
  /**
   * Material that was already en prise before the move (same measure,
   * as if the opponent were to move in the starting position). Only the
   * material the move itself offers counts toward 'brilliant'.
   */
  offeredBefore?: number
  /** The mover was in check: a forced escape is never a sacrifice (a fork with
      check leaves the forked piece hanging after any king move). */
  inCheckBefore?: boolean
}

/** Still clearly winning after the move: soften harsh labels. */
const WINNING_MERCY_CP = 350
/** Material offer large enough to read as a real sacrifice. */
const SACRIFICE_GAIN_CP = 150
/** No 'brilliant' once the game is already decided; no '!' at all once lost. */
const BRILLIANT_CEILING_CP = 500
/* Grading range. The losing side is graded down to a floor below any material
   count (mate-bound scores land there), so a piece hung at -15 still shows as
   lost material instead of 0 under the bar's ±1200 clamp. The winning side
   keeps the bar's cap: converting a won game is not nitpicked. */
const GRADE_FLOOR_CP = -3000
const GRADE_CAP_CP = 1200
/* Once lost, the 3-ply probe is at its noisiest (deep re-search, s9 review):
   a '?'/'??' there needs confirmation, else it is capped at '?!'. Confirmed:
   the move allows mate next move, or — while the probe still reads a material
   score — it hangs material (findHangingPiece's floor), drops >= 1.2 pawns, or
   the position is not yet deeply lost (above -8, where small drops still
   hold up). A longer mate the probe first finds after the move was usually
   forced already, just past its horizon before it — unless the probe still
   read a material score above -9 before the move: there a deep judge (30k
   nodes) mostly agrees the move threw away a game that was still playable
   (s9 recall check: 18 of 23 such marks confirmed, among them all 7 >= 3-pawn
   drops on still-playable positions that the cap had hidden). */
const LOST_CONFIRM_DROP_CP = 120
const LOST_CONFIRM_HANG_CP = 160
const LOST_DEEP_CP = -800
const LOST_MATE_FOUND_CP = -900

export function gradeMoveByEval(input: MoveGradeInput): NonNullable<MoveQuality> {
  const before = Math.max(GRADE_FLOOR_CP, Math.min(GRADE_CAP_CP, input.povBefore))
  const after = Math.max(GRADE_FLOOR_CP, Math.min(GRADE_CAP_CP, input.povAfter))
  const loss = Math.max(0, before - after)
  let quality: NonNullable<MoveQuality>
  if (loss <= 10) quality = 'good'
  else if (loss <= 40) quality = 'ok'
  else if (loss <= 90) quality = 'inaccuracy'
  else if (loss <= 200) quality = 'mistake'
  else quality = 'blunder'

  /* Mercy rule: when the position stays completely winning, a sloppy
     move is an inaccuracy, not a demoralizing "blunder". */
  if ((quality === 'mistake' || quality === 'blunder') && after >= WINNING_MERCY_CP) {
    quality = 'inaccuracy'
  }

  if ((quality === 'mistake' || quality === 'blunder') && before <= -BRILLIANT_CEILING_CP) {
    const mateNext = input.povAfter <= 1 - MATE
    const scoredAfter = input.povAfter >= -MATE_BOUND
    const held = before > LOST_DEEP_CP || input.offeredGain >= LOST_CONFIRM_HANG_CP || loss >= LOST_CONFIRM_DROP_CP
    /* `before` above -9 here is a material score: the probe saw no mate until this move. */
    const mateFound = !scoredAfter && before > LOST_MATE_FOUND_CP
    if (!mateNext && !mateFound && !(scoredAfter && held)) {
      quality = 'inaccuracy'
    }
  }

  /* Once the game is lost, "lost nothing more" is not praise: no '!' (a shallow
     probe that has given up sees every king walk as equal — playtest NP1/RP3). */
  if (quality === 'good' && (before <= -BRILLIANT_CEILING_CP || after <= -BRILLIANT_CEILING_CP)) {
    return 'ok'
  }

  /* Sound sacrifice: near-best by the engine while offering real
     material — the move static grading used to punish hardest. */
  /* Never praise a move in a position that is already lost: there every
     move "loses nothing" against an engine that has given up, and a piece
     that was hanging already is not a sacrifice (playtest: "Kd1!!" one
     move before mate). */
  if (
    quality === 'good' &&
    !input.inCheckBefore &&
    input.offeredGain - (input.offeredBefore ?? 0) >= SACRIFICE_GAIN_CP &&
    before < BRILLIANT_CEILING_CP
  ) {
    quality = 'brilliant'
  }
  return quality
}
