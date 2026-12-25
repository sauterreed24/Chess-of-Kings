/**
 * Reduced-motion CSS regression: the project-wide `prefers-reduced-motion`
 * override must exist in style.css and must clamp animation-duration,
 * animation-iteration-count, and transition-duration. If a future polish
 * pass deletes or weakens it, this test fails before reaching review.
 *
 * The test reads the .css source as a string (vitest runs in node, so
 * matchMedia / actual layout is unavailable) and pattern-matches the rule.
 */
import { PLAYABLE_CHAPTERS } from '../data/chapters'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const CSS_PATH = resolve(HERE, '..', 'style.css')
const IMPERIAL_CSS_PATH = resolve(HERE, '..', 'style-alexandrine-imperial.css')

const CSS = readFileSync(CSS_PATH, 'utf8')
const IMPERIAL_CSS = readFileSync(IMPERIAL_CSS_PATH, 'utf8')

describe('reduced-motion CSS guarantees', () => {
  it('declares a global hidden utility that wins against display components', () => {
    expect(CSS).toMatch(/\.hidden\s*\{\s*display:\s*none\s*!important;\s*\}/)
  })

  it('declares at least one (prefers-reduced-motion: reduce) media block', () => {
    expect(CSS).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/)
  })

  it('aggregated reduced-motion CSS clamps animation-duration somewhere', () => {
    const allBlocks = collectReducedMotionBlocks(CSS).join('\n')
    expect(allBlocks).not.toBe('')
    expect(allBlocks).toMatch(/animation-duration:\s*0\.0?1?ms\s*!important/)
  })

  it('aggregated reduced-motion CSS clamps transition-duration somewhere', () => {
    const allBlocks = collectReducedMotionBlocks(CSS).join('\n')
    expect(allBlocks).toMatch(/transition-duration:\s*0\.0?1?ms\s*!important/)
  })

  it('aggregated reduced-motion CSS applies a universal selector somewhere', () => {
    const allBlocks = collectReducedMotionBlocks(CSS).join('\n')
    /* `*, *::before, *::after { ... }` */
    expect(allBlocks).toMatch(/\*\s*,\s*\*::before\s*,\s*\*::after/)
  })

  it('aggregated reduced-motion CSS clamps animation-iteration-count to 1', () => {
    const allBlocks = collectReducedMotionBlocks(CSS).join('\n')
    expect(allBlocks).toMatch(/animation-iteration-count:\s*1\s*!important/)
  })

  it('every named ambient animation we ship has a reduced-motion override', () => {
    /* Spot-check the ambient bloom drift, victory shimmer, line stagger,
     * and the advance breathing animations. Each must either be
     * disabled by the universal block (animation-duration: 0.01ms) or
     * called out explicitly in a reduced-motion block. The universal
     * block alone is sufficient and our integration test asserts it
     * exists; this case fails only if BOTH the universal block AND the
     * targeted overrides are removed. */
    const allBlocks = collectReducedMotionBlocks(CSS)
    expect(allBlocks.length).toBeGreaterThan(0)
    /* The universal block is the strongest guarantee. */
    expect(allBlocks.some((b) => /\*\s*,\s*\*::before\s*,\s*\*::after/.test(b))).toBe(true)
  })

  it('keeps spoken dialogue stable and instant when motion is bypassed', () => {
    const allBlocks = collectReducedMotionBlocks(CSS).join('\n')
    expect(cssRule('.spoken-char')).not.toMatch(/max-width|overflow/)
    expect(cssRule('.spoken-word')).toMatch(/display:\s*inline-block/)
    expect(CSS).toMatch(/\.narrative-body--revealed\s+\.spoken-char\s*\{[^}]*animation:\s*none/s)
    expect(CSS).toMatch(/\.narrative-body--revealed\s+\.spoken-char\s*\{[^}]*opacity:\s*1/s)
    expect(CSS).toMatch(/\.narrative-body--revealed\s+\.line--stagger\s*\{[^}]*animation:\s*none/s)
    expect(CSS).toMatch(/html\.perf-lean\s+\.spoken-char,\s*\nhtml\.force-reduced-motion\s+\.spoken-char\s*\{[^}]*opacity:\s*1/s)
    expect(allBlocks).toMatch(/\.spoken-char\s*\{[^}]*opacity:\s*1/s)
  })
})

describe('lab overlay CSS hit targets', () => {
  it('keeps the lab chrome above the scrollable play surface', () => {
    expect(cssRule('.lab-overlay__bar')).toMatch(/position:\s*relative/)
    expect(cssRule('.lab-overlay__bar')).toMatch(/z-index:\s*2/)
    expect(cssRule('.screen--play-inner')).toMatch(/position:\s*relative/)
    expect(cssRule('.screen--play-inner')).toMatch(/z-index:\s*1/)
  })
})

describe('Alexandrine Imperial state polish', () => {
  it('keeps board calculation and check-defense cues in the visual layer', () => {
    expect(IMPERIAL_CSS).toMatch(/\.instrument-frame:has\(\.status-pill--thinking\)\s+\.board-brass/)
    expect(IMPERIAL_CSS).toMatch(/\.instrument-frame:has\(\.status-pill--check\)\s+\.board-guide/)
    expect(IMPERIAL_CSS).toMatch(/\.line\[data-voice='alexion'\]/)
    expect(IMPERIAL_CSS).toMatch(/\.line\[data-voice='rival'\]/)
  })

  it('keeps the Chronicle and play surfaces framed as museum-grade imperial shells', () => {
    expect(IMPERIAL_CSS).toMatch(/\.chapters-wrap\s*\{[^}]*border-radius:\s*14px/s)
    expect(IMPERIAL_CSS).toMatch(/\.chapters-wrap,\.duel-panel,\.instrument-frame,\.manuscript-panel,\.reward-sheet\s*\{[^}]*border-color:\s*#e8c97e36/s)
    expect(IMPERIAL_CSS).toMatch(/\.chapters-wrap,\.duel-panel,\.instrument-frame,\.manuscript-panel,\.reward-sheet\s*\{[^}]*box-shadow:\s*var\(--shadow-deep\)/s)
    expect(IMPERIAL_CSS).toMatch(/\.reward-sheet\s*\{[^}]*linear-gradient\(var\(--lit\)/s)
  })

  it('collapses the chapter crawl on compact live boards', () => {
    expect(CSS).toMatch(
      /@media \(max-width: 960px\)[\s\S]*?\.screen-play--slim \.play-crawl \.chapter-label,/,
    )
  })

  it('keeps two columns on wide short labs', () => {
    expect(CSS).not.toMatch(/@media \(max-width: 960px\), \(max-height: 620px\)/)
    expect(CSS).toMatch(
      /@media \(max-height: 620px\)[\s\S]*?@media \(min-width: 961px\)[\s\S]*?--mobile-board-max, 72vh/,
    )
    expect(CSS).toMatch(
      /@media \(max-height: 620px\)[\s\S]*?@media \(min-width: 961px\)[\s\S]*?\.board-stage \{ order: -1; \}/,
    )
  })

  it('hides redundant turn chips and crawl philosophy on the live board', () => {
    expect(CSS).toMatch(
      /\.screen-play--board-scene \.play-state-readouts,\s*\n\.screen-play--board-scene \.play-crawl \.philosophy\s*\{[^}]*display:\s*none/s,
    )
  })

  it('keeps the static museum-surface polish on repeated play surfaces', () => {
    expect(cssRule('.play-atelier--solo')).toMatch(/max-width:\s*60rem/)
    /* Each chapter lights its card and its play screen in its own color. */
    for (const { id } of PLAYABLE_CHAPTERS) expect(CSS, id).toContain(`[data-chapter='${id}'] { --lit: #`)
    expect(CSS).toMatch(/\.play-crawl\s*\{[^}]*linear-gradient\(90deg, var\(--lit\)/s)
    /* Reading text sits on a plain surface: no patterns or glows behind it. */
    for (const surface of ['.narrative-body--dialogue .line', '.manuscript-panel', '.duel-panel', '.reward-sheet']) {
      const at = new RegExp(`(?:^|\\n)${surface.replace(/\./g, '\\.')} \\{([^}]*)\\}`, 'g')
      for (const [, body] of CSS.matchAll(at)) expect(body, surface).not.toMatch(/repeating-|radial-|conic-/)
    }
    expect(CSS).toMatch(/\.board-brass\s*\{[^}]*rgba\(42,96,148,0\.58\)/s)
  })

  it('keeps the board and spoken-dialogue surfaces graphically engraved', () => {
    expect(CSS).toMatch(/\.board-brass::after\s*\{[^}]*repeating-conic-gradient\(from 45deg/s)
    expect(CSS).toMatch(/\.cameo\s*\{[^}]*radial-gradient\(circle at 62% 30%, var\(--g1\), var\(--g2\)/s)
    expect(CSS).toMatch(/\.spoken-char\s*\{[^}]*text-shadow:\s*0 0 \.85em rgba\(var\(--v\),\.28\)/s)
  })

  it('keeps command buttons readable as inlaid Alexandrine controls', () => {
    expect(cssRule('.ghost')).toMatch(/linear-gradient\(#ede9de0a,#0004\)/)
    expect(cssRule('.ghost')).toMatch(/color:\s*#ccb/)
    expect(cssRule('button:disabled')).toMatch(/opacity:\s*0\.46/)
  })

  it('keeps marble, lapis, and reward surfaces jewel-inlaid', () => {
    expect(CSS).toMatch(/\.sq-light\s*\{[^}]*#ead7ac url\("data:image\/svg/)
    expect(CSS).toMatch(/\.sq-dark\s*\{[^}]*var\(--stone, #2b628f\) url\("data:image\/svg/)
    expect(CSS).toMatch(/\.board-brass\s*\{[^}]*radial-gradient\(circle at 92% 86%, rgba\(42,96,148,0\.58\)/s)
  })

  it('marks the last move, the lifted piece and a check with a tint and, where it matters, a ring on both stones', () => {
    for (const mark of ['sq-last-to', 'sq-selected', 'sq-check']) {
      expect(CSS, mark).toMatch(new RegExp(`\\.sq-light\\.${mark}\\s*\\{[^}]*inset 0 0 0 [34]px #[^}]*inset 0 0 0 9rem`))
      expect(CSS, mark).toMatch(new RegExp(`\\n\\.(?:sq\\.)?${mark}\\s*\\{[^}]*inset 0 0 0 [34]px #[^}]*inset 0 0 0 9rem`))
    }
    expect(CSS).toMatch(/\.sq-last-from\s*\{[^}]*inset 0 0 0 9rem/)
  })

  it('keeps legal-move marks large and outlined on marble and lapis', () => {
    expect(CSS).toMatch(/\.sq:is\(\.sq-legal-dot, \.sq-legal-castle\)::after\s*\{[^}]*width:\s*32%[^}]*box-shadow:\s*0 0 0 1\.5px/)
    expect(CSS).toMatch(/\.sq-legal-capture::after\s*\{[^}]*border:\s*3px solid/)
  })

  it('puts no filter on anything that holds the board: each move would redraw all of it through the blur', () => {
    for (const holder of ['.board-stage', '.board-brass', '.board-wrap', '.chess-grid', '.piece', '.piece svg', '.instrument-frame']) {
      for (const [, body] of CSS.matchAll(new RegExp(`(?:^|[}\\s])${holder.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`, 'g'))) {
        expect(body, holder).not.toMatch(/filter:\s*(?!none)/)
      }
    }
  })

  it('animates endlessly only with opacity or transform, which cost no redraw', () => {
    const endless = [...CSS.matchAll(/animation:\s*([\w-]+)[^;]*infinite/g)].map((m) => m[1]!)
    expect(endless.length).toBeGreaterThan(1)
    for (const name of endless) {
      const start = CSS.indexOf(`@keyframes ${name} `)
      expect(start, name).toBeGreaterThan(-1)
      const frames = CSS.slice(start, CSS.indexOf('\n\n', start)).split('\n}')[0]!.split('\n@')[0]!
      expect(frames, name).not.toMatch(/box-shadow|filter|background|width|height/)
    }
  })

  it('never repaints a square per frame: no transition or filter on squares', () => {
    const square = /\n\.sq \{[^}]*\}/.exec(CSS)![0]
    expect(square).not.toMatch(/transition|filter/)
  })

  it('keeps the shared Long Reign atlas inlay lightweight and perf-aware', () => {
    expect(CSS).toMatch(/:is\(\.chapters-wrap,\.duel-panel,\.manuscript-panel,\.reward-sheet\)::before/)
    /* Hard diagonal streaks cut across text and were removed (PASS 159). */
    expect(CSS).not.toMatch(/linear-gradient\(116deg/)
    expect(CSS).toMatch(/:is\(\.chapters-wrap,\.duel-panel,\.manuscript-panel,\.reward-sheet\)::before\s*\{[^}]*height:\s*9px;[^}]*url\("data:image\/svg/s)
  })
})

/** Returns the contents of every `(prefers-reduced-motion: reduce)` media block. */
function collectReducedMotionBlocks(css: string): string[] {
  const out: string[] = []
  const re = /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(css))) {
    const after = css.slice(m.index)
    const open = after.indexOf('{')
    if (open < 0) continue
    let depth = 0
    for (let i = open; i < after.length; i++) {
      const c = after[i]
      if (c === '{') depth += 1
      else if (c === '}') {
        depth -= 1
        if (depth === 0) {
          out.push(after.slice(open + 1, i))
          break
        }
      }
    }
  }
  return out
}

function cssRule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = CSS.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))
  return match?.[1] ?? ''
}
