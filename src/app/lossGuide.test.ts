import { describe, expect, it, vi } from 'vitest'
import type { BoardView } from '../chess/boardView'
import { PLAYABLE_CHAPTERS } from '../data/chapters'

vi.mock('./storage', () => ({
  loadSave: () => null,
  writeSave: vi.fn(),
  clearSave: vi.fn(),
  hasSave: () => false,
}))

import { GameFlow } from './gameFlow'

/* Playtest (session 7): after losing a must-win match the board guide said
   "Proof sealed. Continue when Advance appears." — Advance never comes after a loss. */
function matchFlow() {
  const flow = new GameFlow(PLAYABLE_CHAPTERS, {
    onSceneChange: vi.fn(),
    onChessUpdate: vi.fn(),
    onChapterComplete: vi.fn(),
    onCampaignFinished: vi.fn(),
  })
  flow.board = { draw: vi.fn(), setInteraction: vi.fn(), setOrientation: vi.fn(), setCheckSquare: vi.fn(), setSkin: vi.fn(), showLegalFrom: vi.fn() } as unknown as BoardView
  const ch = PLAYABLE_CHAPTERS.findIndex((c) => c.scenes.some((s) => s.id === 'c1-match-amara'))
  flow.highestUnlockedChapter = ch
  flow.jumpToScene(ch, PLAYABLE_CHAPTERS[ch]!.scenes.findIndex((s) => s.id === 'c1-match-amara'))
  return flow
}
const guide = (flow: GameFlow) =>
  (flow as unknown as { boardGuideText(s: unknown): string }).boardGuideText(flow.currentScene())

describe('board guide at the end of a match', () => {
  it('after a loss, points to Run it back instead of a missing Advance', () => {
    const flow = matchFlow()
    expect(flow.playerColor).toBe('w')
    flow.chess.load('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')
    expect(guide(flow)).toMatch(/Match lost — only a win advances\. Run it back/)
    expect(guide(flow)).not.toMatch(/Advance appears/)
  })
  it('after a dead draw, says why the game ended (the board still has legal moves)', () => {
    const flow = matchFlow()
    flow.chess.load('8/k2b4/8/4K3/8/1R6/8/8 w - - 20 122')
    expect(guide(flow)).toBe(
      'Match drawn (a dead draw: neither side can force a win) — only a win advances. Run it back to try again.',
    )
  })
  it('past 100 quiet plies a match is still live (no 50-move rule in matches)', () => {
    const flow = matchFlow()
    flow.chess.load('8/1k6/8/8/8/8/1K6/3Q4 w - - 100 120')
    expect(flow.chess.isGameOver()).toBe(true) /* chess.js applies the 50-move rule */
    expect(guide(flow)).not.toMatch(/Proof sealed|Advance|Run it back/)
    let payload: { boardOver?: boolean; canHint: boolean } | null = null
    ;(flow as unknown as { handlers: { onChessUpdate(p: unknown): void } }).handlers.onChessUpdate = (p) => {
      payload = p as { boardOver?: boolean; canHint: boolean }
    }
    ;(flow as unknown as { emitChessNow(): void }).emitChessNow()
    expect(payload!.boardOver).toBe(false)
    expect(payload!.canHint).toBe(true)
    flow.requestHint() /* used to return at once: the Hint button did nothing */
    expect((flow as unknown as { lastCoachTip: string | null }).lastCoachTip).toMatch(/^Hint — /)
  })
  it('after a win, still says Advance appears', () => {
    const flow = matchFlow()
    flow.chess.load('rnbqkbnr/ppppp2p/5p2/6pQ/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 3')
    expect(guide(flow)).toMatch(/Advance appears/)
  })
})
