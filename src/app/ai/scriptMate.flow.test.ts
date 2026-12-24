import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chess, type Move } from 'chess.js'
import { PLAYABLE_CHAPTERS } from '../../data/chapters'

vi.mock('../storage', () => ({ loadSave: () => null, writeSave: vi.fn(), clearSave: vi.fn(), hasSave: () => false }))
/* The engine finds a mate when there is one; it answers a6 otherwise, a move no script starts with. */
vi.mock('../../chess/aiAsync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../chess/aiAsync')>()),
  findBestMoveWithProfileAsync: async (chess: Chess): Promise<Move | null> => {
    const moves = chess.moves({ verbose: true })
    return moves.find((m) => m.san.endsWith('#')) ?? moves.find((m) => m.san === 'a6') ?? moves[0] ?? null
  },
}))

import { GameFlow } from '../gameFlow'
import { mateInOneOnBoard } from './aiTurnController'

/** 1. f3 e5, White to play: 2. g4 allows Qh4#. */
const FOOLS_FEN = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
const BRAM = 'c9-match-bram'

function atBram() {
  const flow = new GameFlow(PLAYABLE_CHAPTERS, {
    onSceneChange: vi.fn(), onChessUpdate: vi.fn(), onChapterComplete: vi.fn(), onCampaignFinished: vi.fn(),
  })
  const ch = PLAYABLE_CHAPTERS.findIndex((c) => c.scenes.some((s) => s.id === BRAM))
  flow.highestUnlockedChapter = ch
  flow.jumpToScene(ch, PLAYABLE_CHAPTERS[ch]!.scenes.findIndex((s) => s.id === BRAM))
  flow.chess.load(FOOLS_FEN)
  return flow
}

describe('an authored opening does not play past a mate in one', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('sees the mate', () => {
    expect(mateInOneOnBoard(new Chess(FOOLS_FEN))).toBe(false)
    const chess = new Chess(FOOLS_FEN)
    chess.move('g4')
    expect(mateInOneOnBoard(chess)).toBe(true)
  })

  it('the last rival mates instead of reciting the first scripted reply', async () => {
    const flow = atBram()
    flow.tryPlayerMove('g2', 'g4')
    await vi.advanceTimersByTimeAsync(6000)
    expect(flow.chess.isCheckmate()).toBe(true)
  })

  it('still recites it when there is no mate', async () => {
    const flow = atBram()
    flow.tryPlayerMove('e2', 'e4')
    await vi.advanceTimersByTimeAsync(6000)
    const scene = PLAYABLE_CHAPTERS.flatMap((c) => c.scenes).find((s) => s.id === BRAM)!
    const script = scene.type === 'match' ? scene.scriptedBlackSans! : []
    const expected = new Chess(FOOLS_FEN)
    expected.move('e4')
    expected.move(script[0]!)
    expect(flow.chess.fen()).toBe(expected.fen())
  })
})
