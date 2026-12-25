import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chess, type Move } from 'chess.js'
import type { BoardView } from '../chess/boardView'
import { PLAYABLE_CHAPTERS } from '../data/chapters'
import { STUDY_LINE_GUIDE } from '../data/strings'
import type { MatchHistoryEntry } from '../types'

vi.mock('./storage', () => ({
  loadSave: () => null,
  writeSave: vi.fn(),
  clearSave: vi.fn(),
  hasSave: () => false,
}))

/* The rival mates whenever it can, else answers ...e5 when legal, else its first legal move. */
vi.mock('../chess/aiAsync', async (importOriginal) => {
  const real = await importOriginal<typeof import('../chess/aiAsync')>()
  return {
    ...real,
    findBestMoveWithProfileAsync: async (chess: Chess): Promise<Move | null> => {
      const moves = chess.moves({ verbose: true })
      const mate = moves.find((m) => {
        const probe = new Chess(chess.fen())
        probe.move(m)
        return probe.isCheckmate()
      })
      return mate ?? moves.find((m) => m.san === 'e5') ?? moves[0] ?? null
    },
  }
})
vi.mock('../chess/openings', async (importOriginal) => {
  const real = await importOriginal<typeof import('../chess/openings')>()
  return { ...real, chooseOpeningBookMove: () => null }
})

import { GameFlow } from './gameFlow'
import type { ChessUiPayload } from './gameFlow'
import { noteGame } from './practice/practiceStore'
import type { FinishedGame, PracticeState } from './practice/practiceStore'
import { buildInProgressSnapshot, type SnapshotBuildContext } from './persistence/SnapshotManager'

/** 1. f3 e5: the player (White) plays g4 and is mated by Qh4#. */
const FOOLS_FEN = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
/** White mates in one (Qa8#). */
const WIN_FEN = '7k/8/6K1/8/8/8/8/Q7 w - - 0 1'
/** White's Kf7 stalemates Black (pawn locked, no dominance or lone king): an ordinary draw. */
const STALEMATE_FEN = '7k/7p/5K1P/8/8/8/8/8 w - - 0 1'

type Internals = {
  matchHistory: MatchHistoryEntry[]
  rivalMemory: Record<string, { games: number; losses: number }>
  history: string[]
  sanLog: string[]
  sanQuality: unknown[]
  evalTrace: number[]
  scriptedMoveIndex: number
  snapshots: { setPendingSnapshot(s: unknown): void }
  refreshScene(): void
  snapshotBuildContext(): SnapshotBuildContext
}

function makeFlow(history: MatchHistoryEntry[] = []) {
  const updates: ChessUiPayload[] = []
  const scored: FinishedGame[] = []
  const flow = new GameFlow(PLAYABLE_CHAPTERS, {
    onSceneChange: vi.fn(),
    onChessUpdate: (p) => {
      updates.push(p)
    },
    onChapterComplete: vi.fn(),
    onCampaignFinished: vi.fn(),
    onGameScored: (g) => scored.push({ ...g, sanLog: [...g.sanLog], history: [...g.history] }),
  })
  flow.board = {
    draw: vi.fn(),
    setInteraction: vi.fn(),
    setOrientation: vi.fn(),
    setCheckSquare: vi.fn(),
    setSkin: vi.fn(),
    showLegalFrom: vi.fn(),
  } as unknown as BoardView
  const f = flow as unknown as Internals
  f.matchHistory = history
  return { flow, f, scored, last: () => updates.at(-1)! }
}

function atAmara(history: MatchHistoryEntry[] = []) {
  const made = makeFlow(history)
  const ch = PLAYABLE_CHAPTERS.findIndex((c) => c.scenes.some((s) => s.id === 'c1-match-amara'))
  made.flow.highestUnlockedChapter = ch
  made.flow.jumpToScene(ch, PLAYABLE_CHAPTERS[ch]!.scenes.findIndex((s) => s.id === 'c1-match-amara'))
  return made
}

/** Continue the current game from a set position (a study line reached by play). */
function setPosition(flow: GameFlow, fen: string) {
  const f = flow as unknown as Internals
  flow.chess.load(fen)
  f.history = [fen]
  f.sanLog = []
  f.sanQuality = []
  f.evalTrace = []
  f.scriptedMoveIndex = 99 /* past the rival's authored script */
}

/** A real game from the scene's start (a reload replays it): 1. f3 e5. */
async function playF3(flow: GameFlow) {
  ;(flow as unknown as Internals).scriptedMoveIndex = 99
  flow.tryPlayerMove('f2', 'f3')
  await vi.advanceTimersByTimeAsync(5000)
  expect(flow.chess.fen()).toBe(FOOLS_FEN)
}

async function playG4AndGetMated(flow: GameFlow) {
  flow.tryPlayerMove('g2', 'g4')
  await vi.advanceTimersByTimeAsync(5000)
  expect(flow.chess.isCheckmate()).toBe(true)
}

describe('one game is scored once (playtest RP2, BI-3)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('hands the scored game to practice, once, with its costly move', async () => {
    const { flow, scored } = atAmara()
    await playF3(flow)
    await playG4AndGetMated(flow)
    flow.undo()
    await playG4AndGetMated(flow)
    expect(scored).toHaveLength(1)
    expect(scored[0]).toMatchObject({ sanLog: ['f3', 'e5', 'g4', 'Qh4#'], playerColor: 'w', rival: 'Amara' })
    const state: PracticeState = { suspects: [], mistakes: [] }
    noteGame(state, scored[0]!)
    expect(state.suspects).toMatchObject([{ fen: FOOLS_FEN, played: 'g4', rival: 'Amara', moveNo: 2 }])
  })

  it('taking back a recorded loss and losing again records nothing more', async () => {
    const { flow, f, last } = atAmara()
    setPosition(flow, FOOLS_FEN)
    await playG4AndGetMated(flow)
    expect(f.matchHistory.map((h) => h.outcome)).toEqual(['loss'])
    const ladder = flow.getLadderRating()
    expect(ladder.rated).toBe(1)
    expect(f.rivalMemory['c1-match-amara']).toMatchObject({ games: 1, losses: 1 })
    expect(last().boardGuide).not.toBe(STUDY_LINE_GUIDE.loss)

    /* Study the loss: Take back stays allowed. */
    expect(last().canUndo).toBe(true)
    flow.undo()
    expect(last().matchOutcome).toBeNull()
    expect(last().studyLine).toBe(true)
    expect(last().boardGuide).toBe(STUDY_LINE_GUIDE.loss)
    expect(last().canRetry).toBe(true) /* Run it back is on hand mid-study */

    await playG4AndGetMated(flow)
    expect(f.matchHistory).toHaveLength(1)
    expect(flow.getLadderRating()).toEqual(ladder)
    expect(f.rivalMemory['c1-match-amara']).toMatchObject({ games: 1, losses: 1 })
    expect(last().matchOutcome).toBe('loss')
    expect(last().studyLine).toBe(true)
  })

  it('a win reached after taking back a recorded loss does not count', async () => {
    const { flow, f, last } = atAmara()
    setPosition(flow, FOOLS_FEN)
    await playG4AndGetMated(flow)
    const ladder = flow.getLadderRating()
    const rank = flow.getRankPoints()
    flow.consumePendingRewards()
    flow.undo()

    setPosition(flow, WIN_FEN)
    flow.tryPlayerMove('a1', 'a8')
    expect(flow.chess.isCheckmate()).toBe(true)
    expect(last().matchOutcome).toBe('loss') /* the game's recorded result */
    expect(flow.canAdvance()).toBe(false)
    expect(last().boardGuide).toBe(STUDY_LINE_GUIDE.loss)
    expect(f.matchHistory.map((h) => h.outcome)).toEqual(['loss'])
    expect(flow.getLadderRating()).toEqual(ladder)
    expect(flow.getRankPoints()).toBe(rank)
    expect(flow.consumePendingRewards()).toEqual([])
  })

  it('Run it back starts a fresh game, which is scored', async () => {
    const { flow, f, last } = atAmara()
    setPosition(flow, FOOLS_FEN)
    await playG4AndGetMated(flow)
    flow.undo()
    expect(flow.retryCurrentBattle()).toBe(true)
    expect(last().studyLine).toBe(false)
    expect(last().boardGuide).not.toBe(STUDY_LINE_GUIDE.loss)
    setPosition(flow, FOOLS_FEN)
    await playG4AndGetMated(flow)
    expect(f.matchHistory.map((h) => h.outcome)).toEqual(['loss', 'loss'])
    expect(flow.getLadderRating().rated).toBe(2)
  })

  it('an ordinary draw taken back is study too: no second draw', () => {
    const { flow, f, last } = atAmara()
    setPosition(flow, STALEMATE_FEN)
    flow.tryPlayerMove('f6', 'f7')
    expect(flow.chess.isStalemate()).toBe(true)
    expect(f.matchHistory.map((h) => h.outcome)).toEqual(['draw'])
    flow.undo()
    expect(last().boardGuide).toBe(STUDY_LINE_GUIDE.draw)
    flow.tryPlayerMove('f6', 'f7')
    expect(f.matchHistory).toHaveLength(1)
    expect(flow.getLadderRating().rated).toBe(1)
  })

  it('duel: a loss taken back and lost again is scored once', async () => {
    const { flow, f, last } = makeFlow()
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    setPosition(flow, FOOLS_FEN)
    await playG4AndGetMated(flow)
    expect(f.matchHistory.map((h) => `${h.mode}:${h.outcome}`)).toEqual(['duel:loss'])
    const ladder = flow.getLadderRating()
    flow.undo()
    expect(last().boardGuide).toBe(STUDY_LINE_GUIDE.loss)
    await playG4AndGetMated(flow)
    expect(f.matchHistory).toHaveLength(1)
    expect(flow.getLadderRating()).toEqual(ladder)
    /* Run it back: a fresh duel game is scored again. */
    expect(flow.retryCurrentBattle()).toBe(true)
    setPosition(flow, FOOLS_FEN)
    await playG4AndGetMated(flow)
    expect(f.matchHistory).toHaveLength(2)
  })

  it('a reload of the study line keeps the game scored (two optional fields, nothing else new)', async () => {
    const { flow, f } = atAmara()
    await playF3(flow)
    await playG4AndGetMated(flow)
    flow.undo()
    const snap = JSON.parse(JSON.stringify(buildInProgressSnapshot(f.snapshotBuildContext())))
    expect(Object.keys(snap).sort()).toEqual(
      ['calibrationMoves', 'chapterIndex', 'fen', 'history', 'mode', 'playerColor', 'reliefStreak', 'sanLog', 'sanQuality', 'sceneIndex', 'scored', 'scriptedMoveIndex', 'sceneTendencies', 'study'].sort(),
    )
    expect(snap).toMatchObject({ scored: 'loss', study: true })

    const again = atAmara(JSON.parse(JSON.stringify(f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(snap)
    again.f.refreshScene()
    expect(again.flow.chess.fen()).toBe(FOOLS_FEN)
    expect(again.last().boardGuide).toBe(STUDY_LINE_GUIDE.loss)
    expect(again.last().studyLine).toBe(true)
    again.f.scriptedMoveIndex = 99
    await playG4AndGetMated(again.flow)
    expect(again.f.matchHistory).toHaveLength(1)
    expect(again.flow.canAdvance()).toBe(false)
  })

  it('a reload of a fresh game after Run it back is not study', async () => {
    const { flow, f } = atAmara()
    await playF3(flow)
    await playG4AndGetMated(flow)
    flow.retryCurrentBattle()
    await playF3(flow)
    const snap = JSON.parse(JSON.stringify(buildInProgressSnapshot(f.snapshotBuildContext())))
    const again = atAmara(JSON.parse(JSON.stringify(f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(snap)
    again.f.refreshScene()
    expect(again.last().studyLine).toBe(false)
    again.f.scriptedMoveIndex = 99
    await playG4AndGetMated(again.flow)
    expect(again.f.matchHistory).toHaveLength(2)
  })

  it('Reset after a reloaded loss starts a fresh, scored game that survives another reload', async () => {
    const { flow, f } = atAmara()
    await playF3(flow)
    await playG4AndGetMated(flow)
    expect(f.matchHistory.map((h) => h.outcome)).toEqual(['loss'])
    const lostSnap = JSON.parse(JSON.stringify(buildInProgressSnapshot(f.snapshotBuildContext())))

    /* Reload the finished loss, then Start over (Reset). */
    const mid = atAmara(JSON.parse(JSON.stringify(f.matchHistory)))
    mid.f.snapshots.setPendingSnapshot(lostSnap)
    mid.f.refreshScene()
    expect(mid.last().matchOutcome).toBe('loss')
    expect(mid.last().sessionRecovered).toBe(true)
    mid.flow.resetChessScene()
    /* The "Game restored where you left off." strip must not sit over an empty board. */
    expect(mid.last().sessionRecovered).toBe(false)
    expect(mid.last().studyLine).toBe(false)
    await playF3(mid.flow)
    const freshSnap = JSON.parse(JSON.stringify(buildInProgressSnapshot(mid.f.snapshotBuildContext())))

    /* Reload the fresh game mid-play: not a study line of the old loss. */
    const again = atAmara(JSON.parse(JSON.stringify(mid.f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(freshSnap)
    again.f.refreshScene()
    expect(again.flow.chess.fen()).toBe(FOOLS_FEN)
    expect(again.last().studyLine).toBe(false)
    expect(again.last().boardGuide).not.toBe(STUDY_LINE_GUIDE.loss)
    /* A win there counts. */
    const rated = again.flow.getLadderRating().rated
    setPosition(again.flow, WIN_FEN)
    again.flow.tryPlayerMove('a1', 'a8')
    expect(again.flow.chess.isCheckmate()).toBe(true)
    expect(again.last().matchOutcome).toBe('win')
    expect(again.f.matchHistory.map((h) => h.outcome)).toEqual(['loss', 'win'])
    expect(again.flow.getLadderRating().rated).toBe(rated + 1)
  })

  it('a reload of a finished loss, then Take back, is study (the save was written after the record)', async () => {
    /* A duel: no relief streak to read, so this is the finished-board rule alone. */
    const { flow, f } = makeFlow()
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    await playF3(flow)
    await playG4AndGetMated(flow)
    expect(f.matchHistory).toHaveLength(1)
    const snap = JSON.parse(JSON.stringify(buildInProgressSnapshot(f.snapshotBuildContext())))
    const again = makeFlow(JSON.parse(JSON.stringify(f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(snap)
    again.f.refreshScene()
    expect(again.flow.isInDuelMode()).toBe(true)
    expect(again.last().matchOutcome).toBe('loss')
    expect(again.last().studyLine).toBe(false)
    again.flow.undo()
    expect(again.last().boardGuide).toBe(STUDY_LINE_GUIDE.loss)
    await playG4AndGetMated(again.flow)
    expect(again.f.matchHistory).toHaveLength(1)
  })
})

/** Reload a saved Amara game. The harness sets lines up from a position, so the
    scene starts there for the replay (a real game reaching it is the case under test). */
function reloadAmara(snap: { history: string[] }, history: MatchHistoryEntry[]) {
  const amara = PLAYABLE_CHAPTERS.flatMap((c) => c.scenes).find((sc) => sc.id === 'c1-match-amara') as { fen?: string }
  const oldFen = amara.fen
  amara.fen = snap.history[0]
  try {
    const again = atAmara(JSON.parse(JSON.stringify(history)))
    again.f.snapshots.setPendingSnapshot(JSON.parse(JSON.stringify(snap)))
    again.f.refreshScene()
    return again
  } finally {
    amara.fen = oldFen
  }
}

const saved = (f: Internals) => JSON.parse(JSON.stringify(buildInProgressSnapshot(f.snapshotBuildContext())))

describe('a reload of a finished board keeps its score (review state-1, compat-1)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('match: draw recorded, take back, a study-line mate, reload: still a draw, no Advance', () => {
    const { flow, f, last } = atAmara()
    setPosition(flow, STALEMATE_FEN)
    flow.tryPlayerMove('f6', 'f7')
    expect(f.matchHistory.map((h) => h.outcome)).toEqual(['draw'])
    flow.undo()
    setPosition(flow, WIN_FEN)
    flow.tryPlayerMove('a1', 'a8')
    expect(flow.chess.isCheckmate()).toBe(true)
    expect(last().studyLine).toBe(true)
    const again = reloadAmara(saved(f), f.matchHistory)
    expect(again.flow.chess.isCheckmate()).toBe(true)
    expect(again.last().matchOutcome).toBe('draw')
    expect(again.last().studyLine).toBe(true)
    expect(again.last().boardGuide).toBe(STUDY_LINE_GUIDE.draw)
    expect(again.last().canRetry).toBe(true)
    expect(again.flow.canAdvance()).toBe(false)
    expect(again.flow.consumePendingRewards()).toEqual([])
    expect(again.f.matchHistory.map((h) => h.outcome)).toEqual(['draw'])
  })

  it('duel: loss recorded, take back, a study-line mate, reload: still the loss', async () => {
    const { flow, f, last } = makeFlow()
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    setPosition(flow, FOOLS_FEN)
    await playG4AndGetMated(flow)
    flow.undo()
    setPosition(flow, WIN_FEN)
    flow.tryPlayerMove('a1', 'a8')
    expect(last().matchOutcome).toBe('loss')
    const snap = saved(f)
    snap.duel.startFen = snap.history[0] /* harness: the line was set up from WIN_FEN */
    const again = makeFlow(JSON.parse(JSON.stringify(f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(snap)
    again.f.refreshScene()
    expect(again.flow.isInDuelMode()).toBe(true)
    expect(again.flow.chess.isCheckmate()).toBe(true)
    expect(again.last().matchOutcome).toBe('loss')
    expect(again.last().studyLine).toBe(true)
    expect(again.last().canRetry).toBe(true)
    expect(again.f.matchHistory.map((h) => h.outcome)).toEqual(['loss'])
  })

  it('an ordinary finished win reloads as that recorded win: verdict, Advance, recorded once', () => {
    const { flow, f } = atAmara()
    setPosition(flow, WIN_FEN)
    flow.tryPlayerMove('a1', 'a8')
    expect(f.matchHistory.map((h) => h.outcome)).toEqual(['win'])
    expect(flow.canAdvance()).toBe(true)
    const again = reloadAmara(saved(f), f.matchHistory)
    expect(again.last().matchOutcome).toBe('win')
    expect(again.last().studyLine).toBe(false)
    expect(again.last().sessionRecovered).toBe(true)
    expect(again.flow.canAdvance()).toBe(true)
    expect(again.f.matchHistory.map((h) => h.outcome)).toEqual(['win'])
    expect(again.flow.getLadderRating().rated).toBe(0)
  })

  it('an ordinary finished loss reloads as that recorded loss', async () => {
    const { flow, f } = atAmara()
    await playF3(flow)
    await playG4AndGetMated(flow)
    const again = atAmara(JSON.parse(JSON.stringify(f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(saved(f))
    again.f.refreshScene()
    expect(again.last().matchOutcome).toBe('loss')
    expect(again.last().studyLine).toBe(false)
    expect(again.last().boardGuide).not.toBe(STUDY_LINE_GUIDE.loss)
    expect(again.f.matchHistory).toHaveLength(1)
  })

  it('an older save (no relief streak, no grades, no accuracy; or no history at all) keeps a finished win', () => {
    const { flow, f } = atAmara()
    setPosition(flow, WIN_FEN)
    flow.tryPlayerMove('a1', 'a8')
    const snap = saved(f)
    delete snap.reliefStreak
    delete snap.sanQuality
    const history = JSON.parse(JSON.stringify(f.matchHistory)) as MatchHistoryEntry[]
    delete history[0]!.accuracy
    for (const h of [history, []]) {
      const again = reloadAmara(snap, h)
      expect(again.last().matchOutcome).toBe('win')
      expect(again.last().studyLine).toBe(false)
      expect(again.flow.canAdvance()).toBe(true)
    }
  })
})

describe('an unfinished study line stays scored across a reload (the `scored` field, v0.5.151)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('match: draw recorded, take back, reload mid-line: a later win does not count or advance', () => {
    const { flow, f, last } = atAmara()
    setPosition(flow, STALEMATE_FEN)
    flow.tryPlayerMove('f6', 'f7')
    flow.undo()
    expect(last().matchOutcome).toBeNull()
    const again = reloadAmara(saved(f), f.matchHistory)
    expect(again.last().studyLine).toBe(true)
    expect(again.last().boardGuide).toBe(STUDY_LINE_GUIDE.draw)
    setPosition(again.flow, WIN_FEN)
    again.flow.tryPlayerMove('a1', 'a8')
    expect(again.last().matchOutcome).toBe('draw')
    expect(again.flow.canAdvance()).toBe(false)
    expect(again.flow.consumePendingRewards()).toEqual([])
    expect(again.f.matchHistory.map((h) => h.outcome)).toEqual(['draw'])
  })

  it('duel: loss recorded, take back, reload mid-line: still that loss', async () => {
    const { flow, f } = makeFlow()
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    await playF3(flow)
    await playG4AndGetMated(flow)
    flow.undo()
    const again = makeFlow(JSON.parse(JSON.stringify(f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(saved(f))
    again.f.refreshScene()
    expect(again.last().studyLine).toBe(true)
    setPosition(again.flow, WIN_FEN)
    again.flow.tryPlayerMove('a1', 'a8')
    expect(again.last().matchOutcome).toBe('loss')
    expect(again.flow.consumePendingRewards()).toEqual([])
    expect(again.f.matchHistory.map((h) => h.outcome)).toEqual(['loss'])
    /* Run it back after the reload is a fresh, scored game. */
    expect(again.flow.retryCurrentBattle()).toBe(true)
    expect(again.last().studyLine).toBe(false)
    expect(saved(again.f).scored).toBeUndefined()
  })

  it('a study line mated again at the same length is still a study line after a reload', async () => {
    const { flow, f } = atAmara()
    await playF3(flow)
    await playG4AndGetMated(flow)
    flow.undo()
    await playG4AndGetMated(flow)
    const again = atAmara(JSON.parse(JSON.stringify(f.matchHistory)))
    again.f.snapshots.setPendingSnapshot(saved(f))
    again.f.refreshScene()
    expect(again.last().matchOutcome).toBe('loss')
    expect(again.last().studyLine).toBe(true)
  })

  it('a live game saves neither field, and a win claimed on an unfinished board is ignored', async () => {
    const { flow, f } = atAmara()
    await playF3(flow)
    const snap = saved(f)
    expect(snap).not.toHaveProperty('scored')
    expect(snap).not.toHaveProperty('study')
    const again = atAmara()
    again.f.snapshots.setPendingSnapshot({ ...snap, scored: 'win' })
    again.f.refreshScene()
    expect(again.last().studyLine).toBe(false)
    expect(again.last().matchOutcome).toBeNull()
  })
})

describe('try again from the costliest move', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('goes back to just before the move, says what to look for, and scores nothing more', async () => {
    const { flow, f, last } = atAmara()
    await playF3(flow)
    await playG4AndGetMated(flow)
    const ladder = flow.getLadderRating()
    expect(flow.costliestMoveNumber(), 'no number before the lesson is verified').toBeNull()
    expect(flow.returnToCostliestMoment()).toBe(false)
    expect(flow.getCostliestMomentLine()).toContain('2. g4 allowed a forced mate')
    expect(flow.costliestMoveNumber()).toBe(2)

    expect(flow.returnToCostliestMoment()).toBe(true)
    flow.flushDeferredIO()
    expect(flow.chess.fen()).toBe(FOOLS_FEN)
    expect(f.sanLog).toEqual(['f3', 'e5'])
    expect(f.history).toHaveLength(3)
    expect(last().boardGuide).toContain('2. g4 allowed a forced mate')
    expect(last().studyLine).toBe(true)
    expect(last().canRetry).toBe(true)
    expect(flow.canAdvance()).toBe(false)
    expect(buildInProgressSnapshot(f.snapshotBuildContext())).toMatchObject({ scored: 'loss', study: true })

    /* The lesson belongs to that position only; the sheet's lesson is gone with the finished board. */
    expect(flow.returnToCostliestMoment()).toBe(false)
    flow.tryPlayerMove('a2', 'a3')
    await vi.advanceTimersByTimeAsync(5000)
    flow.flushDeferredIO()
    expect(last().boardGuide).not.toContain('2. g4')
    expect(f.matchHistory).toHaveLength(1)
    expect(flow.getLadderRating()).toEqual(ladder)

    /* A new game through the same position is not that lesson. */
    expect(flow.retryCurrentBattle()).toBe(true)
    await playF3(flow)
    flow.flushDeferredIO()
    expect(last().boardGuide).not.toContain('2. g4')
  })

  it('reviews the finished game, and plays on from any move of the player’s', async () => {
    const { flow, f, last } = atAmara()
    expect(flow.reviewGame()).toBeNull()
    await playF3(flow)
    await playG4AndGetMated(flow)
    const game = flow.reviewGame()!
    expect(game).toMatchObject({ sanLog: ['f3', 'e5', 'g4', 'Qh4#'], playerColor: 'w', rival: 'Amara', canStudy: true })
    expect(game.history).toHaveLength(5)
    expect(game.lesson).toMatchObject({ ply: 2, line: flow.getCostliestMomentLine() })
    expect(game.lesson!.better).not.toBe('')

    expect(flow.studyFrom(1, null), 'the rival’s move').toBe(false)
    expect(flow.studyFrom(4, null), 'past the end').toBe(false)
    expect(flow.studyFrom(0, null)).toBe(true)
    flow.flushDeferredIO()
    expect(f.sanLog).toEqual([])
    expect(last().studyLine).toBe(true)
    expect(last().boardGuide).toContain('Study line')
    expect(flow.reviewGame(), 'a study line is not the game').toBeNull()
    expect(f.matchHistory).toHaveLength(1)
  })

  it('takes the habit counts of every undone move back out', async () => {
    const { flow, f } = atAmara()
    const counts = () => ({ ...flow.getTendencies() })
    f.scriptedMoveIndex = 99
    const start = counts()
    flow.tryPlayerMove('a2', 'a4')
    await vi.advanceTimersByTimeAsync(5000)
    const before = counts()
    expect(before.flankPawnPushes).toBe(start.flankPawnPushes + 1)
    flow.tryPlayerMove('h2', 'h4')
    await vi.advanceTimersByTimeAsync(5000)
    flow.tryPlayerMove('h4', 'h5')
    await vi.advanceTimersByTimeAsync(5000)
    expect(counts().flankPawnPushes).toBe(before.flankPawnPushes + 2)
    Object.assign(f, {
      scoredOutcome: 'loss',
      lastCostliestPly: 2,
      lastCostliestLine: '2. h4 cost about 1.0 pawns — the archive preferred e4.',
    })
    expect(flow.returnToCostliestMoment()).toBe(true)
    expect(f.sanLog).toHaveLength(2)
    expect(counts()).toEqual(before)
  })

  it('counts moves from the board’s first one, like the ledger, when a scene’s FEN starts later', () => {
    const { flow, f } = atAmara()
    /* c1-boss starts at move 2 of its FEN. */
    const start = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 2'
    f.history = Array.from({ length: 9 }, () => start)
    f.sanLog = ['Bc4', 'Nc6', 'a3', 'Bc5', 'a4', 'Qh4', 'h3', 'Qxf2#']
    Object.assign(f, { scoredOutcome: 'loss', lastCostliestPly: 6, lastCostliestLine: '4. h3 allowed a forced mate.' })
    expect(flow.costliestMoveNumber()).toBe(4)
  })

  it('takes the rival’s opening script back with the board', async () => {
    const { flow, f } = atAmara()
    flow.tryPlayerMove('a2', 'a4')
    await vi.advanceTimersByTimeAsync(5000)
    flow.tryPlayerMove('h2', 'h4')
    await vi.advanceTimersByTimeAsync(5000)
    f.scriptedMoveIndex = 5
    Object.assign(f, { scoredOutcome: 'loss', lastCostliestPly: 2, lastCostliestLine: '2. h4 cost about 1.0 pawns.' })
    expect(flow.returnToCostliestMoment()).toBe(true)
    expect(f.scriptedMoveIndex, 'one rival move is still on the board').toBe(1)
    flow.undo()
    expect(f.scriptedMoveIndex).toBe(0)
  })

  it('is not offered after a win', () => {
    const { flow, f } = atAmara()
    setPosition(flow, WIN_FEN)
    flow.tryPlayerMove('a1', 'a8')
    Object.assign(f, { lastCostliestPly: 0, lastCostliestLine: 'x' })
    expect(flow.costliestMoveNumber()).toBeNull()
    expect(flow.returnToCostliestMoment()).toBe(false)
    expect(flow.chess.isCheckmate()).toBe(true)
  })
})

describe('a reload keeps the lesson and the verdict', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const reload = (f: Internals, history: MatchHistoryEntry[]) => {
    const snap = buildInProgressSnapshot(f.snapshotBuildContext())
    const again = atAmara(history)
    again.f.snapshots.setPendingSnapshot(snap)
    again.f.refreshScene()
    return again
  }

  it('a game reloaded midway still names its costliest move when it ends', async () => {
    const first = atAmara()
    await playF3(first.flow)
    const { flow, f } = reload(first.f, [])
    f.scriptedMoveIndex = 99
    expect(f.sanLog).toEqual(['f3', 'e5'])
    expect(f.evalTrace).toHaveLength(2)
    await playG4AndGetMated(flow)
    expect(f.evalTrace).toHaveLength(4)
    expect(f.evalTrace.every(Number.isFinite)).toBe(true)
    expect(flow.getCostliestMomentLine()).toContain('2. g4 allowed a forced mate')
    expect(flow.costliestMoveNumber()).toBe(2)
  })

  it('a finished game reloaded keeps its lesson, rating change and turning point', async () => {
    const first = atAmara()
    await playF3(first.flow)
    await playG4AndGetMated(first.flow)
    const delta = first.flow.getLastRatingDelta()
    const record = first.f.matchHistory[0]!
    expect(delta).toBeLessThan(0)
    expect(record.ratingDelta).toBe(delta)
    expect(first.f.sanLog[record.turningPly!]).toBe(record.turningPointSan)

    const { flow, f } = reload(first.f, [record])
    expect(flow.getLastRatingDelta()).toBe(delta)
    expect(flow.getCostliestMomentLine()).toContain('2. g4')
    expect(flow.returnToCostliestMoment()).toBe(true)
    expect(flow.chess.fen()).toBe(FOOLS_FEN)
    expect(f.matchHistory).toHaveLength(1)

    /* A record from before the field: the sheet leaves the change out, not "0". */
    const { ratingDelta: _r, ...old } = record
    expect(reload(first.f, [old as MatchHistoryEntry]).flow.getLastRatingDelta()).toBeNull()
  })
})
