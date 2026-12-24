import type { Color, Move, PieceSymbol, Square } from 'chess.js'

export type MoveInsightMode = 'puzzle' | 'match' | 'calibration' | 'freeplay' | 'duel'
export type MoveInsightQuality = 'brilliant' | 'good' | 'ok' | 'inaccuracy' | 'mistake' | 'blunder' | null

export type MoveInsightMove = Pick<Move, 'san' | 'from' | 'to' | 'piece'> & {
  captured?: PieceSymbol
}

export interface MoveInsightInput {
  move: MoveInsightMove
  halfMoveCount: number
  materialAfterCp: number
  playerColor: Color
  mode: MoveInsightMode
  quality?: MoveInsightQuality
  opponentKey?: string | null
}

const CENTER_SQUARES = new Set<Square>(['d4', 'e4', 'd5', 'e5'])
const WHITE_BACK_RANK_MINORS = new Set<Square>(['b1', 'c1', 'f1', 'g1'])
const BLACK_BACK_RANK_MINORS = new Set<Square>(['b8', 'c8', 'f8', 'g8'])

function doctrineLabel(key: string | null | undefined): string | null {
  const k = key?.toLowerCase() ?? ''
  if (k.includes('amara')) return "Amara's symmetry"
  if (k.includes('lukas')) return "Lukas's theory"
  if (k.includes('edred')) return "Edred's attack"
  if (k.includes('marius')) return "Marius's structure"
  if (k.includes('demetrios')) return "Demetrios's office"
  if (k.includes('rowan')) return "Rowan's fire"
  if (k.includes('vega')) return "Vega's pressure"
  if (k.includes('alexion')) return "Alexion's law"
  if (k.includes('kallistos')) return "Kallistos's prophylaxis"
  if (k.includes('nysa')) return "Nysa's frontier"
  if (k.includes('cassian')) return "Cassian's paradox"
  if (k.includes('counterpart') || k.includes('apotheosis') || k.includes('boss')) return "the court's synthesis"
  return null
}

/** Compact duel-mode coaching when quality/heuristics have nothing sharper. */
function duelDoctrineNudge(doctrine: string | null, halfMoveCount: number): string | null {
  if (!doctrine || halfMoveCount > 16) return null
  if (halfMoveCount <= 6) {
    return `Duel clock: against ${doctrine}, claim center or develop before inventing plans.`
  }
  if (halfMoveCount <= 12) {
    return `Duel pressure: ${doctrine} punishes loose tempi — castle or finish development.`
  }
  return `Duel midgame: name the threat ${doctrine} is building, then improve your worst piece.`
}

export function moveInsightFor(input: MoveInsightInput): string | null {
  const { move, halfMoveCount, materialAfterCp, playerColor } = input
  const san = move.san
  const doctrine = doctrineLabel(input.opponentKey)

  if (san.includes('#')) {
    return 'Mate sealed. Replay the path; every flight square closed.'
  }

  if (san === 'O-O' || san === 'O-O-O') {
    if (doctrine) return `King housed — ${doctrine} respects a safe king. Now make the shelter pay.`
    return 'King housed. Put a rook on a file.'
  }

  if (input.quality === 'brilliant') {
    return 'Brilliant. Keep asking forcing questions.'
  }

  if (input.quality === 'blunder') {
    return 'The line broke. Name checks, captures, loose defenders.'
  }

  if (input.quality === 'mistake') {
    return 'The line slipped. Spend one tempo on safety or coordination.'
  }

  if (halfMoveCount > 28) return null

  if (san.includes('x') && !san.includes('#')) {
    if (materialAfterCp < -50) {
      return 'Legal capture, bad account. Position worsened; check recaptures.'
    }
    return 'Material won. Ask what the rival can take next.'
  }

  if (halfMoveCount <= 14 && /^Q/.test(san) && !san.includes('=') && !san.includes('#') && !san.includes('+')) {
    return 'Queen too early. Authority becomes a target; develop minors first.'
  }

  if (san.endsWith('+') && !san.includes('x') && halfMoveCount <= 18 && materialAfterCp <= 20) {
    return 'Checks without profit show exits. Give checks with a concrete follow-up.'
  }

  if (halfMoveCount <= 12 && /^[ah]/.test(san) && san[1] !== 'x') {
    return 'Edge pawn early. Let the wing wait until center and development are ready.'
  }

  if (move.piece === 'p' && CENTER_SQUARES.has(move.to)) {
    if (doctrine) return `Center claimed — hold it against ${doctrine}, and back it with a minor.`
    return 'Center claimed. Back it with a knight or bishop.'
  }

  if (move.piece === 'b' && (move.to === 'b2' || move.to === 'g2' || move.to === 'b7' || move.to === 'g7')) {
    if (doctrine) return `Fianchetto set — ${doctrine} now has a diagonal to tax. Do not rush the empty center.`
    return 'Fianchetto set. The long diagonal is a delayed claim on the center.'
  }

  if (
    (move.piece === 'n' || move.piece === 'b') &&
    (playerColor === 'w' ? WHITE_BACK_RANK_MINORS : BLACK_BACK_RANK_MINORS).has(move.from)
  ) {
    if (doctrine) return `Developed — ${doctrine} punishes a half-built army. Finish the rest before you move it twice.`
    return 'Minor piece developed. Finish the rest before moving it twice.'
  }

  if (input.mode === 'calibration' && halfMoveCount <= 8) {
    return 'Calibration logged. Tie the next move to center, development, or king safety.'
  }

  if (input.mode === 'freeplay' && halfMoveCount <= 10) {
    return 'Position updated. Name what it attacks, guards, and leaves loose.'
  }

  if (input.quality === 'good') {
    return 'Sound. Convert the gain into development, safety, or a cleaner file.'
  }

  if (input.quality === 'inaccuracy') {
    return 'Small concession. Recheck center, development, and king safety.'
  }

  if (input.quality === 'ok') {
    if (doctrine) return `Held against ${doctrine}. Improve your worst piece, or name the next threat.`
    return 'Held. Improve worst piece or name the next threat.'
  }

  if (input.mode === 'duel') {
    const duelLine = duelDoctrineNudge(doctrine, halfMoveCount)
    if (duelLine) return duelLine
  }

  return null
}
