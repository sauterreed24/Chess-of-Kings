import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { BoardView } from '../chess/boardView'
import { PLAYABLE_CHAPTERS } from '../data/chapters'

vi.mock('./storage', () => ({
  loadSave: () => null,
  writeSave: vi.fn(),
  clearSave: vi.fn(),
  hasSave: () => false,
}))

import { GameFlow } from './gameFlow'
import { writeSave } from './storage'

function mockBoard(): Pick<BoardView, 'draw' | 'setInteraction' | 'setOrientation' | 'setCheckSquare' | 'setSkin' | 'showLegalFrom'> {
  return {
    draw: vi.fn(),
    setInteraction: vi.fn(),
    setOrientation: vi.fn(),
    setCheckSquare: vi.fn(),
    setSkin: vi.fn(),
    showLegalFrom: vi.fn(),
  }
}

describe('GameFlow AI / puzzles', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('after a non-solving puzzle move, opponent plays within the thinking delay', async () => {
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2)

    expect(flow.currentScene().id).toBe('c1-tutorial-hanging')

    /* Suboptimal but legal — d4 is occupied so the bishop cannot “slide through” to e3 */
    flow.tryPlayerMove('c3', 'b4')

    await vi.advanceTimersByTimeAsync(500)

    const log = (flow as unknown as { sanLog: string[] }).sanLog
    expect(log.length).toBeGreaterThanOrEqual(2)
    expect(flow.chess.turn()).toBe('w')
  })

  it('does not file a court dossier on teaching puzzles', () => {
    let latest: { aiPersona: string | null } | null = null
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: (payload) => {
        latest = payload
      },
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2)
    expect(flow.currentScene().id).toBe('c1-tutorial-hanging')
    expect(latest?.aiPersona).toBeNull()
  })

  it('does not announce Draw or a king-hunt pulse after the hanging-knight capture', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2)
    expect(flow.currentScene().id).toBe('c1-tutorial-hanging')
    onChessUpdate.mockClear()
    flow.tryPlayerMove('c3', 'd4')
    const latest = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(latest?.status ?? '').not.toMatch(/draw/i)
    expect(latest?.matchOutcome).toBeNull()
    expect(latest?.tacticalPulse).toBeNull()
    expect(latest?.coachTip).toBeNull()
    expect(latest?.mentorInsight).toBeNull()
    expect(latest?.boardGuide).toMatch(/proof sealed/i)
  })

  it('a spent puzzle (dead draw without the proof) points to Reset, not a missing Advance', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2)
    expect(flow.currentScene().id).toBe('c1-tutorial-hanging')
    /* The first-puzzle novice line: the bishop wanders, the knight takes it. */
    flow.chess.load('8/8/8/8/5n2/5k2/3K4/8 w - - 0 40')
    ;(flow as unknown as { emitChess(): void }).emitChess()
    const spent = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(flow.canAdvance()).toBe(false)
    expect(spent?.puzzleSpent).toBe(true)
    expect(spent?.boardGuide).toMatch(/Reset to try again/)
    expect(spent?.boardGuide).not.toMatch(/Advance appears/)

    flow.resetChessScene()
    const fresh = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(fresh?.puzzleSpent).toBe(false)
  })

  it('says when a missed move let the one-move proof slip, and points to Take back', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2)
    expect(flow.currentScene().id).toBe('c1-tutorial-hanging')
    const f = flow as unknown as { sanLog: string[]; history: string[]; emitChess(): void }
    const latest = () => onChessUpdate.mock.calls.at(-1)?.[0]

    /* 1. Bd2? Ke7: the knight is no longer loose, no capture wins material. */
    const start = flow.chess.fen()
    flow.chess.load('8/4k3/8/8/3n4/8/3B4/3K4 w - - 2 2')
    f.sanLog = ['Bd2', 'Ke7']
    f.history = [start, '8/8/5k2/8/3n4/8/3B4/3K4 b - - 1 1', flow.chess.fen()]
    f.emitChess()
    expect(latest()?.boardGuide).toMatch(/let the proof slip — Take back to try again/)
    flow.requestHint()
    expect(latest()?.coachTip).toMatch(/Take back once: the proof was on the board before your last move/)

    /* A second miss (2. Bf4 Kd7): two take backs reach the proof again. */
    flow.chess.load('8/3k4/8/8/3n1B2/8/8/3K4 w - - 4 3')
    f.sanLog = ['Bd2', 'Ke7', 'Bf4', 'Kd7']
    f.history = [start, '8/8/5k2/8/3n4/8/3B4/3K4 b - - 1 1', '8/4k3/8/8/3n4/8/3B4/3K4 w - - 2 2', '8/4k3/8/8/3n1B2/8/8/3K4 b - - 3 2', flow.chess.fen()]
    flow.requestHint()
    expect(latest()?.coachTip).toMatch(/Take back 2 times/)

    /* 1. Ba1 Ke5: Bxd4 would seal the puzzle, but Kxd4 wins the bishop back —
       not the lesson, so it counts as a slip and the Hint will not mark it. */
    flow.chess.load('8/8/8/4k3/3n4/8/8/B2K4 w - - 2 2')
    f.sanLog = ['Ba1', 'Ke5']
    f.history = [start, '8/8/5k2/8/3n4/8/8/B2K4 b - - 1 1', flow.chess.fen()]
    f.emitChess()
    expect(latest()?.boardGuide).toMatch(/let the proof slip/)
    expect(latest()?.puzzleSlipped).toBe(true)

    /* 1. Kc1 Kg6: the knight is still loose and the king too far — the goal stands. */
    flow.chess.load('8/8/6k1/8/3n4/2B5/8/2K5 w - - 2 2')
    f.sanLog = ['Kc1', 'Kg6']
    f.history = [start, '8/8/5k2/8/3n4/2B5/8/2K5 b - - 1 1', flow.chess.fen()]
    f.emitChess()
    expect(latest()?.boardGuide).toMatch(/Take the loose knight/)
    expect(latest()?.puzzleSlipped).toBe(false)

    /* The untouched puzzle never claims a slip. */
    flow.resetChessScene()
    expect(latest()?.boardGuide).not.toMatch(/slip/)
  })

  it('a king walk is not the castling lesson: after 1. Kf1 the proof has slipped', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 4)
    expect(flow.currentScene().id).toBe('c1-tutorial-castle')
    const f = flow as unknown as { sanLog: string[]; history: string[]; emitChess(): void }
    const start = flow.chess.fen()
    flow.chess.move('Kf1')
    const mid = flow.chess.fen()
    flow.chess.move('d6')
    f.sanLog = ['Kf1', 'd6']
    f.history = [start, mid, flow.chess.fen()]
    f.emitChess()
    /* Kg1 would still put the king on g1 (and seal), but castling is the lesson. */
    expect(onChessUpdate.mock.calls.at(-1)?.[0]?.boardGuide).toMatch(/let the proof slip/)
    flow.requestHint()
    expect(onChessUpdate.mock.calls.at(-1)?.[0]?.coachTip).toMatch(/Take back once/)
  })

  it('every puzzle\'s Hint marks a move that completes its proof, in the authored words', () => {
    const wrong: string[] = []
    for (const [ch, chapter] of PLAYABLE_CHAPTERS.entries()) {
      for (const [sc, scene] of chapter.scenes.entries()) {
        if (scene.type !== 'puzzle') continue
        const onChessUpdate = vi.fn()
        let marked: [string, string | null] | null = null
        const flow = new GameFlow(PLAYABLE_CHAPTERS, {
          onSceneChange: vi.fn(),
          onChessUpdate,
          onChapterComplete: vi.fn(),
          onCampaignFinished: vi.fn(),
        })
        flow.board = {
          ...mockBoard(),
          showLegalFrom: (_c: unknown, from: string, to: string | null) => {
            marked = [from, to]
          },
        } as unknown as BoardView
        flow.highestUnlockedChapter = ch
        flow.jumpToScene(ch, sc)
        flow.requestHint()
        const tip = onChessUpdate.mock.calls.at(-1)?.[0]?.coachTip ?? ''
        const m = marked as [string, string | null] | null
        if (!m || !m[1]) {
          wrong.push(`${scene.id}: nothing marked`)
          continue
        }
        flow.chess.move({ from: m[0], to: m[1], promotion: 'q' })
        const solved = (flow as unknown as { puzzleSolved(): boolean }).puzzleSolved()
        if (!solved) wrong.push(`${scene.id}: ${m[0]}-${m[1]} does not solve`)
        if (scene.hint && !tip.includes(scene.hint)) wrong.push(`${scene.id}: authored hint not used`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('still files an explicit Hint line on teaching puzzles', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2)
    expect(flow.currentScene().id).toBe('c1-tutorial-hanging')
    onChessUpdate.mockClear()
    const board = flow.board as unknown as ReturnType<typeof mockBoard>
    flow.requestHint()
    const latest = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(latest?.coachTip).toMatch(/^Hint — /)
    expect(board.showLegalFrom).toHaveBeenCalledTimes(1)
    const hinted = board.showLegalFrom.mock.calls[0]
    expect(hinted?.[1]).not.toBe(hinted?.[2])
    const legalTos = flow.chess.moves({ square: hinted![1], verbose: true }).map((m) => m.to)
    expect(legalTos).toContain(hinted?.[2])
  })

  it('undo in puzzle removes both player move and opponent reply', async () => {
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2)
    flow.tryPlayerMove('c3', 'b4')
    await vi.advanceTimersByTimeAsync(500)
    expect(flow.chess.turn()).toBe('w')
    flow.undo()
    expect(flow.chess.fen()).toMatch(/2B5/)
    expect(flow.chess.turn()).toBe('w')
    expect((flow as unknown as { sanLog: string[] }).sanLog.length).toBe(0)
  })

  it('prevents duplicate AI scheduling when already thinking', () => {
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    const started = flow.startDuel('alexion', 'alexion-mentor', 'b')
    expect(started).toBe(true)
    const priv = flow as unknown as {
      scheduleAiMove: () => void
      aiThinking: boolean
      aiTimer: unknown
    }
    const beforeTimer = priv.aiTimer
    priv.aiThinking = true
    priv.scheduleAiMove()
    expect(priv.aiTimer).toBe(beforeTimer)
  })

  it('undo after flank pawn restores scene tendency counters', () => {
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    flow.tryPlayerMove('a2', 'a4')
    const st = flow as unknown as { sceneTendencies: { flankPawnPushes: number } }
    expect(st.sceneTendencies.flankPawnPushes).toBe(1)
    flow.undo()
    expect(st.sceneTendencies.flankPawnPushes).toBe(0)
  })

  it('jumpToScene persists the destination scene state, not stale duel in-progress snapshot', () => {
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    const writeSaveMock = vi.mocked(writeSave)
    writeSaveMock.mockClear()

    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    flow.tryPlayerMove('e2', 'e4')
    writeSaveMock.mockClear()

    flow.jumpToScene(0, 0)
    const latest = writeSaveMock.mock.calls.at(-1)?.[0]
    expect(latest).toBeTruthy()
    expect(latest?.chapterIndex).toBe(0)
    expect(latest?.sceneIndex).toBe(0)
    expect(latest?.inProgress).toBeNull()
  })

  it('emits boardGuide that explains waiting when the player color is not on move', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    onChessUpdate.mockClear()
    expect(flow.startDuel('alexion', 'alexion-mentor', 'b')).toBe(true)
    /* `startDuel` emits once before AI thinking, then again with `aiThinking` — assert the first snapshot. */
    const waitGuide = onChessUpdate.mock.calls.map((c) => c[0]).find((p) => /White to move/.test(p.boardGuide))
    expect(waitGuide).toBeDefined()
    onChessUpdate.mockClear()
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    const payloadW = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(payloadW?.boardGuide).toMatch(/accountable/)
    expect(payloadW?.boardGuide).toMatch(/no loose pieces/)
    expect(payloadW?.boardGuide).not.toMatch(/Targets glow/)
  })

  it('puts rival-specific live aims on the instrument as the command', () => {
    const guideFor = (opponentId: string, variantId: string) => {
      const onChessUpdate = vi.fn()
      const flow = new GameFlow(PLAYABLE_CHAPTERS, {
        onSceneChange: vi.fn(),
        onChessUpdate,
        onChapterComplete: vi.fn(),
        onCampaignFinished: vi.fn(),
      })
      flow.board = mockBoard() as unknown as BoardView
      flow.highestUnlockedChapter = 2
      ;(flow as unknown as { unlockedDuelVariantIds: string[] }).unlockedDuelVariantIds.push(variantId)
      expect(flow.startDuel(opponentId, variantId, 'w')).toBe(true)
      return onChessUpdate.mock.calls.at(-1)?.[0]?.boardGuide ?? ''
    }

    const rowanGuide = guideFor('rowan', 'rowan-gambit')
    expect(rowanGuide).toMatch(/Rowan/)
    expect(rowanGuide).toMatch(/castle/i)
    expect(rowanGuide).not.toMatch(/Targets glow/)

    const vegaGuide = guideFor('vega', 'vega-italian')
    expect(vegaGuide).toMatch(/Vega/)
    expect(vegaGuide).toMatch(/pressure/)
    expect(vegaGuide).toMatch(/development/)
    expect(vegaGuide).not.toMatch(/Targets glow/)

    const alexionGuide = guideFor('alexion', 'alexion-mentor')
    expect(alexionGuide).toMatch(/accountable/)
    expect(alexionGuide).toMatch(/no loose pieces/)
    expect(alexionGuide).not.toMatch(/Targets glow/)
  })

  it('emits freeplay-specific boardGuide on the rehearsal board', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    const ch1 = PLAYABLE_CHAPTERS.findIndex((c) => c.id === 'ch1')
    const freeIdx = PLAYABLE_CHAPTERS[ch1]!.scenes.findIndex((s) => s.id === 'c1-freeplay')
    expect(freeIdx).toBeGreaterThanOrEqual(0)
    flow.jumpToScene(ch1, freeIdx)
    const payload = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(payload?.boardGuide).toMatch(/Select side/)
  })

  it('keeps calibration quiet after the archive replies', async () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    const calibrationIdx = PLAYABLE_CHAPTERS[0]!.scenes.findIndex((s) => s.id === 'pr-calibration')
    expect(calibrationIdx).toBeGreaterThanOrEqual(0)
    flow.jumpToScene(0, calibrationIdx)
    onChessUpdate.mockClear()

    flow.tryPlayerMove('e2', 'e4')

    const playerInsight = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(playerInsight?.coachTip).toBeNull()
    expect(playerInsight?.mentorInsight).toBeNull()
    expect(playerInsight?.tacticalPulse).toBeNull()

    await vi.advanceTimersByTimeAsync(500)

    const afterReply = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(flow.chess.turn()).toBe('w')
    expect(afterReply?.coachTip).toBeNull()
    expect(afterReply?.tacticalPulse).toBeNull()
  })

  it('still files an explicit Hint line on calibration', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    const calibrationIdx = PLAYABLE_CHAPTERS[0]!.scenes.findIndex((s) => s.id === 'pr-calibration')
    flow.jumpToScene(0, calibrationIdx)
    onChessUpdate.mockClear()
    const board = flow.board as unknown as ReturnType<typeof mockBoard>
    flow.requestHint()
    const latest = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(latest?.coachTip).toMatch(/^Hint — /)
    expect(board.showLegalFrom).toHaveBeenCalledTimes(1)
    const hinted = board.showLegalFrom.mock.calls[0]
    const legalTos = flow.chess.moves({ square: hinted![1], verbose: true }).map((m) => m.to)
    expect(legalTos.length).toBeGreaterThan(1)
    expect(legalTos).toContain(hinted?.[2])
  })

  it('seals canHint after four calibration moves', async () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    const calibrationIdx = PLAYABLE_CHAPTERS[0]!.scenes.findIndex((s) => s.id === 'pr-calibration')
    flow.jumpToScene(0, calibrationIdx)
    expect(onChessUpdate.mock.calls.at(-1)?.[0]?.canHint).toBe(true)
    const developing: Array<[string, string]> = [
      ['e2', 'e4'],
      ['g1', 'f3'],
      ['d2', 'd4'],
      ['b1', 'c3'],
    ]
    for (const [from, to] of developing) {
      flow.tryPlayerMove(from, to)
      await vi.advanceTimersByTimeAsync(500)
    }
    const sealed = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(sealed?.calibration?.current).toBeGreaterThanOrEqual(4)
    expect(sealed?.canHint).toBe(false)
    /* Playtest NP5: no "Black to move" next to "Proof sealed" — say the next step. */
    expect(flow.chess.turn()).toBe('b')
    expect(sealed?.boardGuide).toBe('All 4 moves recorded. Advance to continue.')
    /* Device-neutral: keyboard and desktop players do not tap. */
    expect(sealed?.boardGuide).not.toMatch(/\btap\b/i)
    onChessUpdate.mockClear()
    flow.requestHint()
    expect(onChessUpdate).not.toHaveBeenCalled()
  })

  it('threads active rival doctrine into visible move coaching and replies', async () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 2
    ;(flow as unknown as { unlockedDuelVariantIds: string[] }).unlockedDuelVariantIds.push('rowan-gambit')
    expect(flow.startDuel('rowan', 'rowan-gambit', 'w')).toBe(true)
    onChessUpdate.mockClear()

    flow.tryPlayerMove('g1', 'f3')

    const tip = onChessUpdate.mock.calls.at(-1)?.[0]?.coachTip
    expect(tip).toMatch(/Rowan's fire/)
    expect(tip).toMatch(/Developed/)

    await vi.advanceTimersByTimeAsync(500)
    const afterReply = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(flow.chess.turn()).toBe('w')
    expect(afterReply?.tacticalPulse).toMatch(/Rowan Vale reply:/)
    expect(afterReply?.coachTip).toBe(tip)
  })

  it('warns the player when a move leaves a piece to be won (real-world coaching)', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    const ch1 = PLAYABLE_CHAPTERS.findIndex((c) => c.id === 'ch1')
    const freeIdx = PLAYABLE_CHAPTERS[ch1]!.scenes.findIndex((s) => s.id === 'c1-freeplay')
    flow.jumpToScene(ch1, freeIdx)

    /* Freeplay = human controls both sides, so the line is deterministic. */
    flow.tryPlayerMove('e2', 'e4') // White
    flow.tryPlayerMove('b7', 'b5') // Black pushes a pawn that will guard c4
    onChessUpdate.mockClear()
    flow.tryPlayerMove('f1', 'c4') // White bishop walks onto c4, attacked by the b5 pawn, undefended

    const tip = onChessUpdate.mock.calls.at(-1)?.[0]?.coachTip
    expect(tip).toMatch(/can be won/)
    expect(tip).toMatch(/bishop on c4/)
  })

  it('clears a "piece can be won" warning once the rival replies (no stale advice)', async () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 2
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    /* White on move with a bishop able to walk onto a square a black pawn
       attacks; reset the session log so tryPlayerMove is consistent. */
    flow.chess.load('rnbqkbnr/p1pppppp/8/1p6/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')
    const f = flow as unknown as { sanLog: string[]; history: string[]; evalTrace: number[] }
    f.sanLog = []
    f.history = [flow.chess.fen()]
    f.evalTrace = []
    onChessUpdate.mockClear()

    flow.tryPlayerMove('f1', 'c4') // hangs the bishop to the b5 pawn
    const warned = onChessUpdate.mock.calls.at(-1)?.[0]?.coachTip
    expect(warned).toMatch(/can be won/)

    await vi.advanceTimersByTimeAsync(2000) // rival replies
    const afterReply = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(flow.chess.turn()).toBe('w')
    expect(afterReply?.tacticalPulse).toMatch(/reply:/)
    /* The warning must not linger — the rival may have just taken the piece. */
    expect(afterReply?.coachTip ?? '').not.toMatch(/can be won/)
  })

  it('stays quiet when the developing move is safe', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    const ch1 = PLAYABLE_CHAPTERS.findIndex((c) => c.id === 'ch1')
    const freeIdx = PLAYABLE_CHAPTERS[ch1]!.scenes.findIndex((s) => s.id === 'c1-freeplay')
    flow.jumpToScene(ch1, freeIdx)

    flow.tryPlayerMove('e2', 'e4')
    flow.tryPlayerMove('e7', 'e5')
    onChessUpdate.mockClear()
    flow.tryPlayerMove('g1', 'f3') // sound development, nothing hangs

    const tip = onChessUpdate.mock.calls.at(-1)?.[0]?.coachTip ?? ''
    expect(tip).not.toMatch(/can be won/)
  })

  it('duel aiFlavor prefixes with curated talk when the rival has a profile', () => {
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    ;(flow as unknown as { unlockedDuelVariantIds: string[] }).unlockedDuelVariantIds.push('amara-initiate')
    expect(flow.startDuel('amara', 'amara-initiate', 'w')).toBe(true)
    const flavor = (flow as unknown as { currentAiFlavor(): string | null }).currentAiFlavor()
    expect(flavor).toMatch(/Amara treats symmetry as jurisprudence/)
    expect(flavor).toMatch(/\(Measured Foe, 1500\)/)
    expect(flavor).toMatch(/ — /)
    expect(
      flavor?.includes('I have studied the board') ||
        flavor?.includes('Symmetry is the patient') ||
        flavor?.includes('Mirror me only'),
    ).toBe(true)
  })

  it('duel aiFlavor makes Rowan, Vega, and Alexion doctrines distinct in live play', () => {
    const flavorFor = (opponentId: string, variantId: string) => {
      const flow = new GameFlow(PLAYABLE_CHAPTERS, {
        onSceneChange: vi.fn(),
        onChessUpdate: vi.fn(),
        onChapterComplete: vi.fn(),
        onCampaignFinished: vi.fn(),
      })
      flow.board = mockBoard() as unknown as BoardView
      flow.highestUnlockedChapter = 2
      ;(flow as unknown as { unlockedDuelVariantIds: string[] }).unlockedDuelVariantIds.push(variantId)
      expect(flow.startDuel(opponentId, variantId, 'w')).toBe(true)
      return (flow as unknown as { currentAiFlavor(): string | null }).currentAiFlavor() ?? ''
    }

    expect(flavorFor('alexion', 'alexion-mentor')).toMatch(/Alexion audits plans like civic law/)
    expect(flavorFor('rowan', 'rowan-gambit')).toMatch(/Rowan turns imbalance into fire/)
    expect(flavorFor('vega', 'vega-italian')).toMatch(/Vega audits romance with law/)
  })

  it('does not leak a campaign puzzle goal onto a Duel started while parked on that puzzle', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 2) // c1-tutorial-hanging ("Take the loose knight on d4...")
    expect(onChessUpdate.mock.calls.at(-1)?.[0]?.boardGuide).toMatch(/loose knight/)

    onChessUpdate.mockClear()
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)
    const duelGuide = onChessUpdate.mock.calls.at(-1)?.[0]?.boardGuide ?? ''
    expect(duelGuide).not.toMatch(/loose knight/)
    expect(duelGuide).toMatch(/accountable|no loose pieces/)
  })

  it('Black-side undo never freezes on White turn and only enables after a Black move', async () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    expect(flow.startDuel('alexion', 'alexion-mentor', 'b')).toBe(true)
    await vi.advanceTimersByTimeAsync(1200)
    expect(flow.chess.turn()).toBe('b')
    /* Only White's opening ply exists — player (Black) has not moved yet. */
    expect(onChessUpdate.mock.calls.at(-1)?.[0]?.canUndo).toBe(false)
    const fenAfterWhite1 = flow.chess.fen()
    flow.undo()
    expect(flow.chess.fen()).toBe(fenAfterWhite1)
    expect(flow.chess.turn()).toBe('b')

    /* Black plays, White replies — now undo pops both back to Black's turn. */
    const blackMove = flow.chess.moves({ verbose: true })[0]!
    flow.tryPlayerMove(blackMove.from, blackMove.to, blackMove.promotion)
    await vi.advanceTimersByTimeAsync(1200)
    expect(flow.chess.turn()).toBe('b')
    expect(onChessUpdate.mock.calls.at(-1)?.[0]?.canUndo).toBe(true)

    flow.undo()
    expect(flow.chess.fen()).toBe(fenAfterWhite1)
    expect(flow.chess.turn()).toBe('b')
    expect(onChessUpdate.mock.calls.at(-1)?.[0]?.canUndo).toBe(false)
  })

  it('undo after a player move that ended the board pops 1 ply back to the player turn', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 4) // c1-tutorial-castle (White solves on O-O)
    flow.tryPlayerMove('e1', 'g1')
    const solvedPayload = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(solvedPayload?.puzzleSolved).toBe(true)
    expect(solvedPayload?.status).toBe('')
    expect(flow.chess.turn()).toBe('b')

    /* Simulate a 3-ply history ending on White's sealing move (len 4, Black to move). */
    const beforeSolve = (flow as unknown as { history: string[] }).history[0]!
    ;(flow as unknown as { history: string[] }).history = [beforeSolve, beforeSolve.replace(' w ', ' b '), beforeSolve, flow.chess.fen()]
    flow.undo()
    /* Must step back 1 ply to White's turn, never 2 plies onto Black's turn. */
    expect(flow.chess.turn()).toBe('w')
    expect(flow.chess.fen()).toBe(beforeSolve)
  })

  it('suppresses inCheck and canHint when a non-mate puzzle is solved with a checking move', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    const ch8 = PLAYABLE_CHAPTERS.findIndex((c) => c.id === 'ch8')
    const forkIdx = PLAYABLE_CHAPTERS[ch8]!.scenes.findIndex((s) => s.id === 'c8-puzzle-fork')
    expect(forkIdx).toBeGreaterThanOrEqual(0)
    flow.highestUnlockedChapter = ch8
    flow.jumpToScene(ch8, forkIdx)

    /* Find the legal checking move that solves c8-puzzle-fork (Nc7+). */
    const checkMove = flow.chess.moves({ verbose: true }).find((m) => m.san === 'Nc7+')!
    expect(checkMove).toBeDefined()
    flow.tryPlayerMove(checkMove.from, checkMove.to, checkMove.promotion)
    const solved = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(flow.chess.inCheck()).toBe(true)
    expect(solved?.puzzleSolved).toBe(true)
    expect(solved?.status).toBe('')
    expect(solved?.inCheck).toBe(false)
    expect(solved?.canHint).toBe(false)
  })

  it('reloading a solved non-mate puzzle or completed calibration keeps board locked and never schedules an AI reply', async () => {
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    flow.highestUnlockedChapter = 1
    flow.jumpToScene(1, 4) // c1-tutorial-castle (White solves via O-O, Black to move)
    flow.tryPlayerMove('e1', 'g1')
    expect(flow.chess.turn()).toBe('b')
    const solvedFen = flow.chess.fen()
    flow.flushDeferredIO()
    const savedPuzzle = vi.mocked(writeSave).mock.calls.at(-1)?.[0]
    expect(savedPuzzle?.inProgress?.fen).toBe(solvedFen)

    const reloadedBoard = mockBoard()
    const reloaded = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    reloaded.board = reloadedBoard as unknown as BoardView
    reloaded.highestUnlockedChapter = 1
    reloaded.chapterIndex = savedPuzzle!.chapterIndex
    reloaded.sceneIndex = savedPuzzle!.sceneIndex
    ;(reloaded as unknown as { snapshots: { setPendingSnapshot: (s: unknown) => void } }).snapshots.setPendingSnapshot(
      savedPuzzle!.inProgress,
    )
    reloaded.refreshScene()
    await vi.advanceTimersByTimeAsync(1500)
    expect(reloaded.chess.fen()).toBe(solvedFen)
    expect(reloadedBoard.setInteraction).toHaveBeenLastCalledWith(false)

    /* Sibling path: mountBoard() with pre-existing solved puzzle history must stay locked and quiet. */
    const container = document.createElement('div')
    document.body.appendChild(container)
    reloaded.mountBoard(container)
    await vi.advanceTimersByTimeAsync(1500)
    expect(reloaded.chess.fen()).toBe(solvedFen)
    expect(container.querySelector('.chess-grid--locked') ?? container.classList.contains('chess-grid--locked')).toBeTruthy()
    container.remove()

    const calFlow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    calFlow.board = mockBoard() as unknown as BoardView
    const calIdx = PLAYABLE_CHAPTERS[0]!.scenes.findIndex((s) => s.type === 'calibration')
    expect(calIdx).toBeGreaterThanOrEqual(0)
    calFlow.jumpToScene(0, calIdx)
    const calTarget = (PLAYABLE_CHAPTERS[0]!.scenes[calIdx] as { minMovesByPlayer: number }).minMovesByPlayer
    ;(calFlow as unknown as { calibrationMoves: number }).calibrationMoves = calTarget - 1
    calFlow.tryPlayerMove('e2', 'e4')
    expect(calFlow.chess.turn()).toBe('b')
    const calFen = calFlow.chess.fen()
    calFlow.flushDeferredIO()
    const savedCal = vi.mocked(writeSave).mock.calls.at(-1)?.[0]
    expect(savedCal?.inProgress?.fen).toBe(calFen)

    const reloadedCalBoard = mockBoard()
    const reloadedCal = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    reloadedCal.board = reloadedCalBoard as unknown as BoardView
    reloadedCal.chapterIndex = savedCal!.chapterIndex
    reloadedCal.sceneIndex = savedCal!.sceneIndex
    ;(reloadedCal as unknown as { snapshots: { setPendingSnapshot: (s: unknown) => void } }).snapshots.setPendingSnapshot(
      savedCal!.inProgress,
    )
    reloadedCal.refreshScene()
    await vi.advanceTimersByTimeAsync(1500)
    expect(reloadedCal.chess.fen()).toBe(calFen)
    expect(reloadedCalBoard.setInteraction).toHaveBeenLastCalledWith(false)
  })

  it('blocks undo after winning a duel by checkmate so rating and rank points cannot be farmed', () => {
    const onChessUpdate = vi.fn()
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate,
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.board = mockBoard() as unknown as BoardView
    expect(flow.startDuel('alexion', 'alexion-mentor', 'w')).toBe(true)

    const beforeMateFen = '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1'
    flow.chess.load(beforeMateFen)
    ;(flow as unknown as { history: string[] }).history = [beforeMateFen]
    flow.tryPlayerMove('f7', 'g7') // Qg7#
    expect(flow.chess.isCheckmate()).toBe(true)
    const afterWinPayload = onChessUpdate.mock.calls.at(-1)?.[0]
    expect(afterWinPayload?.matchOutcome).toBe('win')
    expect(afterWinPayload?.canUndo).toBe(false)

    const rpAfterWin = flow.getRankPoints()
    const ratedAfterWin = flow.getLadderRating().rated
    const mateFen = flow.chess.fen()
    flow.undo()
    expect(flow.chess.fen()).toBe(mateFen)
    expect(flow.getRankPoints()).toBe(rpAfterWin)
    expect(flow.getLadderRating().rated).toBe(ratedAfterWin)
  })
})
