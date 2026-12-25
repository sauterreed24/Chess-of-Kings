import { describe, expect, it, vi } from 'vitest'
import { PLAYABLE_CHAPTERS } from '../../data/chapters'
import { GameFlow } from '../gameFlow'
import type { ChessUiPayload } from '../gameFlow'
import type { Announcer } from '../a11y/announcer'
import type { SfxController } from '../audio/sfx'
import { buildRatingSummaryLine, buildRewardOverlayHtml, fillRecapLesson, showRewardBundles } from './showRewardBundles'

function createFlow(): GameFlow {
  return new GameFlow(PLAYABLE_CHAPTERS, {
    onSceneChange: vi.fn(),
    onChessUpdate: vi.fn(),
    onChapterComplete: vi.fn(),
    onCampaignFinished: vi.fn(),
  })
}

function createRewardFlowWithoutHistory(): GameFlow {
  return {
    getRankPoints: () => 0,
    getLadderRating: () => ({ rating: 828, peak: 828, rated: 0 }),
    getLastRatingDelta: () => 0,
    getAdaptiveTrainingPlan: () => ['Drill the next file before the archive raises resistance.'],
    getLatestMatchHistoryEntry: () => null,
    getMatchHistory: () => [],
  } as unknown as GameFlow
}

describe('showRewardBundles html', () => {
  it('includes Stratarch rating line when the ladder is rated', () => {
    const flow = createFlow()
    const f = flow as unknown as {
      mode: 'match'
      matchScene: { id: string; opponentName: string; aiDepth: number } | null
      sanLog: string[]
      sanQuality: Array<'good' | null>
      recordResolvedOutcomeIfNeeded: () => void
    }
    flow.chess.load('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')
    f.mode = 'match'
    f.matchScene = { id: 'c1-match-test', opponentName: 'Test Rival', aiDepth: 3 }
    f.sanLog = ['Qg7#']
    f.sanQuality = ['good']
    f.recordResolvedOutcomeIfNeeded()

    expect(buildRatingSummaryLine(flow)).toContain('Stratarch Rating')
    const html = buildRewardOverlayHtml(flow, [], null)
    expect(html).toContain('Stratarch Rating')
  })

  it('frames the reward overlay as a verdict with clear next practice', () => {
    const flow = createRewardFlowWithoutHistory()
    const html = buildRewardOverlayHtml(flow, [], null)

    expect(html).toContain('the hinge of the match and the next seal')
    expect(html).toContain('Why It Mattered')
    expect(html).toContain('reveal your risk, tempo, and finish pattern')
    expect(html).toContain('>Advance</button>')
  })

  it('frames empty-bundle loss recaps as Result Inscribed with Quick Rematch for duels', () => {
    const flow = {
      getRankPoints: () => 40,
      getLadderRating: () => ({ rating: 820, peak: 840, rated: 2 }),
      getLastRatingDelta: () => -12,
      getAdaptiveTrainingPlan: () => ['Revisit king safety before the next file.'],
      getLatestMatchHistoryEntry: () => ({
        mode: 'duel',
        outcome: 'loss',
        timestamp: Date.now(),
        opponentId: 'amara',
      }),
      getMatchHistory: () => [],
      getLastRivalRemark: () => null,
      getCostliestMomentLine: () => null,
      getCostliestMomentPly: () => null,
    } as unknown as GameFlow
    const html = buildRewardOverlayHtml(flow, [], null)
    expect(html).toContain('Result Inscribed')
    expect(html).toContain('rating movement')
    expect(html).toContain('btn-reward-rematch')
    expect(html).toContain('Quick Rematch')
  })

  it('names the winner in the headline (playtest: win and loss sheets looked alike)', () => {
    const mk = (outcome: 'win' | 'loss' | 'draw') =>
      ({
        ...createRewardFlowWithoutHistory(),
        getLatestMatchHistoryEntry: () => ({ mode: 'match', outcome, timestamp: 1, opponentId: 'c1-match-amara', opponentLabel: 'Amara' }),
        getLastRivalRemark: () => null,
        getCostliestMomentLine: () => null,
        getCostliestMomentPly: () => null,
        isInDuelMode: () => false,
      }) as unknown as GameFlow
    const recap = (o: 'win' | 'loss' | 'draw') =>
      ({ sanLog: [], evalTrace: [], playerColor: 'w', sanQuality: [], status: 'Checkmate.', matchOutcome: o, canRetry: o !== 'win' }) as unknown as ChessUiPayload
    const win = buildRewardOverlayHtml(mk('win'), [], recap('win'))
    expect(win).toContain('Victory over Amara')
    expect(win).toContain('reward-hero--win')
    expect(win).toContain('data-advance="1"')
    const loss = buildRewardOverlayHtml(mk('loss'), [], recap('loss'))
    expect(loss).toContain('Defeat — Amara wins')
    expect(loss).not.toContain('data-advance="1"')
    expect(buildRewardOverlayHtml(mk('draw'), [], recap('draw'))).toContain('Drawn with Amara')
  })

  it("the win sheet's Advance button advances the scene; Inspect board only closes", () => {
    vi.useFakeTimers()
    const flow = {
      ...createRewardFlowWithoutHistory(),
      getLatestMatchHistoryEntry: () => ({ mode: 'match', outcome: 'win', timestamp: 1, opponentId: 'x', opponentLabel: 'Amara' }),
      getLastRivalRemark: () => null,
      getCostliestMomentLine: () => null,
      getCostliestMomentPly: () => null,
      isInDuelMode: () => false,
      consumePendingRewards: () => [],
    } as unknown as GameFlow
    const recap = { sanLog: [], evalTrace: [], playerColor: 'w', sanQuality: [], status: 'Checkmate.', matchOutcome: 'win', canRetry: false } as unknown as ChessUiPayload
    const root = document.createElement('div')
    const advanceScene = vi.fn()
    const cbs = {
      openRewardOverlay: (html: string, setup?: (r: HTMLDivElement) => void) => {
        root.innerHTML = html
        setup?.(root as HTMLDivElement)
      },
      closeRewardOverlay: vi.fn(),
      openLab: vi.fn(),
      updateAdvance: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      clearLatestRecap: vi.fn(),
      advanceScene,
    }
    const sfx = { playEventSfx: vi.fn() } as unknown as SfxController
    const announcer = { say: vi.fn() } as unknown as Announcer
    try {
      showRewardBundles([], flow, recap, sfx, announcer, cbs)
      /* The second half of a double tap (or Enter) lands on the sheet's Advance: ignored (UI-1). */
      vi.advanceTimersByTime(120)
      root.querySelector<HTMLButtonElement>('#btn-reward-close')!.click()
      expect(cbs.closeRewardOverlay).not.toHaveBeenCalled()
      expect(advanceScene).not.toHaveBeenCalled()
      vi.advanceTimersByTime(300)
      root.querySelector<HTMLButtonElement>('#btn-reward-close')!.click()
      expect(cbs.closeRewardOverlay).toHaveBeenCalled()
      expect(advanceScene).toHaveBeenCalledTimes(1)

      const lossRecap = { ...recap, matchOutcome: 'loss', canRetry: true } as unknown as ChessUiPayload
      const lossFlow = { ...flow, getLatestMatchHistoryEntry: () => ({ mode: 'match', outcome: 'loss', timestamp: 1, opponentId: 'x', opponentLabel: 'Amara' }) } as unknown as GameFlow
      advanceScene.mockClear()
      showRewardBundles([], lossFlow, lossRecap, sfx, announcer, cbs)
      const btn = root.querySelector<HTMLButtonElement>('#btn-reward-close')!
      expect(btn.textContent).toBe('Inspect board')
      vi.advanceTimersByTime(400)
      btn.click()
      expect(advanceScene).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the next rank seal as a concrete RP target', () => {
    const flow = createRewardFlowWithoutHistory()
    const html = buildRewardOverlayHtml(flow, [], null)

    expect(html).toContain('Next seal:')
    expect(html).toContain('Apprentice Analyst')
    expect(html).toContain('140 RP to go (140 RP)')
    expect(html).toContain('the next seal')
  })

  it('states the next seal once and exposes the bar as a labelled progressbar', () => {
    const flow = createRewardFlowWithoutHistory()
    const html = buildRewardOverlayHtml(flow, [], null)
    expect(html.match(/Next seal:/g)).toHaveLength(1)
    const root = document.createElement('div')
    root.innerHTML = html
    const bar = root.querySelector('.reward-progress__bar')
    expect(bar?.getAttribute('role')).toBe('progressbar')
    expect(bar?.getAttribute('aria-valuemax')).toBe('140')
    expect(bar?.getAttribute('aria-valuenow')).toBe('0')
    const labelId = bar?.getAttribute('aria-labelledby') ?? ''
    expect(root.querySelector(`#${labelId}`)?.textContent).toMatch(/Apprentice Analyst/)
  })

  it('opens before the lesson is verified, then fills it in and marks the arc', () => {
    let pending = true
    const lessonFlow = {
      ...createRewardFlowWithoutHistory(),
      getLastRivalRemark: () => null,
      costliestLessonPending: () => pending,
      getCostliestMomentLine: () => {
        pending = false
        return '4. Qf3 cost about 3.1 pawns — the archive preferred Nf3.'
      },
      getCostliestMomentPly: () => (pending ? null : 6),
    } as unknown as GameFlow
    const recap = {
      sanLog: ['e4', 'e5', 'Nf3', 'Nc6', 'Qh5', 'Nf6', 'Qf3', 'd6'],
      evalTrace: [25, 20, 30, 25, -300, -290, -280, -285],
      playerColor: 'w',
      sanQuality: [null, null, null, null, null, null, null, null],
      status: 'Checkmate.',
    } as unknown as ChessUiPayload
    const root = document.createElement('div')
    root.innerHTML = buildRewardOverlayHtml(lessonFlow, [], recap)
    expect(pending).toBe(true) /* building the sheet did not run the engine */
    const item = root.querySelector<HTMLElement>('.recap-study')!
    expect(item.hidden).toBe(true)
    expect(root.querySelector('.eval-arc circle')).toBeNull()

    fillRecapLesson(root, lessonFlow, recap)
    expect(item.hidden).toBe(false)
    expect(item.textContent).toContain('4. Qf3 cost about 3.1 pawns')
    expect(root.querySelector('.eval-arc title')?.textContent).toBe('Costliest: 4. Qf3')
  })

  it('trial full-strength: names the seal or offers the rematch that earns it', () => {
    const base = createRewardFlowWithoutHistory()
    const offered = buildRewardOverlayHtml(
      { ...base, fullStrengthOffer: () => ({ rival: 'Edred', step: 2, early: false }), fullStrengthSeal: () => null } as unknown as GameFlow,
      [],
      null,
    )
    expect(offered).toContain('Won against rematch relief II. Beat Edred at full strength')
    expect(offered).toContain('id="btn-reward-full-strength"')
    expect(offered).toContain('id="btn-reward-close" data-autofocus') /* Enter still means Advance */
    const early = buildRewardOverlayHtml(
      { ...base, fullStrengthOffer: () => ({ rival: 'Edred', step: 1, early: true }), fullStrengthSeal: () => null } as unknown as GameFlow,
      [],
      null,
    )
    expect(early).toContain('Won against early relief I.')
    const sealed = buildRewardOverlayHtml(
      { ...base, fullStrengthOffer: () => null, fullStrengthSeal: () => 'Edred' } as unknown as GameFlow,
      [],
      null,
    )
    expect(sealed).toContain('Full-strength seal — Edred beaten as authored.')
    expect(sealed).not.toContain('btn-reward-full-strength')
    /* Trial off (or an older flow): nothing extra. */
    expect(buildRewardOverlayHtml(base, [], null)).not.toContain('Court seal')
  })

  it('offers Run it back and honest Inspect board close on campaign match losses', () => {
    const flow = {
      ...createRewardFlowWithoutHistory(),
      getLatestMatchHistoryEntry: () => ({
        id: 'm1',
        mode: 'match',
        outcome: 'loss',
        timestamp: Date.now(),
        opponentId: 'c1-match-amara',
        moves: 24,
        styleGrade: 'C',
        turningPointSan: 'Qh5',
      }),
      getLastRivalRemark: () => null,
      getCostliestMomentLine: () => null,
      getCostliestMomentPly: () => null,
    } as unknown as GameFlow
    const html = buildRewardOverlayHtml(flow, [], null)
    expect(html).toContain('id="btn-reward-retry"')
    expect(html).toContain('>Run it back</button>')
    expect(html).toContain('>Inspect board</button>')
    expect(html).not.toContain('>Advance</button>')

    /* Chapter/victory reward bundles must NEVER show Run it back or Inspect board,
       even if the player's latest recorded match history entry was a loss. */
    const chapterHtml = buildRewardOverlayHtml(
      flow,
      [{ sourceId: 'ch1', sourceLabel: 'Chapter I', rewards: [{ kind: 'title', id: 't1', label: 'Scholar', description: 'Earned on completion.' }] }],
      null,
    )
    expect(chapterHtml).not.toContain('id="btn-reward-retry"')
    expect(chapterHtml).toContain('>Advance</button>')
    expect(chapterHtml).not.toContain('>Inspect board</button>')
  })

  it('wires #btn-reward-retry to retryCurrentBattle and cancels pending lesson timer on overlay close', () => {
    vi.useFakeTimers()
    try {
      const retryCurrentBattle = vi.fn(() => true)
      const getCostliestMomentLine = vi.fn(() => '3. Qxf7+ cost about 8.0 pawns — the archive preferred Bc4.')
      const flow = {
        ...createRewardFlowWithoutHistory(),
        getLatestMatchHistoryEntry: () => ({
          id: 'm1',
          mode: 'match',
          outcome: 'loss',
          timestamp: Date.now(),
          opponentId: 'c1-match-amara',
          moves: 24,
          styleGrade: 'C',
          turningPointSan: 'Qh5',
        }),
        getLastRivalRemark: () => null,
        getCostliestMomentLine,
        getCostliestMomentPly: () => 4,
        costliestLessonPending: () => true,
        retryCurrentBattle,
      } as unknown as GameFlow
      const root = document.createElement('div')
      let cleanup: (() => void) | undefined
      const closeRewardOverlay = vi.fn(() => {
        cleanup?.()
      })
      showRewardBundles(
        [],
        flow,
        null,
        { playEventSfx: vi.fn() } as unknown as SfxController,
        { say: vi.fn() } as unknown as Announcer,
        {
          openRewardOverlay: (html, setup, onCleanup) => {
            root.innerHTML = html
            cleanup = onCleanup
            setup?.(root)
          },
          closeRewardOverlay,
          openLab: vi.fn(),
          updateAdvance: vi.fn(),
          maybeShowPendingChapterPrompt: vi.fn(),
          clearLatestRecap: vi.fn(),
        },
      )
      /* Closing (Esc) before the 60 ms timer fired must cancel deferred engine work. */
      closeRewardOverlay()
      vi.advanceTimersByTime(100)
      expect(getCostliestMomentLine).not.toHaveBeenCalled()
      /* Reopened: Run it back right after the sheet opens is the double tap (ignored); a deliberate press retries. */
      showRewardBundles(
        [],
        flow,
        null,
        { playEventSfx: vi.fn() } as unknown as SfxController,
        { say: vi.fn() } as unknown as Announcer,
        {
          openRewardOverlay: (html, setup, onCleanup) => {
            root.innerHTML = html
            cleanup = onCleanup
            setup?.(root)
          },
          closeRewardOverlay,
          openLab: vi.fn(),
          updateAdvance: vi.fn(),
          maybeShowPendingChapterPrompt: vi.fn(),
          clearLatestRecap: vi.fn(),
        },
      )
      closeRewardOverlay.mockClear()
      root.querySelector<HTMLButtonElement>('#btn-reward-retry')!.click()
      expect(retryCurrentBattle).not.toHaveBeenCalled()
      vi.advanceTimersByTime(400)
      root.querySelector<HTMLButtonElement>('#btn-reward-retry')!.click()
      expect(retryCurrentBattle).toHaveBeenCalledTimes(1)
      expect(closeRewardOverlay).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not show stale Duel Quick Rematch on a Chapter Complete reward overlay', () => {
    const flow = {
      ...createRewardFlowWithoutHistory(),
      isInDuelMode: () => false,
      getLatestMatchHistoryEntry: () => ({
        mode: 'duel',
        outcome: 'win',
        timestamp: Date.now(),
        opponentId: 'alexion',
      }),
    } as unknown as GameFlow
    const html = buildRewardOverlayHtml(
      flow,
      [
        {
          sourceId: 'ch1',
          sourceLabel: 'Chapter I Complete',
          rewards: [{ id: 't1', kind: 'title', label: 'Initiate', description: 'Ch I title', titleId: 'init' }],
        },
      ],
      null,
    )
    expect(html).toContain('Chapter I Complete')
    expect(html).not.toContain('btn-reward-rematch')
    expect(html).not.toContain('Quick Rematch')
  })
})

describe('try again from the costliest move', () => {
  const lossFlow = (extra: Record<string, unknown>) =>
    ({
      ...createRewardFlowWithoutHistory(),
      getLatestMatchHistoryEntry: () => ({ id: 'm1', mode: 'match', outcome: 'loss', timestamp: 1, moves: 24, styleGrade: 'C', turningPointSan: 'Qh5' }),
      getLastRivalRemark: () => null,
      getCostliestMomentLine: () => '12. Nf6 cost about 3.1 pawns — the archive preferred Bd3.',
      getCostliestMomentPly: () => 22,
      costliestLessonPending: () => true,
      costliestMoveNumber: () => 12,
      ...extra,
    }) as unknown as GameFlow
  const recap = { sanLog: ['e4'], evalTrace: [], sanQuality: [], playerColor: 'w', matchOutcome: 'loss', status: 'Checkmate', canRetry: true } as unknown as ChessUiPayload

  function openSheet(flow: GameFlow) {
    const root = document.createElement('div')
    const callbacks = {
      openRewardOverlay: (html: string, setup?: (r: HTMLDivElement) => void) => {
        root.innerHTML = html
        setup?.(root)
      },
      closeRewardOverlay: vi.fn(),
      openLab: vi.fn(),
      updateAdvance: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      clearLatestRecap: vi.fn(),
    }
    showRewardBundles([], flow, recap, { playEventSfx: vi.fn() } as unknown as SfxController, { say: vi.fn() } as unknown as Announcer, callbacks)
    return { root, callbacks, button: () => root.querySelector<HTMLButtonElement>('#btn-reward-moment')! }
  }

  it('appears with the verified lesson, names the move, and ignores the opening double tap', () => {
    vi.useFakeTimers()
    try {
      const returnToCostliestMoment = vi.fn(() => true)
      const { root, callbacks, button } = openSheet(lossFlow({ returnToCostliestMoment }))
      expect(button().hidden).toBe(true)
      vi.advanceTimersByTime(60)
      expect(root.querySelector<HTMLElement>('.recap-study')!.hidden).toBe(false)
      expect(button().hidden).toBe(false)
      expect(button().textContent).toBe('Try again from move 12')
      button().click()
      expect(returnToCostliestMoment).not.toHaveBeenCalled()
      vi.advanceTimersByTime(400)
      button().click()
      expect(returnToCostliestMoment).toHaveBeenCalledOnce()
      expect(callbacks.closeRewardOverlay).toHaveBeenCalledOnce()
      expect(callbacks.updateAdvance).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })

  it('stays hidden when the board cannot go back (a win, or a dead draw)', () => {
    vi.useFakeTimers()
    try {
      const { root, button } = openSheet(lossFlow({ costliestMoveNumber: () => null }))
      vi.advanceTimersByTime(60)
      expect(root.querySelector<HTMLElement>('.recap-study')!.hidden).toBe(false)
      expect(button().hidden).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the sheet shows the filed verdict', () => {
  const sheet = (over: Record<string, unknown>, delta: number | null, remark: string | null = null) =>
    buildRewardOverlayHtml(
      {
        ...createRewardFlowWithoutHistory(),
        getLadderRating: () => ({ rating: 814, peak: 828, rated: 1 }),
        getLastRatingDelta: () => delta,
        getLatestMatchHistoryEntry: () => ({ id: 'm', mode: 'match', outcome: 'loss', timestamp: 1, moves: 4, styleGrade: 'C', turningPointSan: 'e4', turningPly: 0, ...over }),
        getLastRivalRemark: () => remark,
        getCostliestMomentLine: () => null,
        getCostliestMomentPly: () => null,
      } as unknown as GameFlow,
      [],
      { sanLog: ['e4', 'e5', 'Qh5', 'g6'], evalTrace: [], sanQuality: ['good', null, 'blunder', null], playerColor: 'w', matchOutcome: 'loss', status: 'x', canRetry: true } as unknown as ChessUiPayload,
    )

  it('gives the rival the last word, or explains the sheet when they are silent', () => {
    const spoken = sheet({}, -14, 'Amara: “Order <first>.”')
    expect(spoken).toContain('<blockquote class="reward-hero__words">“Order &lt;first&gt;.”</blockquote>')
    expect(sheet({}, -14)).toContain('<p class="reward-hero__copy">')
    expect(sheet({}, -14)).not.toContain('<blockquote')
  })

  it('uses the recorded turning point for this game only', () => {
    expect(sheet({}, -14)).toContain('Turning point:</strong> 1. e4')
    expect(sheet({ moves: 30 }, -14)).toContain('Turning point:</strong> 2. Qh5')
    expect(sheet({ turningPly: undefined }, -14)).toContain('Turning point:</strong> 2. Qh5')
  })

  it('leaves an unknown rating change out', () => {
    expect(sheet({}, -14)).toContain('>-14</span>')
    expect(sheet({}, null)).not.toContain('reward-rating__delta')
  })
})

describe('review the game', () => {
  const recap = { sanLog: ['e4', 'e5'], evalTrace: [], sanQuality: [], playerColor: 'w', matchOutcome: 'loss', status: 'Checkmate', canRetry: true } as unknown as ChessUiPayload
  const base = {
    getRankPoints: () => 0,
    getLadderRating: () => ({ rating: 828, peak: 828, rated: 0 }),
    getLastRatingDelta: () => 0,
    getAdaptiveTrainingPlan: () => [],
    getLatestMatchHistoryEntry: () => null,
    getMatchHistory: () => [],
    getLastRivalRemark: () => null,
    getCostliestMomentLine: () => null,
    getCostliestMomentPly: () => null,
  }
  function open(flow: object, withReview = true) {
    document.body.innerHTML = ''
    const root = document.createElement('div')
    document.body.append(root)
    const openReview = vi.fn()
    const callbacks = {
      openRewardOverlay: (html: string, setup?: (r: HTMLDivElement) => void) => {
        root.innerHTML = html
        setup?.(root)
      },
      closeRewardOverlay: vi.fn(),
      openLab: vi.fn(),
      updateAdvance: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      clearLatestRecap: vi.fn(),
      ...(withReview ? { openReview } : {}),
    }
    showRewardBundles([], { ...base, ...flow } as unknown as GameFlow, recap, { playEventSfx: vi.fn() } as unknown as SfxController, { say: vi.fn() } as unknown as Announcer, callbacks)
    return { root, callbacks, openReview, button: () => root.querySelector<HTMLButtonElement>('#btn-reward-review') }
  }

  it('is offered only for a game that can be reviewed', () => {
    expect(open({ canReview: () => false }).button()).toBeNull()
    expect(open({ canReview: () => true }, false).button()).toBeNull()
    expect(open({ canReview: () => true }).button()!.textContent).toBe('Review the game')
  })

  it('comes back to the sheet, on its button, and can play on from a move', async () => {
    vi.useFakeTimers()
    try {
      const studyFrom = vi.fn(() => true)
      const { root, callbacks, openReview, button } = open({ canReview: () => true, studyFrom })
      button()!.click()
      expect(openReview, 'the double tap that opened the sheet').not.toHaveBeenCalled()
      vi.advanceTimersByTime(400)
      button()!.click()
      const [back, study] = openReview.mock.calls[0]!
      root.innerHTML = ''
      back()
      await Promise.resolve()
      expect(document.activeElement).toBe(button())
      study(2, 'lesson')
      expect(studyFrom).toHaveBeenCalledWith(2, 'lesson')
      expect(callbacks.closeRewardOverlay).toHaveBeenCalledOnce()
      expect(callbacks.openLab).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })
})
