/**
 * Dead draw by standstill. Matches have no 50-move or repetition rule: in
 * replays of session 7's ~600 recorded bot games, the 50-move rule turned 4
 * won games into draws and threefold repetition 5 (beginners shuffle while
 * learning to mate). Some endings cannot be won by either side in
 * practice, though: rook against bishop, rook and minor against rook, minor
 * against minor, two knights against a lone king. A match in one of those
 * never ended (holdout: the skilled bot and Iota played rook against bishop
 * past move 150 on every try).
 *
 * A match is a dead draw when all hold:
 * - no pawns are left (nothing can promote, so material cannot change
 *   except by capture);
 * - at most four pieces besides the kings (more pieces still make mating nets);
 * - no winning force: both sides have pieces and the lead is under a rook
 *   (350 cp), or a lone king faces only knights (two knights cannot force mate);
 * - ten moves (20 plies) since the last capture, so a tactic that is
 *   already on the board gets played out first.
 *
 * A lone king against a rook or queen is never a dead draw: that is a mate
 * the player is learning, and it ends by mate or the rival's resignation.
 * Everything is read from the FEN (its halfmove clock counts plies since the
 * last capture once no pawns remain), so the ruling is the same on every
 * device and after a reload.
 */
export const DEAD_DRAW_MAX_LEAD_CP = 350
export const DEAD_DRAW_MAX_PIECES = 4
export const DEAD_DRAW_QUIET_PLIES = 20

const PIECE_CP: Record<string, number> = { n: 320, b: 330, r: 500, q: 900 }

export function isDeadDrawFen(fen: string): boolean {
  const [placement = '', , , , clock = '0'] = fen.split(' ')
  if (Number(clock) < DEAD_DRAW_QUIET_PLIES) return false
  const side = { w: { cp: 0, pieces: '' }, b: { cp: 0, pieces: '' } }
  for (const ch of placement) {
    const type = ch.toLowerCase()
    if (type === 'p') return false
    const value = PIECE_CP[type]
    if (value === undefined) continue
    const s = ch === type ? side.b : side.w
    s.cp += value
    s.pieces += type
  }
  const { w, b } = side
  if (w.pieces.length + b.pieces.length > DEAD_DRAW_MAX_PIECES) return false
  if (!w.pieces || !b.pieces) {
    const force = w.pieces || b.pieces
    return force.length > 0 && /^n+$/.test(force)
  }
  return Math.abs(w.cp - b.cp) < DEAD_DRAW_MAX_LEAD_CP
}
