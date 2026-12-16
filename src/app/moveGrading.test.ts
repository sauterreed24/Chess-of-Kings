import { describe, expect, it } from 'vitest'
import { gradeMoveByEval } from './moveGrading'

describe('gradeMoveByEval', () => {
  it('grades near-best moves good and small slips ok', () => {
    expect(gradeMoveByEval({ povBefore: 20, povAfter: 15, offeredGain: 0 })).toBe('good')
    expect(gradeMoveByEval({ povBefore: 20, povAfter: -10, offeredGain: 0 })).toBe('ok')
  })

  it('grades by eval loss bands', () => {
    expect(gradeMoveByEval({ povBefore: 0, povAfter: -70, offeredGain: 0 })).toBe('inaccuracy')
    expect(gradeMoveByEval({ povBefore: 0, povAfter: -150, offeredGain: 0 })).toBe('mistake')
    expect(gradeMoveByEval({ povBefore: 0, povAfter: -400, offeredGain: 0 })).toBe('blunder')
  })

  it('a capture that loses the queen to the recapture is a blunder, not brilliant', () => {
    /* Static counting saw +500 (rook captured); the engine sees the queen
       falls next move: before +30, after -600. */
    expect(gradeMoveByEval({ povBefore: 30, povAfter: -600, offeredGain: 0 })).toBe('blunder')
  })

  it('a sound sacrifice grades brilliant, not blunder', () => {
    /* Bishop left en prise (offeredGain 330) while the engine still
       approves the position. */
    expect(gradeMoveByEval({ povBefore: 40, povAfter: 35, offeredGain: 330 })).toBe('brilliant')
  })

  it('no brilliancy in an already lost position (playtest: Kd1!! a move before mate)', () => {
    expect(gradeMoveByEval({ povBefore: -1200, povAfter: -1205, offeredGain: 330 })).toBe('ok')
    expect(gradeMoveByEval({ povBefore: -300, povAfter: -900, offeredGain: 330 })).not.toBe('brilliant')
    expect(gradeMoveByEval({ povBefore: -700, povAfter: -450, offeredGain: 330 })).toBe('ok')
  })

  it("no '!' once the game is lost (playtest NP1/RP3: Kd1! Kc2! a move before mate)", () => {
    expect(gradeMoveByEval({ povBefore: -1200, povAfter: -1200, offeredGain: 0 })).toBe('ok')
    expect(gradeMoveByEval({ povBefore: -520, povAfter: -515, offeredGain: 0 })).toBe('ok')
    expect(gradeMoveByEval({ povBefore: -29990, povAfter: -29992, offeredGain: 0 })).toBe('ok')
    /* Not lost yet: best moves keep their '!'. */
    expect(gradeMoveByEval({ povBefore: -480, povAfter: -478, offeredGain: 0 })).toBe('good')
  })

  it('grades past the eval-bar clamp: a piece hung at -15 is still a blunder', () => {
    /* The bar shows both as -12.0; the probe sees the knight go. */
    expect(gradeMoveByEval({ povBefore: -1500, povAfter: -1830, offeredGain: 0 })).toBe('blunder')
    expect(gradeMoveByEval({ povBefore: -1400, povAfter: -1550, offeredGain: 0 })).toBe('mistake')
    /* Walking into mate on the next move from a lost position. */
    expect(gradeMoveByEval({ povBefore: -1500, povAfter: -29999, offeredGain: 0 })).toBe('blunder')
    /* The winning side keeps the bar's cap: no nitpicking a won conversion. */
    expect(gradeMoveByEval({ povBefore: 29990, povAfter: 1500, offeredGain: 0 })).toBe('good')
  })

  it("in a lost position '?'/'??' needs confirmation, else '?!' (deep check: the probe is noisy there)", () => {
    /* A small drop with nothing hung is within the probe's noise once lost. */
    expect(gradeMoveByEval({ povBefore: -1400, povAfter: -1500, offeredGain: 0 })).toBe('inaccuracy')
    expect(gradeMoveByEval({ povBefore: -900, povAfter: -1000, offeredGain: 0 })).toBe('inaccuracy')
    /* Between -5 and -8 a small drop still holds up (deep check). */
    expect(gradeMoveByEval({ povBefore: -600, povAfter: -700, offeredGain: 0 })).toBe('mistake')
    /* Confirmed by a hung piece, or by a drop of 1.2 pawns or more. */
    expect(gradeMoveByEval({ povBefore: -1400, povAfter: -1500, offeredGain: 320 })).toBe('mistake')
    expect(gradeMoveByEval({ povBefore: -1400, povAfter: -1530, offeredGain: 0 })).toBe('mistake')
    expect(gradeMoveByEval({ povBefore: -1400, povAfter: -1700, offeredGain: 0 })).toBe('blunder')
    /* A mate the 3-ply probe first sees after the move was usually forced already. */
    expect(gradeMoveByEval({ povBefore: -1500, povAfter: -29997, offeredGain: 0 })).toBe('inaccuracy')
    expect(gradeMoveByEval({ povBefore: -1500, povAfter: -29995, offeredGain: 320 })).toBe('inaccuracy')
    /* Not lost: the ordinary bands apply unchanged. */
    expect(gradeMoveByEval({ povBefore: -300, povAfter: -400, offeredGain: 0 })).toBe('mistake')
    expect(gradeMoveByEval({ povBefore: -300, povAfter: -29997, offeredGain: 0 })).toBe('blunder')
  })

  it("a mate first found after the move from a material score above -9 keeps its '??' (s9 recall)", () => {
    /* The full-eval moves the cap had hidden: the probe read -5.2 to -8.4 and
       found mate in 2-3 only after the move; a deep judge had the position
       still playable (-5.2 to -8.7) and the move costing 3.3 to 6.8 pawns. */
    expect(gradeMoveByEval({ povBefore: -644, povAfter: -29995, offeredGain: 500, offeredBefore: 500 })).toBe('blunder') // Nxd5
    expect(gradeMoveByEval({ povBefore: -581, povAfter: -29997, offeredGain: 0 })).toBe('blunder') // Rc1
    expect(gradeMoveByEval({ povBefore: -844, povAfter: -29997, offeredGain: 900 })).toBe('blunder') // Ka4
    expect(gradeMoveByEval({ povBefore: -835, povAfter: -29997, offeredGain: 330 })).toBe('blunder') // Be3
    /* From -9 down the probe's late mate stays a '?!' (usually forced already). */
    expect(gradeMoveByEval({ povBefore: -900, povAfter: -29997, offeredGain: 0 })).toBe('inaccuracy')
    expect(gradeMoveByEval({ povBefore: -1100, povAfter: -29995, offeredGain: 320 })).toBe('inaccuracy')
    /* Still no praise there. */
    expect(gradeMoveByEval({ povBefore: -600, povAfter: -598, offeredGain: 330 })).toBe('ok')
  })

  it('a forced escape from check is never brilliant (review: fork with check)', () => {
    expect(gradeMoveByEval({ povBefore: 70, povAfter: 80, offeredGain: 500, inCheckBefore: true })).toBe('good')
  })

  it('material that was already hanging is not a sacrifice', () => {
    expect(gradeMoveByEval({ povBefore: 40, povAfter: 35, offeredGain: 330, offeredBefore: 330 })).toBe('good')
    expect(gradeMoveByEval({ povBefore: 40, povAfter: 35, offeredGain: 400, offeredBefore: 330 })).toBe('good')
    expect(gradeMoveByEval({ povBefore: 40, povAfter: 35, offeredGain: 900, offeredBefore: 330 })).toBe('brilliant')
  })

  it('no brilliancy label when already completely winning', () => {
    expect(gradeMoveByEval({ povBefore: 800, povAfter: 795, offeredGain: 330 })).toBe('good')
  })

  it('mercy rule: sloppy conversion while winning is an inaccuracy, not a blunder', () => {
    expect(gradeMoveByEval({ povBefore: 900, povAfter: 400, offeredGain: 0 })).toBe('inaccuracy')
    /* …but dropping from winning to lost is still a blunder. */
    expect(gradeMoveByEval({ povBefore: 900, povAfter: -200, offeredGain: 0 })).toBe('blunder')
  })

  it('positive swings never grade below good', () => {
    expect(gradeMoveByEval({ povBefore: -50, povAfter: 100, offeredGain: 0 })).toBe('good')
  })
})
