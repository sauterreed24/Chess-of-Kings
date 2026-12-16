import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardView } from '../chess/boardView'
import { PLAYABLE_CHAPTERS } from '../data/chapters'
import type { MoveQuality } from './gameFlow'

vi.mock('./storage', () => ({
  loadSave: () => null,
  writeSave: vi.fn(),
  clearSave: vi.fn(),
  hasSave: () => false,
}))

import { GameFlow } from './gameFlow'

/* White (the player) is down a queen, rook and bishop for a knight: about -14,
   past the eval bar's ±12 clamp, with no mate in sight for either side. */
const LOST_FEN = 'qrb4k/1p4pp/8/8/3N4/7P/5PPK/8 w - - 0 1'

function lostMatch() {
  const flow = new GameFlow(PLAYABLE_CHAPTERS, {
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
  const ch = PLAYABLE_CHAPTERS.findIndex((c) => c.scenes.some((s) => s.id === 'c1-match-amara'))
  flow.highestUnlockedChapter = ch
  flow.jumpToScene(ch, PLAYABLE_CHAPTERS[ch]!.scenes.findIndex((s) => s.id === 'c1-match-amara'))
  const f = flow as unknown as { history: string[]; sanLog: string[]; sanQuality: MoveQuality[]; evalTrace: number[] }
  flow.chess.load(LOST_FEN)
  f.history = [LOST_FEN]
  f.sanLog = []
  f.sanQuality = []
  f.evalTrace = []
  return { flow, f }
}

describe('move marks in an already-lost position (playtest NP1/RP3)', () => {
  beforeEach(() => {
    vi.useFakeTimers() /* the rival never replies: one graded ply per test */
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a knight hung at -14 is marked a mistake or blunder, though the bar stays at -12', () => {
    const { flow, f } = lostMatch()
    flow.tryPlayerMove('d4', 'c6') /* b7xc6 wins it */
    expect(f.sanLog).toEqual(['Nc6'])
    expect(['mistake', 'blunder']).toContain(f.sanQuality[0])
    expect(f.evalTrace[0]).toBe(-1200) /* the bar and recap trace keep the display clamp */
  })

  it("a quiet move in a lost position never earns '!'", () => {
    const { flow, f } = lostMatch()
    flow.tryPlayerMove('d4', 'f3')
    expect(f.sanLog).toEqual(['Nf3'])
    expect(f.sanQuality[0]).not.toBe('good')
    expect(f.sanQuality[0]).not.toBe('brilliant')
  })
})
