import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { buildReplayFens, formatEchoTimeline, glideEchoStep, renderEchoBoardFen } from './chronicleReplay'
import type { MatchHistoryEntry } from '../types'

function entry(partial: Partial<MatchHistoryEntry> & Pick<MatchHistoryEntry, 'id'>): MatchHistoryEntry {
  return {
    timestamp: 1,
    mode: 'duel',
    sourceId: 's',
    opponentId: 'x',
    opponentLabel: 'X',
    outcome: 'win',
    moves: 3,
    styleGrade: 'B',
    turningPointSan: 'Nf3',
    ...partial,
  }
}

describe('chronicleReplay', () => {
  it('buildReplayFens returns start position and stops on illegal SAN', () => {
    const start = new Chess().fen()
    const fens = buildReplayFens(
      entry({
        id: 'a',
        replayStartFen: start,
        replaySans: ['e4', 'zzz-invalid', 'Nf6'],
      }),
    )
    expect(fens.length).toBe(2)
    expect(fens[0]).toBe(start)
    expect(fens[1]).toMatch(/rnbqkbnr\/pppppppp\/8\/8\/4P3\/8\/PPPP1PPP\/RNBQKBNR b/)
  })

  it('formatEchoTimeline escapes SAN text', () => {
    const html = formatEchoTimeline(
      entry({
        id: 'b',
        replaySans: ['<script>'],
        turningPointSan: 'e4',
      }),
      0,
    )
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('<script>')
    expect(html).toContain('font-size:0.7rem')
    expect(html).toContain('echo-active')

    const stepZero = formatEchoTimeline(
      entry({ id: 'b0', replaySans: ['e4', 'e5'], turningPointSan: 'e4' }),
      -1,
    )
    expect(stepZero).not.toContain('echo-active')
  })

  it('renderEchoBoardFen renders 64 cells', () => {
    const html = renderEchoBoardFen(new Chess().fen(), 'classic-royal')
    const cells = html.match(/class="echo-sq sq-/g)
    expect(cells?.length).toBe(64)
    expect(html.match(/sq-label--rank/g)?.length).toBe(8)
    expect(html.match(/sq-label--file/g)?.length).toBe(8)
    expect(html).toContain('font-size:0.7rem')
    expect(html).toContain('class="piece piece--w"')
    expect(html.match(/class="svg-piece /g)?.length).toBe(32)
    expect(renderEchoBoardFen(new Chess().fen(), 'alexandrine-ornate')).toContain('url(#pc-aw-b)')
    /* Standard chess parity: a8 (index 0) is light, h8 (7) dark, a1 (56) dark, h1 (63) light. */
    const classes = [...html.matchAll(/class="echo-sq (sq-(?:light|dark))"/g)].map((m) => m[1])
    expect(classes[0]).toBe('sq-light')
    expect(classes[7]).toBe('sq-dark')
    expect(classes[56]).toBe('sq-dark')
    expect(classes[63]).toBe('sq-light')
  })

  it('renderEchoBoardFen recovers from invalid FEN', () => {
    const warn = console.warn
    const spy = (..._args: unknown[]) => {}
    console.warn = spy as typeof console.warn
    try {
      const html = renderEchoBoardFen('not-a-fen-at-all', 'classic-royal')
      const cells = html.match(/class="echo-sq sq-/g)
      expect(cells?.length).toBe(64)
    } finally {
      console.warn = warn
    }
  })
})

describe('glideEchoStep', () => {
  it('glides the moved piece from the square it left, and nothing without a step', () => {
    const fens = buildReplayFens(entry({ id: 'g', replaySans: ['e4', 'e5', 'Nf3'] }))
    const root = document.createElement('div')
    root.innerHTML = renderEchoBoardFen(fens[3]!, 'classic-royal')
    const started: Array<[Element, Keyframe[]]> = []
    const own = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
    Element.prototype.animate = function (this: Element, frames: unknown) {
      started.push([this, frames as Keyframe[]])
      return {} as Animation
    }
    try {
      glideEchoStep(root, fens[3], fens[3])
      expect(started).toHaveLength(0)
      glideEchoStep(root, fens[2], fens[3])
      expect(started).toHaveLength(1)
      expect(started[0]![0].closest('.echo-sq')).toBe(root.querySelectorAll('.echo-sq')[45]) /* f3 */
      expect(String(started[0]![1][0]!.transform)).toContain('translate(100.00%, 200.00%)')
      document.documentElement.classList.add('force-reduced-motion')
      glideEchoStep(root, fens[2], fens[3])
      expect(started).toHaveLength(1)
    } finally {
      document.documentElement.classList.remove('force-reduced-motion')
      if (own) Object.defineProperty(Element.prototype, 'animate', own)
      else delete (Element.prototype as { animate?: unknown }).animate
    }
  })
})
