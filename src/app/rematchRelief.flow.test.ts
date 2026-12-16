import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Chess, Move } from 'chess.js'
import type { BoardView } from '../chess/boardView'
import { PLAYABLE_CHAPTERS } from '../data/chapters'
import type { AiProfile, MatchHistoryEntry, MatchScene } from '../types'
import { AI_PROFILES } from '../chess/aiProfiles'

vi.mock('./storage', () => ({
  loadSave: () => null,
  writeSave: vi.fn(),
  clearSave: vi.fn(),
  hasSave: () => false,
}))

/* Capture the profile the rival actually searches with (runAiTurn path). */
const searched: AiProfile[] = []
vi.mock('../chess/aiAsync', async (importOriginal) => {
  const real = await importOriginal<typeof import('../chess/aiAsync')>()
  return {
    ...real,
    findBestMoveWithProfileAsync: async (chess: Chess, profile: AiProfile): Promise<Move | null> => {
      searched.push(profile)
      return chess.moves({ verbose: true })[0] ?? null
    },
  }
})
vi.mock('../chess/openings', async (importOriginal) => {
  const real = await importOriginal<typeof import('../chess/openings')>()
  return { ...real, chooseOpeningBookMove: () => null }
})

import { GameFlow } from './gameFlow'
import type { ChessUiPayload } from './gameFlow'
import { buildInProgressSnapshot } from './persistence/SnapshotManager'
import type { SnapshotBuildContext } from './persistence/SnapshotManager'
import type { TrialId } from './trials'
import { buildRewardOverlayHtml } from './ui/showRewardBundles'

type Outcome = 'win' | 'loss' | 'draw'

function entry(sceneId: string, outcome: Outcome, i: number): MatchHistoryEntry {
  return {
    id: `h${i}`,
    timestamp: i,
    mode: 'match',
    sourceId: sceneId,
    opponentId: sceneId,
    opponentLabel: 'Rival',
    outcome,
    moves: 30,
    styleGrade: 'C',
    turningPointSan: 'e4',
  }
}

function flowAt(sceneId: string, outcomes: Outcome[], trials: TrialId[] = []) {
  const updates: ChessUiPayload[] = []
  const flow = new GameFlow(PLAYABLE_CHAPTERS, {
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
  const history = outcomes.map((o, i) => entry(sceneId, o, i))
  ;(flow as unknown as { matchHistory: MatchHistoryEntry[] }).matchHistory = history
  flow.trials = new Set(trials)
  const ch = PLAYABLE_CHAPTERS.findIndex((c) => c.scenes.some((s) => s.id === sceneId))
  const sc = PLAYABLE_CHAPTERS[ch]!.scenes.findIndex((s) => s.id === sceneId)
  flow.highestUnlockedChapter = ch
  flow.jumpToScene(ch, sc)
  const persona = () => {
    expect(updates.length).toBeGreaterThan(0)
    return updates.at(-1)!.aiPersona ?? ''
  }
  return { flow, history, persona, last: () => updates.at(-1)! }
}

type Tune = (base: AiProfile, match: MatchScene) => AiProfile

describe('rematch relief in the campaign', () => {
  beforeEach(() => {
    searched.length = 0
  })

  it('first meeting shows no relief', () => {
    const { persona } = flowAt('c1-match-edred', [])
    expect(persona()).toMatch(/Scholar Guard/)
    expect(persona()).not.toMatch(/rematch relief/)
  })

  it('two straight losses: the third try plays at relief III, said in the court dossier', () => {
    const { persona } = flowAt('c1-match-edred', ['loss', 'loss'])
    expect(persona()).toMatch(/^\w+ \(rematch relief III: calculates shallower\) · /)
  })

  it('a rival already on the depth floor is labelled honestly', () => {
    const { persona } = flowAt('c1-match-amara', ['loss'])
    expect(persona()).toMatch(/^\w+ \(rematch relief I: plays looser\) · /)
  })

  it('trial early-relief: the first meeting is already at step I, labelled as the trial', () => {
    const before = searched.length
    expect(flowAt('c1-match-edred', [], ['early-relief']).persona()).toMatch(
      /^\w+ \(early relief \(trial\) I: calculates shallower\) · /,
    )
    expect(flowAt('c1-match-edred', ['loss', 'loss'], ['early-relief']).persona()).toMatch(/early relief \(trial\) III:/)
    expect(flowAt('c1-match-edred', ['loss', 'win'], ['early-relief']).persona()).toMatch(/early relief \(trial\) I:/)
    expect(searched.length).toBe(before)
  })

  it('third-try relief: tries one and two are unchanged, the third and later play at step III', () => {
    expect(flowAt('c1-match-edred', []).persona()).not.toMatch(/relief/)
    expect(flowAt('c1-match-edred', ['loss']).persona()).toMatch(/^\w+ \(rematch relief I: calculates shallower\) · /)
    expect(flowAt('c1-match-edred', ['loss', 'loss']).persona()).toMatch(/^\w+ \(rematch relief III: calculates shallower\) · /)
    expect(flowAt('c1-match-edred', ['loss', 'loss', 'loss']).persona()).toMatch(
      /^\w+ \(rematch relief III: calculates shallower\) · /,
    )
    expect(flowAt('c1-match-edred', ['loss', 'loss', 'win']).persona()).not.toMatch(/relief/)
  })

  it('trial full-strength: a relief win offers a full-strength rematch that never blocks Advance', () => {
    const { flow, history, persona } = flowAt('c1-match-edred', ['loss', 'loss'], ['full-strength'])
    expect(persona()).toMatch(/rematch relief III/) /* the third try */
    flow.chess.load('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1') /* the rival is mated: a win at relief III */
    expect(flow.fullStrengthOffer()).toEqual({ rival: 'Edred', step: 3, early: false })
    expect(flow.fullStrengthSeal()).toBeNull()
    history.push(entry('c1-match-edred', 'win', 9)) /* recorded as the game does */

    expect(flow.rematchAtFullStrength()).toBe(true)
    expect(persona()).not.toMatch(/relief/) /* as authored */
    expect(flow.chess.history().length).toBe(0)
    expect(flow.canAdvance()).toBe(true) /* the earlier win still stands */

    /* Winning the rematch earns the seal. */
    flow.chess.load('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')
    expect(flow.fullStrengthSeal()).toBe('Edred')
    expect(flow.fullStrengthOffer()).toBeNull()

    /* Run it back after a finished, lost rematch goes back to the normal relief rule. */
    history.push(entry('c1-match-edred', 'loss', 10))
    flow.chess.load('7K/6q1/6k1/8/8/8/8/8 w - - 0 1') /* the player is mated */
    expect(flow.retryCurrentBattle()).toBe(true)
    expect(persona()).toMatch(/rematch relief I:/)
  })

  it('trial full-strength: the Advance rule never applies in a duel', () => {
    const { flow } = flowAt('c1-match-edred', ['win'], ['full-strength'])
    expect(flow.canAdvance()).toBe(true)
    const f = flow as unknown as { mode: string }
    f.mode = 'duel' /* a duel started from the archive while this scene is current */
    expect(flow.canAdvance()).toBe(false)
  })

  it('with early-relief on too, the full-strength rematch still plays as authored', () => {
    const { flow, history, persona } = flowAt('c1-match-edred', [], ['full-strength', 'early-relief'])
    expect(persona()).toMatch(/early relief \(trial\) I/)
    flow.chess.load('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')
    expect(flow.fullStrengthOffer()?.step).toBe(1)
    history.push(entry('c1-match-edred', 'win', 9))
    expect(flow.rematchAtFullStrength()).toBe(true)
    expect(persona()).not.toMatch(/relief/)
    /* Reset mid-rematch keeps the rival as authored. */
    flow.resetChessScene()
    expect(persona()).not.toMatch(/relief/)
  })

  it('trial full-strength off: no offer, no seal, and Advance still needs a win on the board', () => {
    const { flow } = flowAt('c1-match-edred', ['loss', 'win'])
    flow.chess.load('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')
    expect(flow.fullStrengthOffer()).toBeNull()
    expect(flow.fullStrengthSeal()).toBeNull()
    expect(flow.rematchAtFullStrength()).toBe(false)
    flow.resetChessScene()
    expect(flow.canAdvance()).toBe(false)
  })

  it('a win ends the streak; a draw does not', () => {
    expect(flowAt('c1-match-edred', ['loss', 'loss', 'win']).persona()).not.toMatch(/rematch relief/)
    expect(flowAt('c1-match-edred', ['loss', 'loss', 'draw']).persona()).toMatch(/rematch relief II/)
  })

  it('a loss recorded mid-game (undo after mate) does not ease the current game', async () => {
    vi.useFakeTimers()
    try {
      const { flow, history, persona } = flowAt('c1-match-edred', ['loss'])
      const mv = flow.chess.moves({ verbose: true })[0]!
      flow.tryPlayerMove(mv.from, mv.to, mv.promotion)
      await vi.advanceTimersByTimeAsync(1000)
      const plies = flow.chess.history().length
      expect(plies).toBeGreaterThan(0)
      history.push(entry('c1-match-edred', 'loss', 9))
      flow.undo()
      expect(flow.chess.history().length).toBeLessThan(plies)
      expect(persona()).toMatch(/rematch relief I:/)
      flow.resetChessScene()
      expect(persona()).toMatch(/rematch relief III:/)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a reload keeps the attempt\'s relief step even if a loss was recorded and undone', async () => {
    vi.useFakeTimers()
    try {
      const { flow, history, persona } = flowAt('c1-match-edred', ['loss'])
      const mv = flow.chess.moves({ verbose: true })[0]!
      flow.tryPlayerMove(mv.from, mv.to, mv.promotion)
      await vi.advanceTimersByTimeAsync(1000)
      expect(persona()).toMatch(/rematch relief I:/)
      /* Loss recorded mid-attempt (mate, then undo), then the app reloads. */
      history.push(entry('c1-match-edred', 'loss', 9))
      const snap = buildInProgressSnapshot(
        (flow as unknown as { snapshotBuildContext(): SnapshotBuildContext }).snapshotBuildContext(),
      )
      expect(snap?.reliefStreak).toBe(1)
      const again = flowAt('c1-match-edred', ['loss', 'loss'])
      const internals = again.flow as unknown as {
        snapshots: { setPendingSnapshot(s: unknown): void }
        refreshScene(): void
      }
      internals.snapshots.setPendingSnapshot(JSON.parse(JSON.stringify(snap)))
      internals.refreshScene()
      expect(again.flow.chess.fen()).toBe(snap!.fen)
      expect(again.persona()).toMatch(/rematch relief I:/)
      again.flow.resetChessScene()
      expect(again.persona()).toMatch(/rematch relief III:/)
    } finally {
      vi.useRealTimers()
    }
  })

  it('trial early-relief never reaches the save: a reload with the trial off plays as authored', async () => {
    vi.useFakeTimers()
    try {
      const { flow, persona } = flowAt('c1-match-edred', [], ['early-relief'])
      const mv = flow.chess.moves({ verbose: true })[0]!
      flow.tryPlayerMove(mv.from, mv.to, mv.promotion)
      await vi.advanceTimersByTimeAsync(1000)
      expect(persona()).toMatch(/early relief \(trial\) I:/)
      const snap = buildInProgressSnapshot(
        (flow as unknown as { snapshotBuildContext(): SnapshotBuildContext }).snapshotBuildContext(),
      )
      expect(snap?.reliefStreak).toBe(0)
      const again = flowAt('c1-match-edred', [])
      const internals = again.flow as unknown as {
        snapshots: { setPendingSnapshot(s: unknown): void }
        refreshScene(): void
      }
      internals.snapshots.setPendingSnapshot(JSON.parse(JSON.stringify(snap)))
      internals.refreshScene()
      expect(again.flow.chess.fen()).toBe(snap!.fen)
      expect(again.persona()).not.toMatch(/relief/)
    } finally {
      vi.useRealTimers()
    }
  })

  it('the rival searches with the eased depth, below the scene floor', async () => {
    vi.useFakeTimers()
    try {
      /* Vega: authored aiDepth 4; relief III cuts three depth units (floored at 2). */
      const { flow } = flowAt('c2-match-vega', ['loss', 'loss', 'loss'])
      const scene = flow.currentScene() as MatchScene
      for (let i = 0; i < 12 && searched.length === 0; i++) {
        const mv = flow.chess.moves({ verbose: true })[0]!
        flow.tryPlayerMove(mv.from, mv.to, mv.promotion)
        await vi.advanceTimersByTimeAsync(1000)
      }
      expect(searched.length).toBeGreaterThan(0)
      expect(searched[0]!.searchDepth).toBeLessThan(scene.aiDepth)
    } finally {
      vi.useRealTimers()
    }
  })

  it('eases the profile and leaves apex mode, but only after losses', () => {
    const tuned = (outcomes: Outcome[]) => {
      const { flow } = flowAt('c1-boss', outcomes)
      /* Uncapped copy: this checks relief on an apex rival, not the Chapter I cap. */
      const scene = { ...(flow.currentScene() as MatchScene), strengthCapSceneId: undefined }
      const tune = (flow as unknown as { tuneProfileForMatch: Tune }).tuneProfileForMatch.bind(flow)
      return { profile: tune(AI_PROFILES.counterpart_apex!, scene), scene }
    }
    const fresh = tuned([])
    const eased = tuned(['loss', 'loss', 'loss'])
    expect(fresh.profile.searchDepth).toBeGreaterThanOrEqual(fresh.scene.aiDepth)
    expect(fresh.profile.conversionStrictness).toBeGreaterThanOrEqual(0.95)
    expect(eased.profile.searchDepth).toBeLessThan(fresh.profile.searchDepth)
    expect(eased.profile.conversionStrictness).toBeLessThan(0.95)
  })

  it('prior losses in rivalMemory never harden a rival while rematch relief is active', () => {
    const clean = flowAt('c6-match-prax', ['loss'])
    const punished = flowAt('c6-match-prax', ['loss'])
    ;(punished.flow as unknown as { rivalMemory: Record<string, unknown> }).rivalMemory['c6-match-prax'] = {
      games: 1,
      wins: 0,
      losses: 1,
      draws: 0,
      avgMoves: 60,
      punishedFlankPushes: 20,
      punishedEarlyQueen: 20,
      punishedCheckSpam: 20,
      calibrationRating: 1100,
    }
    const scene = clean.flow.currentScene() as MatchScene
    const base = AI_PROFILES.prax_precision!
    const cleanTune = (clean.flow as unknown as { tuneProfileForMatch: Tune }).tuneProfileForMatch(base, scene)
    const punishedTune = (punished.flow as unknown as { tuneProfileForMatch: Tune }).tuneProfileForMatch(base, scene)
    expect(punishedTune.thinkTimeMs).toBeLessThanOrEqual(cleanTune.thinkTimeMs)
    expect(punishedTune.blunderRate).toBeGreaterThanOrEqual(cleanTune.blunderRate)
    expect(punishedTune.tacticalAlertness).toBeLessThanOrEqual(cleanTune.tacticalAlertness)
    expect(punishedTune.conversionStrictness).toBeLessThanOrEqual(cleanTune.conversionStrictness)
  })

  it('keeps antiTiltRelief frozen across draws and mid-game losses until a new attempt starts', () => {
    const withDraw = flowAt('c6-match-prax', ['loss', 'draw', 'loss'])
    const pureTwo = flowAt('c6-match-prax', ['loss', 'loss'])
    const scene = pureTwo.flow.currentScene() as MatchScene
    const base = AI_PROFILES.prax_precision!
    const tuneDraw = (withDraw.flow as unknown as { tuneProfileForMatch: Tune }).tuneProfileForMatch(base, scene)
    const tuneTwo = (pureTwo.flow as unknown as { tuneProfileForMatch: Tune }).tuneProfileForMatch(base, scene)
    expect(tuneDraw.thinkTimeMs).toBe(tuneTwo.thinkTimeMs)
    expect(tuneDraw.blunderRate).toBe(tuneTwo.blunderRate)

    /* Mid-game loss pushed onto matchHistory does not change tuning until reset. */
    const before = tuneTwo.thinkTimeMs
    pureTwo.history.push(entry('c6-match-prax', 'loss', 99))
    const midGame = (pureTwo.flow as unknown as { tuneProfileForMatch: Tune }).tuneProfileForMatch(base, scene)
    expect(midGame.thinkTimeMs).toBe(before)
  })
})

describe('the verdict sheet names rematch relief (playtest RP1)', () => {
  const MATED_PLAYER = '7K/6q1/6k1/8/8/8/8/8 w - - 0 1'
  const MATED_RIVAL = '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'
  const finish = (flow: GameFlow, fen: string) => {
    flow.chess.load(fen)
    ;(flow as unknown as { recordResolvedOutcomeIfNeeded(): void }).recordResolvedOutcomeIfNeeded()
  }

  it('a first loss says the next try is eased to relief I', () => {
    const { flow, history, persona } = flowAt('c1-match-amara', [])
    finish(flow, MATED_PLAYER)
    expect(history.at(-1)?.outcome).toBe('loss')
    expect(flow.reliefVerdictLine()).toBe('Next try: Amara plays at rematch relief I.')
    expect(buildRewardOverlayHtml(flow, [], null)).toContain(
      '<p class="reward-hero__copy">Next try: Amara plays at rematch relief I.</p>',
    )
    /* And Run it back really plays there. */
    expect(flow.retryCurrentBattle()).toBe(true)
    expect(persona()).toMatch(/^Amara \(rematch relief I: /)
    expect(flow.reliefVerdictLine()).toBeNull()
  })

  it('a second straight loss says the third try plays at relief III', () => {
    const { flow, persona } = flowAt('c1-match-amara', ['loss'])
    finish(flow, MATED_PLAYER)
    expect(flow.reliefVerdictLine()).toBe('Next try: Amara plays at rematch relief III.')
    flow.retryCurrentBattle()
    expect(persona()).toMatch(/rematch relief III/)
  })

  it('a win at relief says so; a win as authored adds nothing', () => {
    const eased = flowAt('c1-match-edred', ['loss', 'loss'])
    finish(eased.flow, MATED_RIVAL)
    expect(eased.flow.reliefVerdictLine()).toBe('This game: Edred played at rematch relief III.')
    expect(buildRewardOverlayHtml(eased.flow, [], null)).toContain('This game: Edred played at rematch relief III.')
    const fresh = flowAt('c1-match-edred', [])
    finish(fresh.flow, MATED_RIVAL)
    expect(fresh.flow.reliefVerdictLine()).toBeNull()
    expect(buildRewardOverlayHtml(fresh.flow, [], null)).not.toMatch(/relief/)
  })

  it('trial full-strength: the seal card names the relief win, so the line stays out', () => {
    const { flow } = flowAt('c1-match-edred', ['loss', 'loss'], ['full-strength'])
    finish(flow, MATED_RIVAL)
    expect(flow.fullStrengthOffer()?.step).toBe(3)
    expect(flow.reliefVerdictLine()).toBeNull()
  })
})

describe('coach slot after a losing run (playtest NP2)', () => {
  it('the steady-start mentor line shows only before the first move; a Hint explanation then wins', () => {
    const { flow, last } = flowAt('c1-match-amara', ['loss', 'loss', 'loss'])
    expect(last().mentorInsight).toMatch(/^Mentor Insight: /)
    expect(last().mentorInsight).not.toMatch(/five moves/)
    flow.requestHint()
    expect(last().coachTip).toMatch(/^Hint — /)
    expect(last().mentorInsight).toBeNull()
  })

  it('per-move coach tips win after the first move', () => {
    const { flow, last } = flowAt('c1-match-amara', ['loss', 'loss', 'loss'])
    flow.tryPlayerMove('e2', 'e4')
    expect(last().coachTip).toBeTruthy()
    expect(last().mentorInsight).toBeNull()
  })

  it('playing Black, the rival\'s opening move does not count as the player\'s first move', async () => {
    vi.useFakeTimers()
    try {
      const { flow, last } = flowAt('c1-match-amara', ['loss', 'loss', 'loss'])
      flow.highestUnlockedChapter = 2
      ;(flow as unknown as { unlockedDuelVariantIds: string[] }).unlockedDuelVariantIds.push('rowan-gambit')
      expect(flow.startDuel('rowan', 'rowan-gambit', 'b')).toBe(true)
      await vi.advanceTimersByTimeAsync(3000)
      expect(last().sanLog.length).toBe(1)
      expect(last().mentorInsight).toMatch(/^Mentor Insight: /)
      const mv = flow.chess.moves({ verbose: true })[0]!
      flow.tryPlayerMove(mv.from, mv.to, mv.promotion)
      expect(last().mentorInsight).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a lifetime tendency is named before the first move, then gives way to coach tips', () => {
    const { flow, last } = flowAt('c1-match-amara', [])
    ;(flow as unknown as { tendencies: { flankPawnPushes: number } }).tendencies.flankPawnPushes = 12
    flow.resetChessScene()
    expect(last().mentorInsight).toMatch(/wing pawns/)
    flow.tryPlayerMove('d2', 'd4')
    expect(last().mentorInsight).toBeNull()
    expect(last().coachTip).toBeTruthy()
  })
})
