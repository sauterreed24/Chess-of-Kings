import { describe, expect, it } from 'vitest'
import { PLAYABLE_CHAPTERS } from '../../data/chapters'
import { DEAD_DRAW_QUIET_PLIES, isDeadDrawFen } from './deadDraw'

/** Same board with a different halfmove clock (plies since the last capture or pawn move). */
const at = (placement: string, clock: number, turn = 'w') => `${placement} ${turn} - - ${clock} 120`

describe('dead draw by standstill', () => {
  it('rook against bishop is a dead draw after ten quiet moves, not before', () => {
    /* The holdout game the skilled bot and Iota played past move 150. */
    const rvb = '8/k2b4/8/4K3/8/1R6/8/8'
    expect(isDeadDrawFen(at(rvb, DEAD_DRAW_QUIET_PLIES - 1))).toBe(false)
    expect(isDeadDrawFen(at(rvb, DEAD_DRAW_QUIET_PLIES))).toBe(true)
    expect(isDeadDrawFen(at(rvb, 52, 'b'))).toBe(true)
  })

  it('covers the drawn pawnless endings under a rook ahead', () => {
    expect(isDeadDrawFen(at('8/1k6/8/8/6n1/8/1K6/3R4', 30))).toBe(true) /* R v N */
    expect(isDeadDrawFen(at('8/1k6/8/5r2/8/8/1K6/2BR4', 30))).toBe(true) /* R+B v R */
    expect(isDeadDrawFen(at('8/1k6/8/5b2/8/8/1K6/3N4', 30))).toBe(true) /* N v B */
    expect(isDeadDrawFen(at('8/1k6/6q1/8/8/8/1K6/3Q4', 30))).toBe(true) /* Q v Q */
  })

  it('a lone king is never a dead draw: it can be mated, sealed (a win here) or resign', () => {
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2R5/8', 90))).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2Q5/8', 90))).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2BN4/8', 90))).toBe(false) /* B+N mates */
    /* Two knights cannot mate, but stalemating a lone king is a lockmate win in this game. */
    expect(isDeadDrawFen('k7/2KN4/8/8/1N6/8/8/8 b - - 19 80')).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2NN4/8', 30))).toBe(false)
    /* Even a lone bishop (chess.js already calls that insufficient material). */
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2B5/8', 30))).toBe(false)
  })

  it('a rook or more ahead plays on (queen against rook is a win)', () => {
    expect(isDeadDrawFen(at('8/8/2k5/2r5/8/2K5/2Q5/8', 90))).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/2b5/8/2K5/2RR4/8', 90))).toBe(false)
  })

  it('long wins under a rook ahead play on: queen v two minors, two rooks v two minors, bishop pair v knight', () => {
    expect(isDeadDrawFen(at('8/8/2kbn3/8/8/2K5/2Q5/8', 90))).toBe(false) /* Q v B+N */
    expect(isDeadDrawFen(at('8/8/2kbb3/8/8/2K5/2Q5/8', 90))).toBe(false) /* Q v B+B */
    expect(isDeadDrawFen(at('8/8/2kbb3/8/8/2K5/2RR4/8', 90))).toBe(false) /* R+R v B+B */
    expect(isDeadDrawFen(at('8/8/2kn4/8/8/2K5/2BB4/8', 90))).toBe(false) /* B+B v N */
    expect(isDeadDrawFen(at('8/8/2kbn3/8/8/2K5/2R5/8', 90))).toBe(true) /* R v B+N: drawn */
  })

  it('a tactic on the tenth quiet move is played out, not ruled away', () => {
    /* Black is in check from a skewer that wins the queen (Qa1+ was the tenth quiet move). */
    expect(isDeadDrawFen('8/6q1/8/8/3k4/8/8/Q6K b - - 20 80')).toBe(false)
    /* White has mate in one. */
    expect(isDeadDrawFen('7k/Q7/6K1/8/8/8/8/3q4 w - - 20 81')).toBe(false)
    /* White can take a loose bishop. */
    expect(isDeadDrawFen('8/k7/8/4K3/8/1R3b2/8/8 w - - 30 120')).toBe(false)
    /* A knight can take a guarded rook: it wins the exchange. */
    expect(isDeadDrawFen('7R/8/8/8/2k5/2r5/8/K2N4 w - - 30 120')).toBe(false)
    /* A rook that may take a guarded bishop (and lose itself) is no reason to wait. */
    expect(isDeadDrawFen('8/8/8/8/8/1R3b2/6k1/K7 w - - 30 120')).toBe(true)
  })

  it('any pawn left means the game can still change', () => {
    expect(isDeadDrawFen(at('8/8/2k5/2b5/8/2K2P2/2R5/8', 90))).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/2b2p2/8/2K5/2R5/8', 90))).toBe(false)
  })

  it('five or more pieces still make mating nets', () => {
    expect(isDeadDrawFen(at('8/8/2k5/2rr4/8/2KR4/2RB4/8', 90))).toBe(false) /* R+R+B v R+R */
  })

  it('never rules on a starting position', () => {
    expect(isDeadDrawFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(false)
    for (const chapter of PLAYABLE_CHAPTERS) {
      for (const scene of chapter.scenes) {
        if (scene.type === 'match' && scene.fen) expect(isDeadDrawFen(scene.fen), scene.id).toBe(false)
      }
    }
  })
})
