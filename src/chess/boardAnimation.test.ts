import { describe, expect, it } from 'vitest'
import type { Square } from 'chess.js'
import {
  capturedSquareFor,
  carryKeyframes,
  carryMs,
  castlingRookMove,
  easeCarry,
  walkedPieces,
  type AnimatableMove,
} from './boardAnimation'

function move(partial: Partial<AnimatableMove>): AnimatableMove {
  return { from: 'e2', to: 'e4', color: 'w', flags: 'n', ...partial }
}

describe('capturedSquareFor', () => {
  it('returns null for a quiet move', () => {
    expect(capturedSquareFor(move({ flags: 'n' }))).toBeNull()
  })

  it('returns the destination for a standard capture', () => {
    expect(capturedSquareFor(move({ from: 'd4', to: 'e5', flags: 'c', captured: 'p' }))).toBe('e5')
  })

  it('treats a populated `captured` field as a capture even without the flag', () => {
    expect(capturedSquareFor(move({ from: 'd4', to: 'e5', flags: 'n', captured: 'n' }))).toBe('e5')
  })

  it('returns the en-passant pawn square (destination file, origin rank) for white', () => {
    // White pawn d5xe6 e.p. removes the black pawn on e5.
    expect(capturedSquareFor(move({ from: 'd5', to: 'e6', color: 'w', flags: 'e', captured: 'p' }))).toBe('e5')
  })

  it('returns the en-passant pawn square for black', () => {
    // Black pawn e4xd3 e.p. removes the white pawn on d4.
    expect(capturedSquareFor(move({ from: 'e4', to: 'd3', color: 'b', flags: 'e', captured: 'p' }))).toBe('d4')
  })
})

describe('castlingRookMove', () => {
  it('returns null for a non-castling move', () => {
    expect(castlingRookMove(move({ flags: 'n' }))).toBeNull()
  })

  it('derives the white kingside rook travel', () => {
    expect(castlingRookMove(move({ from: 'e1', to: 'g1', color: 'w', flags: 'k' }))).toEqual({
      from: 'h1',
      to: 'f1',
    })
  })

  it('derives the white queenside rook travel', () => {
    expect(castlingRookMove(move({ from: 'e1', to: 'c1', color: 'w', flags: 'q' }))).toEqual({
      from: 'a1',
      to: 'd1',
    })
  })

  it('derives the black kingside rook travel', () => {
    expect(castlingRookMove(move({ from: 'e8', to: 'g8', color: 'b', flags: 'k' }))).toEqual({
      from: 'h8',
      to: 'f8',
    })
  })

  it('derives the black queenside rook travel', () => {
    expect(castlingRookMove(move({ from: 'e8', to: 'c8', color: 'b', flags: 'q' }))).toEqual({
      from: 'a8',
      to: 'd8',
    })
  })
})

/** x and y (in squares) and size of a keyframe. */
function read(frame: Keyframe): { x: number; y: number; size: number } {
  const m = /^translate\(([-\d.]+)%, ([-\d.]+)%\) scale\(([\d.]+)\)$/.exec(frame.transform as string)!
  return { x: Number(m[1]) / 100, y: Number(m[2]) / 100, size: Number(m[3]) }
}

describe('carryKeyframes', () => {
  it('starts where the piece stood and ends exactly on its own square', () => {
    const frames = carryKeyframes(-3, 2)
    expect(read(frames[0]!)).toEqual({ x: -3, y: 2, size: 1 })
    expect(read(frames.at(-1)!)).toEqual({ x: 0, y: 0, size: 1 })
    expect(frames[0]!.offset).toBe(0)
    expect(frames.at(-1)!.offset).toBe(1)
  })

  it('never turns back on the way, and is lifted while it travels', () => {
    const frames = carryKeyframes(5, 0).map(read)
    for (let i = 1; i < frames.length; i++) expect(frames[i]!.x).toBeLessThanOrEqual(frames[i - 1]!.x)
    const mid = frames[Math.floor(frames.length / 2)]!
    expect(mid.y).toBeLessThan(0)
    expect(mid.size).toBeGreaterThan(1)
  })

  it('leaves at once: more than half the way is done in the first third', () => {
    expect(easeCarry(1 / 3)).toBeGreaterThan(0.5)
    expect([easeCarry(-1), easeCarry(0), easeCarry(1), easeCarry(2)]).toEqual([0, 0, 1, 1])
  })

  it('starts at the size of a piece already in hand', () => {
    expect(read(carryKeyframes(0.2, 0.1, 1.5)[0]!).size).toBe(1.5)
  })

  it('stays robust with degenerate step counts', () => {
    expect(carryKeyframes(1, 1, 1, 0)).toHaveLength(3)
  })
})

describe('carryMs', () => {
  it('grows with distance, stays snappy, and is shorter on slow devices', () => {
    expect(carryMs(0, 1)).toBeLessThan(carryMs(0, 4))
    expect(carryMs(7, 7)).toBeLessThanOrEqual(300)
    expect(carryMs(7, 7, true)).toBeLessThanOrEqual(160)
  })
})

describe('walkedPieces', () => {
  const at = (...list: string[]) => list.map((s) => ({ sq: s.slice(2) as Square, sig: s.slice(0, 2) }))

  it('finds both pieces of a move and reply taken back, and leaves a returned capture where it stands', () => {
    /* 1. Nxe5 Nxe5 taken back: Black’s e5 pawn and White’s knight reappear. */
    expect(walkedPieces(at('bne5'), at('bnc6', 'bpe5', 'wnf3'))).toEqual([{ from: 'e5', to: 'c6' }])
    expect(walkedPieces(at('wpe4', 'bpe5'), at('wpe2', 'bpe7'))).toEqual([
      { from: 'e4', to: 'e2' },
      { from: 'e5', to: 'e7' },
    ])
  })

  it('pairs like pieces with the nearest square, each once', () => {
    expect(walkedPieces(at('wra5', 'wrh5'), at('wrh1', 'wra1'))).toEqual([
      { from: 'a5', to: 'a1' },
      { from: 'h5', to: 'h1' },
    ])
  })

  it('leaves a whole new position to be set up without motion', () => {
    const many = ['a', 'b', 'c', 'd', 'e']
    expect(walkedPieces(at(...many.map((f) => `wp${f}4`)), at(...many.map((f) => `wp${f}2`)))).toEqual([])
  })
})
