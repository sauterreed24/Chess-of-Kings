import type { ChessUiPayload } from '../gameFlow'
import type { GameFlow } from '../gameFlow'
import type { RewardBundle } from '../../types'
import { ANNOUNCE_TEMPLATES, VERDICT_SHEET_COPY } from '../../data/strings'
import { cameoIdFor, cameoSvg } from '../../data/art/cameos'
import { escapeHtml } from '../htmlEscape'
import {
  performanceDeltaLines,
} from '../mainUiFormatters'
import { styleGradeFromPayload, turningPointLine } from '../recap/styleGrade'
import { buildEvalArcSvg } from '../recap/evalArc'
import { rankLabel, nextRankThreshold } from '../recap/rankLabels'
import { accuracyTrend, ratingDeltaLabel } from '../../game/rating'
import type { Announcer } from '../a11y/announcer'
import type { SfxController } from '../audio/sfx'

export function buildRatingSummaryLine(flow: GameFlow): string {
  const ladder = flow.getLadderRating()
  if (ladder.rated <= 0) return ''
  const delta = flow.getLastRatingDelta()
  const peak = ladder.peak > ladder.rating ? ` · peak ${ladder.peak}` : ''
  const history = flow.getMatchHistory()
  const lastAccuracy = history.at(-1)?.accuracy
  const precision =
    typeof lastAccuracy === 'number' ? ` · Precision ${Math.round(lastAccuracy)}%` : ''
  const trend = accuracyTrend(history)
  const form =
    trend.label === 'unproven'
      ? ''
      : ` · Form ${trend.label}${trend.delta ? ` ${escapeHtml(ratingDeltaLabel(trend.delta))}` : ''}`
  const change =
    delta === null
      ? ''
      : ` <span class="reward-rating__delta reward-rating__delta--${delta >= 0 ? 'up' : 'down'}">${escapeHtml(ratingDeltaLabel(delta))}</span>`
  return `<p class="chapters-lede reward-rating">Stratarch Rating: <strong>${ladder.rating}</strong>${change}${peak}${precision}${form}</p>`
}

export function buildRewardOverlayHtml(
  flow: GameFlow,
  bundles: RewardBundle[],
  latestResolvedForRecap: ChessUiPayload | null,
  canReview = false,
): string {
  const rp = flow.getRankPoints()
  const next = nextRankThreshold(rp)
  const rpToNext = Math.max(0, next.next - rp)
  const progress = Math.max(0, Math.min(100, ((rp - next.currentFloor) / (next.next - next.currentFloor)) * 100))
  const html = bundles
    .map((b) => {
      const rows = b.rewards
        .map((r) => `<li><strong>${escapeHtml(r.label)}</strong> — ${escapeHtml(r.description)}</li>`)
        .join('')
      return `<div class="reward-card"><h4>${escapeHtml(b.sourceLabel)}</h4><ul>${rows}</ul></div>`
    })
    .join('')
  /* The lesson costs a few engine searches: when it is not verified yet,
     the sheet opens without it and `fillRecapLesson` adds it a moment later. */
  const lessonPending = flow.costliestLessonPending?.() ?? false
  const studyLine = latestResolvedForRecap && !lessonPending ? flow.getCostliestMomentLine() : null
  const returnMove = studyLine ? (flow.costliestMoveNumber?.() ?? null) : null
  const evalArc = latestResolvedForRecap
    ? buildEvalArcSvg({
        sanLog: latestResolvedForRecap.sanLog,
        evalTrace: latestResolvedForRecap.evalTrace,
        playerColor: latestResolvedForRecap.playerColor,
        markPly: lessonPending ? null : flow.getCostliestMomentPly(),
      })
    : null
  const recap = latestResolvedForRecap
    ? `<div class="reward-card">
          <h4>Verdict Recap</h4>
          ${evalArc ?? ''}
          ${canReview ? '<button type="button" class="ghost recap-review" id="btn-reward-review">Review the game</button>' : ''}
          <ul class="recap-facts">
            <li><strong>Style grade:</strong> ${styleGradeFromPayload(latestResolvedForRecap)}</li>
            <li><strong>Turning point:</strong> ${escapeHtml(turningPointLine(latestResolvedForRecap, recordedTurn(flow, latestResolvedForRecap)))}</li>
            <li><strong>Result:</strong> ${escapeHtml(latestResolvedForRecap.status)}</li>
          </ul>
          <ul>
            <li class="recap-study"${studyLine ? '' : ' hidden'}><strong>Study this:</strong> <span class="recap-study__line">${escapeHtml(studyLine ?? '')}</span><button type="button" class="ghost" id="btn-reward-moment"${returnMove ? '' : ' hidden'}>${returnMoveLabel(returnMove)}</button></li>
          </ul>
        </div>`
    : ''
  /* Trial full-strength: name the court's seal, or offer the rematch that earns it. */
  const offer = flow.fullStrengthOffer?.() ?? null
  const seal = flow.fullStrengthSeal?.() ?? null
  const sealCard = offer
    ? `<div class="reward-card reward-card--seal"><h4>Court seal</h4><ul><li>Won against ${offer.early ? 'early relief' : 'rematch relief'} ${['', 'I', 'II', 'III'][offer.step] ?? offer.step}. Beat ${escapeHtml(offer.rival)} at full strength for the court's seal — the win already stands.</li></ul></div>`
    : seal
      ? `<div class="reward-card reward-card--seal"><h4>Court seal</h4><ul><li>Full-strength seal — ${escapeHtml(seal)} beaten as authored.</li></ul></div>`
      : ''
  const trainingFocus = flow.getAdaptiveTrainingPlan().map((line) => `<li>${escapeHtml(line)}</li>`).join('')
  const last = flow.getLatestMatchHistoryEntry()
  const isDuelOverlay =
    flow.isInDuelMode?.() ?? bundles.every((b) => !b.sourceId.startsWith('ch'))
  const canQuickRematch =
    isDuelOverlay &&
    last?.mode === 'duel' &&
    (last.outcome === 'win' || last.outcome === 'loss' || last.outcome === 'draw')
  const isLossOrDraw = last?.outcome === 'loss' || last?.outcome === 'draw'
  const canCampaignRetry =
    bundles.length === 0 &&
    !canQuickRematch &&
    last?.mode !== 'duel' &&
    !offer &&
    (latestResolvedForRecap?.canRetry ?? (last?.mode === 'match' && isLossOrDraw))
  /* Say who won in the headline (playtest: a win and a loss sheet looked the same). */
  const outcome = latestResolvedForRecap?.matchOutcome ?? null
  const rivalName =
    (last && last.outcome === outcome ? last.opponentLabel : null) ??
    latestResolvedForRecap?.aiPersona?.replace(/\s*[(·].*$/, '').trim() ??
    'the rival'
  const outcomeHeading =
    outcome === 'win'
      ? `Victory over ${rivalName}`
      : outcome === 'loss'
        ? `Defeat — ${rivalName} wins`
        : outcome === 'draw'
          ? `Drawn with ${rivalName}`
          : null
  const heroHeading =
    outcomeHeading ??
    (bundles.length ? 'Rewards Inscribed' : isLossOrDraw ? 'Result Inscribed' : 'Verdict Inscribed')
  const heroTone = outcome ? ` reward-hero--${outcome}` : ''
  /* Rematch relief, said openly: the next try's step, or the step a win came at. */
  const relief = flow.reliefVerdictLine?.() ?? null
  const heroCopy = bundles.length
    ? VERDICT_SHEET_COPY.rewards
    : isLossOrDraw
      ? VERDICT_SHEET_COPY.lossOrDraw
      : VERDICT_SHEET_COPY.win
  /* The rival has the last word, under their name. */
  const remark = outcome ? /“.*”/s.exec(flow.getLastRivalRemark() ?? '')?.[0] : null
  const hist = flow.getMatchHistory()
  const deltaLines = last
    ? performanceDeltaLines(hist, last).map((line) => `<li>${escapeHtml(line)}</li>`).join('')
    : `<li>${VERDICT_SHEET_COPY.firstRated}</li>`
  const cards = html
    .split('</div>')
    .filter(Boolean)
    .map((card, i) =>
      `${card}</div>`.replace('reward-card"', `reward-card reward-card--stagger" style="--stagger:${i}"`),
    )
    .join('')
  return `
      <div class="reward-sheet reward-sheet--inscribed">
        <div class="reward-hero${heroTone}">
          ${(outcome && cameoSvg(cameoIdFor(rivalName) ?? '', outcome === 'win' ? 'grim' : outcome === 'loss' ? 'glad' : 'calm')) || '<span class="reward-hero__sigil" aria-hidden="true">✦</span>'}
          <div>
            <p class="section-heading">${escapeHtml(heroHeading)}</p>
            ${remark ? `<blockquote class="reward-hero__words">${escapeHtml(remark)}</blockquote>` : `<p class="reward-hero__copy">${heroCopy}</p>`}
            ${relief ? `<p class="reward-hero__copy">${escapeHtml(relief)}</p>` : ''}
          </div>
        </div>
        ${recap}
        ${sealCard}
        ${cards}
        <div class="reward-card">
          <h4>Next Practice Focus</h4>
          <ul>${trainingFocus}</ul>
        </div>
        <div class="reward-card reward-card--stagger" style="--stagger:6">
          <h4>Why It Mattered</h4>
          <ul>${deltaLines}</ul>
        </div>
        <p class="chapters-lede">Rank: ${rankLabel(rp)} · ${rp} RP</p>
        ${buildRatingSummaryLine(flow)}
        <div class="reward-progress">
          <div class="reward-progress__label" id="reward-progress-label">Next seal: <strong>${escapeHtml(next.nextLabel)}</strong> · ${rpToNext} RP to go (${next.next} RP)</div>
          <div class="reward-progress__bar" role="progressbar" aria-labelledby="reward-progress-label" aria-valuemin="${next.currentFloor}" aria-valuemax="${next.next}" aria-valuenow="${Math.min(rp, next.next)}"><div class="reward-progress__fill" style="width:${progress.toFixed(1)}%"></div></div>
        </div>
        <div class="echo-controls reward-actions">
          ${canQuickRematch ? '<button type="button" class="ghost" id="btn-reward-rematch">Quick Rematch</button>' : ''}
          ${canCampaignRetry ? '<button type="button" class="primary" id="btn-reward-retry" data-autofocus>Run it back</button>' : ''}
          ${offer ? '<button type="button" class="ghost" id="btn-reward-full-strength">Rematch at full strength</button>' : ''}
          <button type="button" class="${canCampaignRetry ? 'ghost' : 'primary'}" id="btn-reward-close"${offer ? ' data-autofocus' : ''}${!canCampaignRetry && !isDuelOverlay ? ' data-advance="1"' : ''}>${canCampaignRetry ? 'Inspect board' : 'Advance'}</button>
        </div>
      </div>`
}

/** The turning point filed with this game's record: a reload re-reads the game and could name another move. */
function recordedTurn(flow: GameFlow, recap: ChessUiPayload): number | undefined {
  const last = flow.getLatestMatchHistoryEntry()
  return last && last.outcome === recap.matchOutcome && last.moves === recap.sanLog.length ? last.turningPly : undefined
}

const returnMoveLabel = (move: number | null) => (move ? `Try again from move ${move}` : '')

/**
 * Verify the finished game's lesson (engine work) after the sheet has
 * painted, then show it and mark the same move on the arc.
 */
export function fillRecapLesson(root: HTMLElement, flow: GameFlow, recap: ChessUiPayload | null): void {
  const item = root.querySelector<HTMLElement>('.recap-study')
  if (!item) return
  const line = flow.getCostliestMomentLine()
  if (!line) return
  const text = item.querySelector('.recap-study__line')
  if (text) text.textContent = line
  item.hidden = false
  const returnMove = flow.costliestMoveNumber?.() ?? null
  const back = item.querySelector<HTMLButtonElement>('#btn-reward-moment')
  if (back && returnMove) {
    back.textContent = returnMoveLabel(returnMove)
    back.hidden = false
  }
  const arc = root.querySelector('.eval-arc')
  if (arc && recap) {
    const svg = buildEvalArcSvg({
      sanLog: recap.sanLog,
      evalTrace: recap.evalTrace,
      playerColor: recap.playerColor,
      markPly: flow.getCostliestMomentPly(),
    })
    if (svg) arc.outerHTML = svg
  }
}

/**
 * A sheet's buttons open under the finger (or the Enter key) that opened it:
 * the second half of a double tap must not close it unseen (BI-2, UI-1).
 * True for 400 ms after the call.
 */
export function openedJustNow(): () => boolean {
  const openedAt = performance.now()
  return () => performance.now() - openedAt < 400
}

export type ShowRewardBundlesCallbacks = {
  openRewardOverlay: (html: string, setup?: (root: HTMLDivElement) => void, cleanup?: () => void) => void
  closeRewardOverlay: () => void
  openLab: () => void
  updateAdvance: (flow: GameFlow) => void
  maybeShowPendingChapterPrompt: () => void
  clearLatestRecap: () => void
  /** Advance the campaign scene when it can be advanced (no chapter prompt pending). */
  advanceScene?: () => void
  /** Show the game review in this sheet's place; `back` brings the sheet again. */
  openReview?: (back: () => void, study: (ply: number, lesson: string | null) => void) => void
}

export function showRewardBundles(
  bundles: RewardBundle[],
  flow: GameFlow,
  latestResolvedForRecap: ChessUiPayload | null,
  sfx: SfxController,
  announcer: Announcer,
  callbacks: ShowRewardBundlesCallbacks,
): void {
  const last = flow.getLatestMatchHistoryEntry()
  const hasRecap = Boolean(latestResolvedForRecap) || Boolean(last)
  if (!bundles.length && !hasRecap) return
  if (bundles.length) {
    sfx.playEventSfx('reward')
    announcer.say(ANNOUNCE_TEMPLATES.rewardsInscribed)
  }
  /* Loss/draw recaps: outcome was already announced in applyChessUi with the rival name. */
  let lessonTimer = 0
  const toBoard = () => {
    callbacks.closeRewardOverlay()
    callbacks.clearLatestRecap()
    callbacks.openLab()
    callbacks.updateAdvance(flow)
  }
  const showSheet = () => callbacks.openRewardOverlay(
    buildRewardOverlayHtml(flow, bundles, latestResolvedForRecap, Boolean(callbacks.openReview && flow.canReview?.())),
    (root) => {
      const early = openedJustNow()
      if (flow.costliestLessonPending?.()) {
        lessonTimer = window.setTimeout(() => {
          lessonTimer = 0
          fillRecapLesson(root, flow, latestResolvedForRecap)
        }, 60)
      }
      const boardAction = (selector: string, action: () => boolean) =>
        root.querySelector<HTMLButtonElement>(selector)?.addEventListener('click', () => {
          if (early() || !action()) return
          toBoard()
        })
      boardAction('#btn-reward-rematch', () => flow.rematchLastDuel())
      boardAction('#btn-reward-retry', () => flow.retryCurrentBattle())
      boardAction('#btn-reward-full-strength', () => flow.rematchAtFullStrength())
      boardAction('#btn-reward-moment', () => flow.returnToCostliestMoment())
      root.querySelector('#btn-reward-review')?.addEventListener('click', () => {
        if (early()) return
        callbacks.openReview?.(
          () => {
            showSheet()
            /* After the sheet has focused its default action. */
            queueMicrotask(() => root.querySelector<HTMLElement>('#btn-reward-review')?.focus())
          },
          (ply, lesson) => {
            if (flow.studyFrom(ply, lesson)) toBoard()
          },
        )
      })
      const closeBtn = root.querySelector<HTMLButtonElement>('#btn-reward-close')
      closeBtn?.addEventListener('click', () => {
        if (early()) return
        /* The sheet's "Advance" button advances (playtest: it only closed the
           sheet, and the real Advance sat ~1300px down the page). "Inspect
           board" (after a loss) still just closes. */
        const advance = closeBtn.dataset.advance === '1'
        callbacks.closeRewardOverlay()
        callbacks.clearLatestRecap()
        callbacks.maybeShowPendingChapterPrompt()
        if (advance) callbacks.advanceScene?.()
      })
    },
    () => {
      if (lessonTimer) {
        window.clearTimeout(lessonTimer)
        lessonTimer = 0
      }
    },
  )
  showSheet()
}
