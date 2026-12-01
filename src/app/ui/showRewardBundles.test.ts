import { describe, expect, it, vi } from 'vitest'
import { PLAYABLE_CHAPTERS } from '../../data/chapters'
import { GameFlow } from '../gameFlow'
import type { ChessUiPayload } from '../gameFlow'
import { buildRatingSummaryLine, buildRewardOverlayHtml, fillRecapLesson } from './showRewardBundles'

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
})
