import { describe, expect, it } from 'vitest'
import { PLAYABLE_CHAPTERS } from '../chapters'
import { DUEL_ROSTER } from '../duelRoster'
import { cameoIdFor, cameoSvg } from './cameos'

describe('cameos', () => {
  const speakers = new Set(PLAYABLE_CHAPTERS.flatMap((c) => c.scenes).flatMap((s) => ('lines' in s ? s.lines.map((l) => l.speaker) : [])).filter(Boolean))
  const rivals = new Set(PLAYABLE_CHAPTERS.flatMap((c) => c.scenes).flatMap((s) => ('opponentName' in s ? [s.opponentName] : [])))

  it('every speaker has a portrait or an emblem', () => {
    expect(speakers.size).toBeGreaterThan(5)
    expect([...speakers].filter((s) => !cameoSvg(s))).toEqual([])
  })
  it('every campaign rival and duel dossier has a portrait', () => {
    expect([...rivals].filter((r) => !cameoSvg(cameoIdFor(r) ?? ''))).toEqual([])
    expect(DUEL_ROSTER.filter((r) => !cameoSvg(r.opponentId)).map((r) => r.opponentId)).toEqual([])
  })
  it('no two rivals share a face, and moods show', () => {
    const faces = DUEL_ROSTER.map((r) => cameoSvg(r.opponentId))
    expect(new Set(faces).size).toBe(faces.length)
    expect(new Set(['calm', 'glad', 'grim'].map((m) => cameoSvg('amara', m as 'calm'))).size).toBe(3)
  })
  it('draws nothing for a stranger, and hides from screen readers', () => {
    expect(cameoIdFor('Nobody')).toBeNull()
    expect(cameoIdFor(undefined)).toBeNull()
    expect(cameoSvg('nobody')).toBe('')
    expect(cameoSvg('amara')).toContain('aria-hidden="true"')
  })
})
