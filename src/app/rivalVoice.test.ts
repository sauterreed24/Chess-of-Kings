import { describe, expect, it } from 'vitest'
import { RIVAL_PROFILES } from '../data/rivals'
import { rivalVoiceLine } from './rivalVoice'

const amara = RIVAL_PROFILES.amara!
const base = { profile: amara, playerQuality: null, ply: 20, lastSpokenPly: -Infinity, used: new Set<string>() }

describe('rival-voice trial lines', () => {
  it('stays quiet on quiet moves and even trades', () => {
    expect(rivalVoiceLine({ ...base, rivalMove: {}, playerMove: {} })).toBeNull()
    expect(rivalVoiceLine({ ...base, rivalMove: { captured: 'n' }, playerMove: { captured: 'b' } })).toBeNull()
  })
  it('gloats when the rival wins material or the player blunders', () => {
    const a = rivalVoiceLine({ ...base, rivalMove: { captured: 'q' }, playerMove: null })
    expect(amara.talk.audacious).toContain(a)
    expect(amara.talk.audacious).toContain(rivalVoiceLine({ ...base, rivalMove: {}, playerMove: {}, playerQuality: 'blunder' }))
  })
  it('concedes when the player wins material the reply did not win back', () => {
    expect(amara.talk.punished).toContain(rivalVoiceLine({ ...base, rivalMove: { captured: 'p' }, playerMove: { captured: 'r' } }))
  })
  it('keeps a gap between lines and never repeats a line in a game', () => {
    expect(rivalVoiceLine({ ...base, lastSpokenPly: 16, rivalMove: { captured: 'q' }, playerMove: null })).toBeNull()
    const used = new Set(amara.talk.audacious)
    expect(rivalVoiceLine({ ...base, used, rivalMove: { captured: 'q' }, playerMove: null })).toBeNull()
  })
  it('every rival has lines for both reactions', () => {
    for (const p of Object.values(RIVAL_PROFILES)) {
      expect(p.talk.audacious.length, p.opponentId).toBeGreaterThan(0)
      expect(p.talk.punished.length, p.opponentId).toBeGreaterThan(0)
    }
  })
})
