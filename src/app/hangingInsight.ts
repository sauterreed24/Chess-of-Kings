import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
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

/** Board order (a8 … h1), the order chess.js lists moves in. */
const boardOrder = (a: Square, b: Square): number =>
  Number(b[1]) - Number(a[1]) || a.charCodeAt(0) - b.charCodeAt(0)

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

  /* Runs on every move, so ask only the pieces that bear on something worth
     taking: listing every legal move in full costs a phone ~20 ms. */
  const hunters = new Set<Square>()
  for (const row of chess.board()) {
    for (const p of row) {
      if (p && p.color === playerColor && PIECE_VALUES[p.type] >= MIN_GAIN) {
        for (const from of chess.attackers(p.square, opp)) hunters.add(from)
      }
    }
  }
  const captures = [...hunters]
    .sort(boardOrder)
    .flatMap((square) => chess.moves({ verbose: true, square }))
    .filter((m) => m.captured && PIECE_VALUES[m.captured] >= MIN_GAIN && (!m.promotion || m.promotion === 'q'))
  if (!captures.length) return null

  const probe = new Chess(chess.fen())
  let worst: HangingThreat | null = null
  for (const m of captures) {
    const capturedVal = PIECE_VALUES[m.captured!]
    /* Even undefended it would not beat what is already found. */
    if (capturedVal <= (worst?.oppGain ?? 0)) continue
    probe.move(m)
    const defended = probe
      .attackers(m.to, playerColor)
      .some((square) => probe.moves({ verbose: true, square }).some((r) => r.to === m.to))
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
 * What was already en prise before a move: the same estimate as
 * findHangingPiece, taken from `fen` (mover to play) as if the mover passed.
 * null when nothing hangs or the mover is in check (no legal pass). Lets move
 * grading credit only material a move itself offers.
 */
export function hangingBeforeMove(fen: string): HangingThreat | null {
  const parts = fen.split(' ')
  const mover = parts[1] as Color
  parts[1] = mover === 'w' ? 'b' : 'w'
  parts[3] = '-'
  try {
    if (new Chess(fen).isCheck()) return null
    return findHangingPiece(new Chess(parts.join(' ')), mover)
  } catch {
    return null
  }
}
