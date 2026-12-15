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
    expect(isDeadDrawFen(at('8/8/2k5/8/3n4/8/2KR4/8', 30))).toBe(true) /* R v N */
    expect(isDeadDrawFen(at('8/8/2k5/2r5/8/2KR4/2B5/8', 30))).toBe(true) /* R+B v R */
    expect(isDeadDrawFen(at('8/8/2k5/2b5/8/2K5/2N5/8', 30))).toBe(true) /* N v B */
    expect(isDeadDrawFen(at('8/8/2k5/2q5/8/2K5/2Q5/8', 30))).toBe(true) /* Q v Q */
  })

  it('two knights cannot force mate on a lone king', () => {
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2NN4/8', 30))).toBe(true)
  })

  it('a lone king against a rook or queen is a mate to finish, never a draw', () => {
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2R5/8', 90))).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2Q5/8', 90))).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/8/8/2K5/2BN4/8', 90))).toBe(false) /* B+N mates */
  })

  it('a rook or more ahead plays on (queen against rook is a win)', () => {
    expect(isDeadDrawFen(at('8/8/2k5/2r5/8/2K5/2Q5/8', 90))).toBe(false)
    expect(isDeadDrawFen(at('8/8/2k5/2b5/8/2K5/2RR4/8', 90))).toBe(false)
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
