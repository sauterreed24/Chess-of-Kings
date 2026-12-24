import { describe, expect, it } from 'vitest'
import type { PieceSymbol } from 'chess.js'
import type { PieceSkinId } from '../types'
import { glyphForSkin, PIECE_SKIN_LABEL, PIECE_TONES, pieceDefs } from './skins'

const SKINS = Object.keys(PIECE_SKIN_LABEL) as PieceSkinId[]
const PIECES: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q', 'k']
const COLORS = ['w', 'b'] as const

function parse(svg: string): Element {
  const host = document.createElement('div')
  host.innerHTML = svg
  return host.firstElementChild!
}

/** WCAG relative luminance of a #rgb / #rrggbb colour. */
function luminance(hex: string): number {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

describe('the piece set', () => {
  it('draws every piece in every skin with its own silhouette', () => {
    for (const skin of SKINS) {
      for (const color of COLORS) {
        const outlines = PIECES.map((p) => {
          const svg = parse(glyphForSkin(skin, color, p))
          expect(svg.classList.contains(`svg-piece--${p}`)).toBe(true)
          expect(svg.querySelectorAll('.piece-body > path').length).toBeGreaterThanOrEqual(4)
          return svg.querySelector('.piece-outline')!.getAttribute('d')
        })
        expect(new Set(outlines).size).toBe(6)
      }
    }
  })

  it('writes only finite numbers into the paths', () => {
    for (const p of PIECES) expect(glyphForSkin('classic-royal', 'w', p)).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('uses no SVG filter: thirty-two of them made every move stutter on phones', () => {
    for (const skin of SKINS) {
      for (const color of COLORS) for (const p of PIECES) expect(glyphForSkin(skin, color, p)).not.toMatch(/filter/i)
    }
    expect(pieceDefs()).not.toMatch(/filter/i)
  })

  it('points only at gradients the page defines, each defined once', () => {
    const ids = [...pieceDefs().matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!)
    expect(new Set(ids).size).toBe(ids.length)
    for (const skin of SKINS) {
      for (const color of COLORS) {
        for (const p of PIECES) {
          for (const [, id] of glyphForSkin(skin, color, p).matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id)
        }
      }
    }
  })

  it('returns the same drawing each time, so a piece looks alike wherever it appears', () => {
    expect(glyphForSkin('obsidian-neon', 'b', 'q')).toBe(glyphForSkin('obsidian-neon', 'b', 'q'))
    expect(glyphForSkin('gone' as PieceSkinId, 'w', 'k')).toBe(glyphForSkin('classic-royal', 'w', 'k'))
  })

  it('keeps every piece clear of both square colours', () => {
    /* style.css: .sq-light and .sq-dark base colours. */
    for (const skin of SKINS) {
      for (const color of COLORS) {
        const tone = PIECE_TONES[skin][color]
        for (const square of ['#ead7ac', '#2b628f']) {
          const best = Math.max(...[tone.outline, tone.halo, tone.body[2]].filter(Boolean).map((c) => contrast(c, square)))
          expect(best, `${skin} ${color} on ${square}`).toBeGreaterThanOrEqual(3)
        }
      }
      expect(PIECE_TONES[skin].w).not.toEqual(PIECE_TONES[skin].b)
    }
  })

  it('keeps the tournament set flat: solid black and white, no shading', () => {
    for (const color of COLORS) {
      const svg = glyphForSkin('high-contrast', color, 'n')
      expect(svg).not.toContain('pc-shade')
      expect(parse(svg).querySelector('.piece-body')!.getAttribute('fill')).toBe(color === 'w' ? '#fff' : '#000')
    }
  })
})
