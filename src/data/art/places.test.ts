import { describe, expect, it } from 'vitest'
import { PLAYABLE_CHAPTERS } from '../chapters'
import { PLACES, placeSvg } from './places'

describe('places', () => {
  it('every chapter has its place, and the title its harbour', () => {
    expect([...PLACES].sort()).toEqual(['title', ...PLAYABLE_CHAPTERS.map((c) => c.id)].sort())
    expect(placeSvg('nowhere')).toBe('')
  })
  it.each(PLACES)('%s is one well-formed picture, the same every time', (id) => {
    const svg = placeSvg(id)
    expect(svg).toBe(placeSvg(id))
    expect(svg.length).toBeLessThan(40_000)
    expect(svg).not.toMatch(/NaN|undefined|Infinity/)
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    /* Every paint it uses is defined. */
    const defined = new Set([...doc.querySelectorAll('defs [id]')].map((el) => el.id))
    const used = new Set([...svg.matchAll(/url\(#(\w+)\)/g)].map((m) => m[1]!))
    expect([...used].filter((ref) => !defined.has(ref))).toEqual([])
    expect([...defined].filter((ref) => !used.has(ref))).toEqual([])
  })
})
