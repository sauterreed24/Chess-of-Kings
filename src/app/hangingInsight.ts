import { Chess, type Color, type PieceSymbol } from 'chess.js'
import { PIECE_VALUES } from '../chess/evaluate'

export interface HangingThreat {
  /** Square of the player piece the opponent can win the most material from. */
  square: string
  pieceType: PieceSymbol
  /** Estimated material in centipawns the opponent nets from the capture. */
  oppGain: number
}

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

/** Minimum opponent gain worth surfacing: about an exchange or a clean minor piece. */
const MIN_GAIN = 160

/**
 * Called with the position after the player's move, with the opponent on move.
 * Finds the player piece the opponent can win the most material from with an
 * immediate legal capture, using a one-exchange legal-recapture estimate:
 * - undefended piece (or pinned / king-blocked defender): opponent wins its full value
 * - legally defended piece: opponent nets captured value minus attacker value
 *
 * Probing legal replies after each candidate capture ensures pinned defenders
 * and kings that cannot legally recapture a defended capturer are never
 * mistaken for safe defense. Returns null while the opponent is in check or
 * when nothing meaningful hangs.
 */
export function findHangingPiece(chess: Chess, playerColor: Color): HangingThreat | null {
  if (chess.isGameOver() || chess.inCheck()) return null
  const opp: Color = playerColor === 'w' ? 'b' : 'w'
  if (chess.turn() !== opp) return null

  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.captured && PIECE_VALUES[m.captured] >= MIN_GAIN && (!m.promotion || m.promotion === 'q'))
  if (!captures.length) return null

  const probe = new Chess(chess.fen())
  let worst: HangingThreat | null = null
  for (const m of captures) {
    const capturedVal = PIECE_VALUES[m.captured!]
    probe.move(m)
    const defended = probe.moves({ verbose: true }).some((r) => r.to === m.to)
    probe.undo()
    const oppGain = defended ? capturedVal - PIECE_VALUES[m.piece] : capturedVal
    if (oppGain > (worst?.oppGain ?? 0)) {
      worst = { square: m.to, pieceType: m.captured!, oppGain }
    }
  }

  if (!worst || worst.oppGain < MIN_GAIN) return null
  return worst
}

export function hangingCoachTip(threat: HangingThreat): string {
  const name = PIECE_NAMES[threat.pieceType]
  return `Careful - the archive sees your ${name} on ${threat.square} can be won. Defend it, move it, or answer with a stronger threat before the reply becomes law.`
}

/**
 * Material already en prise before a move: the same estimate as
 * findHangingPiece, taken from `fen` (mover to play) as if the mover
 * passed. 0 when the mover is in check (no legal pass) or nothing hangs.
 * Lets move grading credit only material a move itself offers.
 */
export function hangingBeforeMove(fen: string): number {
  try {
    if (new Chess(fen).isCheck()) return 0
  } catch {
    return 0
  }
  const parts = fen.split(' ')
  const mover = parts[1] as Color
  parts[1] = mover === 'w' ? 'b' : 'w'
  parts[3] = '-'
  try {
    const passed = new Chess(parts.join(' '))
    return findHangingPiece(passed, mover)?.oppGain ?? 0
  } catch {
    return 0
  }
}
