import type { PlayerTendencyProfile } from '../types'
import { LOSS_MENTOR_COPY } from '../data/strings'

/**
 * Deterministic, data-driven copy for the mentor rail — easy to extend with new
 * heuristics or A/B variants without touching `GameFlow` internals.
 */
export type LossTipInput = {
  lossStreakVsOpponent: number
  sceneTendencies: PlayerTendencyProfile
  blunderCount: number
  mistakeCount: number
  moveCount: number
}

export function lossRecoveryMentorLine(input: LossTipInput): string {
  const { lossStreakVsOpponent, sceneTendencies, blunderCount, mistakeCount, moveCount } = input

  if (blunderCount >= 4) {
    return LOSS_MENTOR_COPY.blunders(blunderCount)
  }
  /* moveCount is in plies; only a game that truly reached the endgame zone
     (40+ moves each) gets endgame advice (playtest: a 19-move loss was told
     its "endgame frayed"). */
  if (blunderCount >= 2 && moveCount >= 80) {
    return LOSS_MENTOR_COPY.endgame(Math.ceil(moveCount / 2))
  }
  if (blunderCount >= 2) {
    return LOSS_MENTOR_COPY.blundersBy(blunderCount, Math.ceil(moveCount / 2))
  }
  if (sceneTendencies.flankPawnPushes >= 5) {
    return LOSS_MENTOR_COPY.wings
  }
  if (sceneTendencies.earlyQueenMoves >= 2) {
    return LOSS_MENTOR_COPY.queen
  }
  if (sceneTendencies.repeatedChecksWithoutGain >= 3) {
    return LOSS_MENTOR_COPY.checks
  }
  if (lossStreakVsOpponent >= 2) {
    return LOSS_MENTOR_COPY.rhythm
  }
  if (mistakeCount >= 4) {
    return LOSS_MENTOR_COPY.mistakes(mistakeCount)
  }
  return LOSS_MENTOR_COPY.hinge
}
