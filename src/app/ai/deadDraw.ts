import { Chess } from 'chess.js'

/**
 * Dead draw by standstill. Matches have no 50-move or repetition rule: in
 * replays of session 7's 582 recorded bot games, the 50-move rule turned 3
 * wins and 4 losses into draws and threefold repetition 4 wins and 8 losses
 * (beginners shuffle while learning to mate). Some endings cannot be won by
 * either side in practice, though: rook against bishop, rook and minor
 * against rook, minor against minor, queen against queen. A match in one of
 * those never ended (holdout: the skilled bot and Iota played rook against
 * bishop past move 150 on every try).
 *
 * A match is a dead draw when all hold:
 * - no pawns are left (nothing can promote);
 * - both sides still have a piece besides the king (a lone king can be
 *   mated, or sealed — this game scores stalemating a lone king as a win —
 *   or the rival resigns);
 * - at most four pieces besides the kings, and the lead is under a rook
 *   (350 cp), and it is not one of the long wins: a queen against minor
 *   pieces only, two rooks against minor pieces only, the bishop pair
 *   against a lone knight;
 * - ten moves (20 plies) since the last capture;
 * - nothing is decided this ply: the side to move is not in check, has no
 *   mate in one and no capture that wins material (a skewer, a fork or a
 *   blunder on the tenth quiet move is played out, not ruled away).
 *
 * Everything is read from the position (the FEN's halfmove clock counts
 * plies since the last capture once no pawns remain), so the ruling is the
 * same on every device and after a reload.
 */
export const DEAD_DRAW_MAX_LEAD_CP = 350
export const DEAD_DRAW_MAX_PIECES = 4
export const DEAD_DRAW_QUIET_PLIES = 20

const PIECE_CP: Record<string, number> = { n: 320, b: 330, r: 500, q: 900 }

const count = (pieces: string, type: string) => pieces.split(type).length - 1
const onlyMinors = (pieces: string) => !pieces.includes('q') && !pieces.includes('r')

/** Pawnless material that is a known (if long) win for `strong`. */
function longWin(strong: string, weak: string): boolean {
  if (strong.includes('q') && onlyMinors(weak)) return true
  if (count(strong, 'r') >= 2 && onlyMinors(weak)) return true
  return strong === 'bb' && weak === 'n'
}

/** The material leg: pawnless, both sides armed, no winning force. */
function deadMaterial(placement: string): boolean {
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
  const w = [...side.w.pieces].sort().join('')
  const b = [...side.b.pieces].sort().join('')
  if (!w || !b) return false
  if (w.length + b.length > DEAD_DRAW_MAX_PIECES) return false
  if (Math.abs(side.w.cp - side.b.cp) >= DEAD_DRAW_MAX_LEAD_CP) return false
  return !longWin(w, b) && !longWin(b, w)
}

/** Nothing decided this ply: no check, no mate in one, no capture that wins material. */
function quietPosition(fen: string): boolean {
  const chess = new Chess(fen)
  if (chess.inCheck()) return false
  for (const move of chess.moves({ verbose: true })) {
    chess.move(move)
    const mates = chess.isCheckmate()
    const recapture = move.captured ? chess.moves({ verbose: true }).some((m) => m.to === move.to) : false
    chess.undo()
    if (mates) return false
    if (!move.captured) continue
    /* A free piece, or one worth more than the piece that takes it. */
    if (!recapture || (PIECE_CP[move.captured] ?? 0) > (PIECE_CP[move.piece] ?? 0)) return false
  }
  return true
}

let memoFen = ''
let memoDead = false

export function isDeadDrawFen(fen: string): boolean {
  if (fen === memoFen) return memoDead
  const [placement = '', , , , clock = '0'] = fen.split(' ')
  const dead = Number(clock) >= DEAD_DRAW_QUIET_PLIES && deadMaterial(placement) && quietPosition(fen)
  memoFen = fen
  memoDead = dead
  return dead
}
