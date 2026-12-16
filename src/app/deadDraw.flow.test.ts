import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardView } from '../chess/boardView'
import { PLAYABLE_CHAPTERS } from '../data/chapters'
import type { Chapter } from '../types'

vi.mock('./storage', () => ({
  loadSave: () => null,
  writeSave: vi.fn(),
  clearSave: vi.fn(),
  hasSave: () => false,
}))

import { GameFlow } from './gameFlow'
import type { ChessUiPayload } from './gameFlow'

/* White (player) rook against Black's bishop, sixteen quiet plies already
   played: the holdout ending that never finished. */
const ROOK_V_BISHOP = '8/k2b4/8/4K3/8/1R6/8/8 w - - 16 120'

function setup(fen: string) {
  const chapters: Chapter[] = PLAYABLE_CHAPTERS.map((chapter) => ({
    ...chapter,
    scenes: chapter.scenes.map((scene) =>
      scene.type === 'match' && scene.id === 'c1-match-amara' ? { ...scene, fen, scriptedBlackSans: undefined } : scene,
    ),
  }))
  const updates: ChessUiPayload[] = []
  const flow = new GameFlow(chapters, {
    onSceneChange: vi.fn(),
    onChessUpdate: (p) => {
      updates.push(p)
    },
    onChapterComplete: vi.fn(),
    onCampaignFinished: vi.fn(),
  })
  flow.board = {
    draw: vi.fn(),
    setInteraction: vi.fn(),
    setOrientation: vi.fn(),
    setCheckSquare: vi.fn(),
    setSkin: vi.fn(),
    showLegalFrom: vi.fn(),
  } as unknown as BoardView
  flow.highestUnlockedChapter = 1
  flow.jumpToScene(1, chapters[1]!.scenes.findIndex((s) => s.id === 'c1-match-amara'))
  expect(flow.chess.fen()).toBe(fen)
  return { flow, last: () => updates.at(-1)! }
}

/* Quiet king steps on the e-file; the rook on b3 stays defended by nothing
   the bishop can reach, so no capture resets the count. */
const QUIET: Array<[string, string]> = [
  ['e5', 'e4'],
  ['e4', 'e5'],
  ['e5', 'e4'],
]

describe('a dead draw ends the match', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('rook against bishop: a draw after ten quiet moves, and only a win advances', async () => {
    const { flow, last } = setup(ROOK_V_BISHOP)
    for (const [from, to] of QUIET) {
      if (last().matchOutcome) break
      flow.tryPlayerMove(from as never, to as never)
      await vi.advanceTimersByTimeAsync(3000)
    }
    expect(last().matchOutcome).toBe('draw')
    expect(last().status).toMatch(/^Dead draw/)
    expect(flow.chess.history().length).toBe(4) /* 2 player moves, 2 replies: clock 16 → 20 */
    expect(flow.canAdvance()).toBe(false)
    const history = (flow as unknown as { matchHistory: Array<{ outcome: string }> }).matchHistory
    expect(history.map((h) => h.outcome)).toEqual(['draw'])
    flow.tryPlayerMove('e5' as never, 'e4' as never)
    expect(flow.chess.history().length).toBe(4) /* the board is closed */
    /* Final over the board: a take-back would end and record the same draw again. */
    expect(last().canUndo).toBe(false)
    flow.undo()
    expect(flow.chess.history().length).toBe(4)
    expect(history).toHaveLength(1)
    flow.resetChessScene()
    expect(last().matchOutcome).toBeNull()
  })

  it('a lone king against a rook is never a dead draw: the rival resigns instead', async () => {
    const { flow, last } = setup('8/k7/8/4K3/8/1R6/8/8 w - - 60 120')
    for (const [from, to] of QUIET) {
      if (last().matchOutcome) break
      flow.tryPlayerMove(from as never, to as never)
      await vi.advanceTimersByTimeAsync(3000)
    }
    expect(last().matchOutcome).toBe('win')
    expect(last().status).toMatch(/^Resigned/)
  })
})
