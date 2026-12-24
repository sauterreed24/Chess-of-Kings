/**
 * Turns the engine's recommended move into a short, teaching hint — a
 * nudge toward the idea, not engine notation. Pure and deterministic so
 * it can be unit-tested; the board marks the recommended square, so
 * the words explain why rather than repeating the coordinate.
 */
export interface HintMove {
  san: string
  piece: string
  captured?: string
}

export function describeHint(move: HintMove, movedPieceUnderAttack: boolean): string {
  if (move.san.includes('#')) return 'There is a checkmate here — find the forcing finish.'
  if (move.san === 'O-O' || move.san === 'O-O-O') return 'Castle now — bring your king to safety.'
  if (movedPieceUnderAttack && move.piece !== 'p') {
    return 'This piece is under pressure — move it to safety or trade on your terms.'
  }
  if (move.captured) return 'Look for a capture — one here is worth taking.'
  if (move.san.includes('+')) return 'A forcing check keeps the initiative on your side.'
  /* Only claim the centre for a move that goes there: hints also serve endgames. */
  const central = /[c-f][3-6](=.)?$/.test(move.san)
  if (move.piece === 'n' || move.piece === 'b') {
    return central ? 'A central square is waiting for a minor piece.' : 'A minor piece has a better square.'
  }
  if (move.piece === 'r' || move.piece === 'q') return 'A major piece has a better post.'
  if (move.piece === 'p') {
    return central ? 'A pawn move that stakes a claim in the centre.' : 'A pawn makes the difference here.'
  }
  return 'This is the move the archive would choose.'
}
