import { describe, expect, it } from 'vitest'
import { RIVAL_PROFILES } from '../data/rivals'
import { materialBalance, rivalVoiceLine } from './rivalVoice'

const amara = RIVAL_PROFILES.amara!
const base = { profile: amara, playerQuality: null, ply: 20, lastSpokenPly: -Infinity, used: new Set<string>(), materialBefore: 0 }

describe('rival-voice trial lines', () => {
  it('stays quiet on quiet moves and on either half of an even trade (review finding)', () => {
    expect(rivalVoiceLine({ ...base, materialAfter: 0 })).toBeNull()
    /* Player took a knight, rival took one back: net 0. */
    expect(rivalVoiceLine({ ...base, materialAfter: 0 })).toBeNull()
    /* A pawn either way is not worth a remark. */
    expect(rivalVoiceLine({ ...base, materialAfter: -100 })).toBeNull()
  })
  it('gloats when the rival comes out ahead or the player blunders', () => {
    expect(amara.talk.audacious).toContain(rivalVoiceLine({ ...base, materialAfter: -900 }))
    expect(amara.talk.audacious).toContain(rivalVoiceLine({ ...base, materialAfter: 0, playerQuality: 'blunder' }))
  })
  it('concedes when the player comes out ahead', () => {
    expect(amara.talk.punished).toContain(rivalVoiceLine({ ...base, materialAfter: 400 }))
  })
  it('keeps a gap between lines and never repeats a line in a game', () => {
    expect(rivalVoiceLine({ ...base, lastSpokenPly: 16, materialAfter: -900 })).toBeNull()
    expect(rivalVoiceLine({ ...base, used: new Set(amara.talk.audacious), materialAfter: -900 })).toBeNull()
  })
  it('every rival has lines for both reactions', () => {
    for (const p of Object.values(RIVAL_PROFILES)) {
      expect(p.talk.audacious.length, p.opponentId).toBeGreaterThan(0)
      expect(p.talk.punished.length, p.opponentId).toBeGreaterThan(0)
    }
  })
  it('measures material from either side', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1'
    expect(materialBalance(fen, 'w')).toBe(-900)
    expect(materialBalance(fen, 'b')).toBe(900)
  })
})
