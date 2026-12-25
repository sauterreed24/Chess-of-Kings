/** What the game review says about each move. Pure: the screen shows it, the judge scores it. */
import { Chess } from 'chess.js'
import type { Judgement } from '../../chess/judgeMoves'
import { costlyCandidates, plyMoveLabel } from '../recap/costliestMoment'
import { MATE_BOUND, costWords } from './practiceStore'
import type { FinishedGame } from './practiceStore'

export interface ReviewGame extends FinishedGame {
  /** How it ended, for the last position. */
  result: string
  /** The verdict sheet's lesson: the review says the same about that move, unless its deeper look disagrees. */
  lesson: { ply: number; line: string; better: string } | null
  /** A win or a dead draw stands: no study line from it. */
  canStudy: boolean
  /** The player's last move ended the game as a win (a sealed king is a win here, though the engine calls it a draw). */
  won: boolean
}

export interface MoveNote {
  tone: 'best' | 'fine' | 'slip' | 'bad'
  /** After "You played X." */
  text: string
  /** A stronger move, when there is one worth showing. */
  better: { san: string; reply: string | null } | null
  /** For the board guide of a study line that starts here. */
  lesson: string | null
}

/** From here a move is a mistake; past `BAD_CP` a serious one. Beyond `DECIDED_CP` more or less no longer matters. */
const SLIP_CP = 120
const BAD_CP = 300
const DECIDED_CP = 900
const NEAR_CP = 50

const clip = (cp: number) => Math.max(-DECIDED_CP, Math.min(DECIDED_CP, cp))

/** What to ask the judge about at `ply`: the move played, and the one the sheet taught. */
export const movesToJudge = (game: ReviewGame, ply: number) =>
  [game.sanLog[ply]!, ...(game.lesson?.ply === ply ? [game.lesson.better] : [])]

/** Plies the player moved on: the sheet's lesson, then the likeliest mistakes, then the rest. */
export function reviewOrder(game: FinishedGame & Partial<ReviewGame>): number[] {
  const mine = game.sanLog.map((_, ply) => ply).filter((ply) => game.history[ply]?.split(' ')[1] === game.playerColor)
  const likely = costlyCandidates(game.sanLog, game.evalTrace, game.playerColor, SLIP_CP).map((c) => c.ply)
  return [...new Set([...(game.lesson ? [game.lesson.ply] : []), ...likely, ...mine])].filter((ply) => mine.includes(ply))
}

/** The verdict on the player's move at `ply`, or null while it has not been judged. */
export function noteFor(game: ReviewGame, ply: number, judged: Judgement | undefined): MoveNote | null {
  if (!judged) return null
  if (game.won && ply === game.sanLog.length - 1) return { tone: 'best', text: 'The move that won the game.', better: null, lesson: null }
  const [played, taught] = judged.moves
  const best = judged.best
  const lesson = game.lesson?.ply === ply ? game.lesson : null
  if (lesson && (!taught || !played || !best || (best.cp - taught.cp <= SLIP_CP && taught.cp - played.cp >= NEAR_CP))) {
    return { tone: 'bad', text: lesson.line, better: { san: lesson.better, reply: taught?.reply ?? null }, lesson: lesson.line }
  }
  if (!played || !best) return null
  if (played.san === best.san) return { tone: 'best', text: 'The strongest move.', better: null, lesson: null }
  const better = { san: best.san, reply: best.reply }
  const letsMate = played.cp <= -MATE_BOUND && best.cp > -MATE_BOUND
  const missedWin = best.cp >= MATE_BOUND && played.cp < DECIDED_CP
  const drop = clip(best.cp) - clip(played.cp)
  if (letsMate || missedWin || drop >= SLIP_CP) {
    const cost = costWords(best.cp, played.cp, true)
    return {
      tone: letsMate || missedWin || drop >= BAD_CP ? 'bad' : 'slip',
      text: `It ${cost}${letsMate && played.reply ? `, starting with ${played.reply}` : ''}. Better was ${best.san}.`,
      better,
      lesson: `${plyMoveLabel(ply)} ${played.san} ${cost} — the archive preferred ${best.san}.`,
    }
  }
  return drop <= NEAR_CP
    ? { tone: 'fine', text: 'A good move.', better: null, lesson: null }
    : { tone: 'fine', text: `Playable. ${best.san} was a little stronger.`, better, lesson: null }
}

export const isMistake = (note: MoveNote | null | undefined) => note?.tone === 'slip' || note?.tone === 'bad'

/** The position to play on from when the board shows `history[at]`: the player's own turn, at or just before it. */
export function studyPly(game: ReviewGame, at: number): number | null {
  if (!game.canStudy) return null
  for (const ply of [at, at - 1]) {
    if (ply >= 0 && ply < game.sanLog.length && game.history[ply]?.split(' ')[1] === game.playerColor) return ply
  }
  return null
}

/** The evaluation in words, for those who cannot see the curve. */
export function standingWords(game: FinishedGame, at: number): string {
  const cp = (at > 0 ? (game.evalTrace[at - 1] ?? 0) : 0) * (game.playerColor === 'w' ? 1 : -1)
  if (!(Math.abs(cp) >= 100)) return 'about level'
  return `you are ${Math.abs(cp) >= 400 ? 'far ' : ''}${cp > 0 ? 'ahead' : 'behind'}`
}

/** The game as chess.js moves, or null when the log does not fit its positions. */
export function replayMoves(game: FinishedGame) {
  try {
    return game.sanLog.map((san, ply) => new Chess(game.history[ply]).move(san))
  } catch {
    return null
  }
}
