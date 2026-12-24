import { describe, it, expect } from 'vitest'
import { Chess } from 'chess.js'
import { PIECE_VALUES } from '../chess/evaluate'
import { findHangingPiece, hangingBeforeMove, hangingCoachTip } from './hangingInsight'

describe('findHangingPiece', () => {
  it('flags an undefended minor piece left en prise', () => {
    // White knight on f3 attacked by a black bishop on c6, no white defender.
    const c = new Chess('4k3/8/2b5/8/8/5N2/8/4K3 b - - 0 1')
    const t = findHangingPiece(c, 'w')
    expect(t).not.toBeNull()
    expect(t!.square).toBe('f3')
    expect(t!.pieceType).toBe('n')
    expect(t!.oppGain).toBeGreaterThanOrEqual(300)
  })

  it('does not flag a piece defended by an equal-value attacker (fair trade)', () => {
    // White knight e5 attacked by black bishop d6, defended by white pawn d4.
    // Opponent gain ≈ 320 − 330 < 0 → no warning.
    const c = new Chess('4k3/8/3b4/4N3/3P4/8/8/4K3 b - - 0 1')
    expect(findHangingPiece(c, 'w')).toBeNull()
  })

  it('flags a piece that loses material even though defended (won by a cheaper attacker)', () => {
    // White rook on d4 defended by the white pawn on c3, attacked by a black
    // knight on c6. Opponent wins rook (500) for a knight (320) → nets ~170.
    const c = new Chess('4k3/8/2n5/8/3R4/2P5/8/4K3 b - - 0 1')
    const t = findHangingPiece(c, 'w')
    expect(t).not.toBeNull()
    expect(t!.square).toBe('d4')
    expect(t!.pieceType).toBe('r')
    expect(t!.oppGain).toBeGreaterThanOrEqual(160)
  })

  it('does not raise a false alarm for a pinned attacker (illegal capture)', () => {
    // Black bishop g4 "attacks" a white knight on f3, but the bishop is pinned
    // to its king by the white rook on g1 — so the capture is illegal.
    const c = new Chess('6k1/8/8/8/6b1/5N2/8/4K1R1 b - - 0 1')
    expect(findHangingPiece(c, 'w')).toBeNull()
  })

  it('returns null when the side to move is in check', () => {
    // Black king on e8 is checked by the white rook on e7; forcing dynamics.
    const checked = new Chess('4k3/4R3/8/8/8/8/8/4K3 b - - 0 1')
    expect(checked.inCheck()).toBe(true)
    expect(findHangingPiece(checked, 'w')).toBeNull()
  })

  it('ignores loose lone pawns below the material threshold', () => {
    // A single undefended pawn (100cp) is below MIN_GAIN and should not nag.
    const c = new Chess('4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1')
    // black pawn d5 can take e4 pawn; that's only ~100 → no warning
    const t = findHangingPiece(c, 'w')
    expect(t).toBeNull()
  })

  it('formats a readable coaching tip', () => {
    const tip = hangingCoachTip({ square: 'f3', pieceType: 'n', oppGain: 320 })
    expect(tip).toContain('knight on f3')
    expect(tip.length).toBeGreaterThan(20)
  })

  it('flags a piece whose only defender is pinned to its king', () => {
    // White knight on d5 is "defended" only by the white bishop on e4,
    // which is pinned to the white king on e2 by the black rook on e8.
    // White's f3 pawn defends e4 (so Rxe4 loses the exchange), leaving Bxd5 as a clean win.
    const c = new Chess('4r1k1/5b2/8/3N4/4B3/5P2/4K3/8 b - - 0 1')
    const t = findHangingPiece(c, 'w')
    expect(t).not.toBeNull()
    expect(t!.square).toBe('d5')
    expect(t!.pieceType).toBe('n')
    expect(t!.oppGain).toBeGreaterThanOrEqual(300)
  })

  it('flags a piece defended only by the king when the capturer is itself defended', () => {
    // White bishop on d4 is "defended" only by White king on e3.
    // After Black plays Bxd4, the black pawn on e5 defends d4, so White cannot legally play Kxd4.
    const c = new Chess('4k3/8/8/2b1p3/3B4/4K3/8/8 b - - 0 1')
    const t = findHangingPiece(c, 'w')
    expect(t).not.toBeNull()
    expect(t!.square).toBe('d4')
    expect(t!.pieceType).toBe('b')
    expect(t!.oppGain).toBeGreaterThanOrEqual(300)
  })
})

describe('hangingBeforeMove', () => {
  it('measures material already en prise with the mover to play', () => {
    /* White to move; the white knight on e5 is attacked by the d6 pawn and undefended. */
    expect(hangingBeforeMove('4k3/8/3p4/4N3/8/8/8/4K3 w - - 0 1')?.oppGain).toBeGreaterThanOrEqual(160)
    expect(hangingBeforeMove('4k3/8/3p4/4N3/8/8/8/4K3 w - - 0 1')?.square).toBe('e5')
    expect(hangingBeforeMove('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toBeNull()
  })
  it('is null when the mover is in check (no pass exists)', () => {
    expect(hangingBeforeMove('4k3/8/3p4/4N3/8/8/8/r3K3 w - - 0 1')).toBeNull()
  })
})

describe('the quick search and the full one', () => {
  /** The plain definition: every legal capture, every legal reply. */
  function fullSearch(chess: Chess, player: 'w' | 'b') {
    if (chess.isGameOver() || chess.inCheck() || chess.turn() === player) return null
    const probe = new Chess(chess.fen())
    let worst: { square: string; pieceType: string; oppGain: number } | null = null
    for (const m of chess.moves({ verbose: true })) {
      if (!m.captured || PIECE_VALUES[m.captured] < 160 || (m.promotion && m.promotion !== 'q')) continue
      probe.move(m)
      const defended = probe.moves({ verbose: true }).some((r) => r.to === m.to)
      probe.undo()
      const oppGain = PIECE_VALUES[m.captured] - (defended ? PIECE_VALUES[m.piece] : 0)
      if (oppGain > (worst?.oppGain ?? 0)) worst = { square: m.to, pieceType: m.captured, oppGain }
    }
    return worst && worst.oppGain >= 160 ? worst : null
  }

  it('agree on every position of forty random games', () => {
    let seed = 20261224
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    let threats = 0
    for (let game = 0; game < 40; game++) {
      const chess = new Chess()
      for (let ply = 0; ply < 70 && !chess.isGameOver(); ply++) {
        const moves = chess.moves()
        chess.move(moves[Math.floor(random() * moves.length)]!)
        const player = chess.turn() === 'w' ? 'b' : 'w'
        const quick = findHangingPiece(chess, player)
        expect(quick, chess.fen()).toEqual(fullSearch(chess, player))
        if (quick) threats++
      }
    }
    expect(threats).toBeGreaterThan(200)
  }, 30_000)
})
