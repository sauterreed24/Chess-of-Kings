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

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
/* Scholar's mate on the board: Qxf7# ends the match. */
const MATE_IN_ONE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'

function setup(fen: string) {
  const chapters: Chapter[] = PLAYABLE_CHAPTERS.map((chapter) => ({
    ...chapter,
    scenes: chapter.scenes.map((scene) =>
      scene.type === 'match' && scene.id === 'c1-match-amara' ? { ...scene, fen, scriptedBlackSans: undefined } : scene,
    ),
  }))
  const flow = new GameFlow(chapters, {
    onSceneChange: vi.fn(),
    onChessUpdate: vi.fn(),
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
  return flow
}

describe('Reset asks before it throws a live game away (RP4, KS9-3)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('asks once the player has moved, also while the rival thinks', async () => {
    const flow = setup(START)
    expect(flow.resetNeedsConfirm()).toBe(false) /* empty board */
    flow.tryPlayerMove('e2' as never, 'e4' as never)
    expect(flow.resetNeedsConfirm()).toBe(true)
    await vi.advanceTimersByTimeAsync(3000)
    expect(flow.chess.history().length).toBe(2)
    expect(flow.resetNeedsConfirm()).toBe(true)
    flow.resetChessScene()
    expect(flow.resetNeedsConfirm()).toBe(false)
  })

  it('does not ask in a puzzle whose proof slipped: nothing is at stake (UI-3)', async () => {
    const flow = setup(START)
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, PLAYABLE_CHAPTERS[1]!.scenes.findIndex((s) => s.id === 'c1-puzzle-mate'))
    flow.tryPlayerMove('e5' as never, 'a5' as never) /* not mate: the proof slips */
    await vi.advanceTimersByTimeAsync(3000)
    /* Qa5+ Kc8: no mate left on the board, the guide says Take back. */
    expect(flow.chess.history()).toEqual(['Qa5+', 'Kc8'])
    expect(flow.chess.isCheckmate()).toBe(false)
    expect(flow.resetNeedsConfirm()).toBe(false)
  })

  it('does not ask on a calibration board', async () => {
    const flow = setup(START)
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(0, PLAYABLE_CHAPTERS[0]!.scenes.findIndex((s) => s.id === 'pr-calibration'))
    flow.tryPlayerMove('e2' as never, 'e4' as never)
    await vi.advanceTimersByTimeAsync(3000)
    expect(flow.chess.history()).toHaveLength(2)
    expect(flow.resetNeedsConfirm()).toBe(false)
  })

  it('asks in a live duel', async () => {
    const flow = setup(START)
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    flow.tryPlayerMove('e2' as never, 'e4' as never)
    await vi.advanceTimersByTimeAsync(3000)
    expect(flow.resetNeedsConfirm()).toBe(true)
  })

  it('does not ask once the game is over', async () => {
    const flow = setup(MATE_IN_ONE)
    flow.tryPlayerMove('h5' as never, 'f7' as never)
    await vi.advanceTimersByTimeAsync(3000)
    expect(flow.chess.isCheckmate()).toBe(true)
    expect(flow.resetNeedsConfirm()).toBe(false)
  })
})
