import type { Color, PieceSymbol, Square } from 'chess.js'

/**
 * Pure geometry/derivation helpers for the board's piece-movement physics.
 *
 * These are intentionally DOM-free so they can be unit-tested in isolation and
 * reused by {@link BoardView}. Distances are in squares, never pixels.
 */

/** Minimal slice of a chess.js `Move` the animation layer needs. */
export interface AnimatableMove {
  from: Square
  to: Square
  color: Color
  /** chess.js flag string: 'c' capture, 'e' en-passant, 'k'/'q' castle, 'p' promotion … */
  flags: string
  captured?: PieceSymbol
}

export interface RookMove {
  from: Square
  to: Square
}

const CASTLE_RANK: Record<Color, string> = { w: '1', b: '8' }

/**
 * The square whose occupant is removed by this move, or `null` for a quiet
 * move. For a standard capture that is the destination; for en-passant the
 * taken pawn sits on the *origin* rank but the destination file.
 */
export function capturedSquareFor(move: AnimatableMove): Square | null {
  if (move.flags.includes('e')) {
    return `${move.to[0]}${move.from[1]}` as Square
  }
  if (move.captured || move.flags.includes('c')) {
    return move.to
  }
  return null
}

/**
 * For a castling move (king's `from`/`to`), the rook's travel so it can fly in
 * tandem rather than teleporting. Returns `null` for non-castling moves.
 */
export function castlingRookMove(move: AnimatableMove): RookMove | null {
  const rank = CASTLE_RANK[move.color]
  if (move.flags.includes('k')) {
    return { from: `h${rank}` as Square, to: `f${rank}` as Square }
  }
  if (move.flags.includes('q')) {
    return { from: `a${rank}` as Square, to: `d${rank}` as Square }
  }
  return null
}

export interface PieceAt {
  sq: Square
  /** Colour and type, e.g. "wn". */
  sig: string
}

/**
 * Which pieces walked between two positions, given what left and what appeared
 * (a move taken back, a step in a replay). Only small changes: a new board is
 * simply set up. Nearest squares pair first, so two like pieces do not cross.
 */
export function walkedPieces(left: readonly PieceAt[], came: readonly PieceAt[], max = 4): RookMove[] {
  if (left.length > max * 2 || came.length > max * 2) return []
  const far = (a: Square, b: Square) =>
    Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), a.charCodeAt(1) - b.charCodeAt(1))
  const pairs = left
    .flatMap((a) => came.filter((b) => b.sig === a.sig).map((b) => ({ from: a.sq, to: b.sq })))
    .sort((a, b) => far(a.from, a.to) - far(b.from, b.to))
  const walked: RookMove[] = []
  for (const p of pairs) {
    if (walked.some((w) => w.from === p.from || w.to === p.to)) continue
    walked.push(p)
  }
  return walked.length > max ? [] : walked
}

/** Quick pick-up, long gentle set-down: the piece leaves at once, so a move never feels late. */
export function easeCarry(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - c, 3)
}

/** Two decimals, never "-0.00". */
const percent = (v: number): string => (Math.round(v * 100) / 100 + 0).toFixed(2)

/** How long the carry takes: a nudge is quick, a cross-board slide a little longer. */
export function carryMs(dx: number, dy: number, lean = false): number {
  const squares = Math.hypot(dx, dy)
  return Math.round(Math.min(lean ? 160 : 300, (lean ? 110 : 170) + squares * (lean ? 12 : 24)))
}

/**
 * Keyframes that bring a piece home to its own square from `dx`, `dy` squares
 * away. The offsets are percentages of the piece's box, which is exactly one
 * square, so nothing is measured and the carry stays true if the board is
 * resized or the page scrolls. The real piece moves (no stand-in is swapped
 * out at the end), and only `transform` changes, so the compositor can run it
 * while the main thread is busy.
 *
 * `scale` is the size it starts at: larger than 1 when it was already lifted.
 */
export function carryKeyframes(dx: number, dy: number, scale = 1, steps = 10): Keyframe[] {
  const total = Math.max(2, Math.floor(steps))
  const frames: Keyframe[] = []
  for (let i = 0; i <= total; i++) {
    const offset = i / total
    const left = 1 - easeCarry(offset)
    const arc = Math.sin(Math.PI * Math.pow(offset, 0.8))
    const size = 1 + (scale - 1) * left + 0.07 * arc
    frames.push({
      offset,
      transform: `translate(${percent(dx * left * 100)}%, ${percent(dy * left * 100 - 5 * arc)}%) scale(${size.toFixed(4)})`,
    })
  }
  return frames
}
