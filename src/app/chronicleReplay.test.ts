import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { buildReplayFens, formatEchoTimeline, renderEchoBoardFen } from './chronicleReplay'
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
    const cells = html.match(/class="echo-sq echo-sq--/g)
    expect(cells?.length).toBe(64)
    expect(html.match(/class="sq-facet"/g)?.length).toBe(64)
    expect(html.match(/sq-label--rank/g)?.length).toBe(8)
    expect(html.match(/sq-label--file/g)?.length).toBe(8)
    expect(html).toContain('font-size:0.7rem')
    expect(html).toContain('piece-carve')
    expect(html).toContain('class="piece piece--w"')
    expect(html).toContain('stroke-width="2.4"')
    expect(renderEchoBoardFen(new Chess().fen(), 'alexandrine-ornate')).toContain('--piece-stroke:#6b4e14')
    /* Standard chess parity: a8 (index 0) is light, h8 (7) dark, a1 (56) dark, h1 (63) light. */
    const classes = [...html.matchAll(/class="echo-sq (echo-sq--(?:light|dark))"/g)].map((m) => m[1])
    expect(classes[0]).toBe('echo-sq--light')
    expect(classes[7]).toBe('echo-sq--dark')
    expect(classes[56]).toBe('echo-sq--dark')
    expect(classes[63]).toBe('echo-sq--light')
  })

  it('renderEchoBoardFen recovers from invalid FEN', () => {
    const warn = console.warn
    const spy = (..._args: unknown[]) => {}
    console.warn = spy as typeof console.warn
    try {
      const html = renderEchoBoardFen('not-a-fen-at-all', 'classic-royal')
      const cells = html.match(/class="echo-sq echo-sq--/g)
      expect(cells?.length).toBe(64)
    } finally {
      console.warn = warn
    }
  })
})
