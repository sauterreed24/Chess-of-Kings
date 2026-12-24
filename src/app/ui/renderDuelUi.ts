import { Chess } from 'chess.js'
import type { PieceSkinId } from '../../types'
import { glyphForSkin, PIECE_SKIN_LABEL } from '../../chess/skins'
import { getBookTopLines } from '../../chess/openings'
import {
  DUEL_DIFFICULTY_RATING_OFFSET,
  duelOddsLabel,
  opponentRatingFromProfile,
} from '../../game/rating'
import { AI_PROFILES } from '../../chess/aiProfiles'
import { escapeHtml } from '../htmlEscape'
import { buildReplayFens, formatEchoTimeline, renderEchoBoardFen } from '../chronicleReplay'
import { createEchoReplayTimer } from '../chronicleEchoTimer'
import { deriveCalibrationLens } from '../duel/calibrationLens'
import {
  formatRivalCalibrationLabel,
  sanitizeRivalCalibrationRating,
} from '../duel/rivalCalibration'
import { getRivalProfile, inferRivalIdFromSceneId } from '../../data/rivals'
import {
  CALIBRATION_LEVEL_LABELS,
  CONFIRM_COPY,
  DOSSIER_ECHO_EMPTY,
  ECHO_OUTCOME_LABELS,
} from '../../data/strings'
import { syncPhoneDossierFolds, syncPhoneHitTarget } from '../labModal'
import { aiTraitBars } from '../mainUiFormatters'
import type { GameFlow } from '../gameFlow'
import type { RewardOverlayController } from '../rewardOverlayController'
import type { DuelRosterEntry, DuelVariant } from '../../types'

export type RenderDuelUiHost = {
  flow: GameFlow
  duelList: HTMLDivElement
  duelPanel: HTMLDivElement
  rewardOverlayCtl: RewardOverlayController
  closeRewardOverlay: () => void
  openRewardOverlay: (html: string, setup?: (root: HTMLDivElement) => void, cleanup?: () => void) => void
  openLab: () => void
  updateAdvance: (flow: GameFlow) => void
  confirmReplaceSession: (copy: typeof CONFIRM_COPY.replaceWithDuel) => Promise<boolean>
  renderDuelLabBrief: (
    rival: DuelRosterEntry,
    variant: DuelVariant,
    playerColor: 'w' | 'b',
    difficulty: 'novice' | 'balanced' | 'relentless',
  ) => void
}

export function renderDuelUi(host: RenderDuelUiHost): void {
  const {
    flow,
    duelList,
    duelPanel,
    rewardOverlayCtl,
    closeRewardOverlay,
    openLab,
    updateAdvance,
    confirmReplaceSession,
    renderDuelLabBrief,
  } = host
  const roster = [...flow.getDuelArchiveRoster()].sort((a, b) => Number(b.isOpen) - Number(a.isOpen))
  const revealDuelPanel = (shouldReveal: boolean) => {
    if (shouldReveal && innerWidth <= 960) {
      requestAnimationFrame(() => duelPanel.scrollIntoView({ block: 'start' }))
    }
  }
  duelList.innerHTML = roster.map((entry) => {
  const r = entry.rival
  const stamp = entry.isOpen ? `${entry.unlockedVariantCount}/${entry.totalVariantCount} files` : 'locked'
  const label = entry.isOpen
    ? `Open dossier for ${r.opponentName}`
    : `Locked dossier for ${r.opponentName}. ${entry.unlockHint}`
  return `<button type="button" class="chapter-btn duel-row ${entry.isOpen ? '' : 'duel-row--sealed'}" data-op="${escapeHtml(r.opponentId)}" aria-label="${escapeHtml(label)}">
    <span class="chapter-btn__main">
      <span class="ch-idx" style="font-size:0.7rem">${escapeHtml(r.era)}</span>
      <span class="ch-name">${escapeHtml(r.opponentName)}</span>
      <span class="ch-era">${escapeHtml(r.styleTags.join(' / '))}</span>
      ${entry.isOpen ? '' : `<span class="duel-row__hint">${escapeHtml(entry.unlockHint)}</span>`}
    </span>
    <span class="duel-row__stamp ${entry.isOpen ? '' : 'duel-row__stamp--sealed'}" style="font-size:0.7rem">${escapeHtml(stamp)}</span>
  </button>`
}).join('')

for (const btn of [...duelList.querySelectorAll<HTMLButtonElement>('.duel-row')]) {
  btn.addEventListener('click', (event) => {
    const op = btn.dataset.op
    if (!op) return
    const archiveEntry = roster.find((r) => r.rival.opponentId === op)
    if (!archiveEntry) return
    const shouldReveal = event.isTrusted || duelList.contains(document.activeElement)
    const rival = archiveEntry.rival
    for (const row of [...duelList.querySelectorAll<HTMLButtonElement>('.duel-row')]) {
      const active = row === btn
      row.classList.toggle('duel-row--active', active)
      if (active) row.setAttribute('aria-current', 'true')
      else row.removeAttribute('aria-current')
    }
    const rivalProfile = getRivalProfile(rival.opponentId)
    if (!archiveEntry.isOpen) {
      const schoolPreview = rivalProfile
        ? `<div class="rival-school rival-school--sealed" aria-label="Preview of this rival's school">
            <span class="rival-school__primary">${escapeHtml(rivalProfile.blend.primary.school)}</span>
            <span class="rival-school__weight">${rivalProfile.blend.primary.weight}%</span>
            ${rivalProfile.blend.secondary
              ? `<span class="rival-school__plus" aria-hidden="true">+</span>
                 <span class="rival-school__secondary">${escapeHtml(rivalProfile.blend.secondary.school)}</span>
                 <span class="rival-school__weight">${rivalProfile.blend.secondary.weight}%</span>`
              : ''}
            <p class="rival-school__sig">${escapeHtml(rivalProfile.signature)}</p>
          </div>`
        : ''
      duelPanel.innerHTML = `
        <div class="match-card sealed-dossier">
          <div class="match-card__top">
            <div class="match-card__header">
              <span class="match-card__vs">Locked dossier</span>
              <strong class="match-card__name">${escapeHtml(rival.opponentName)}</strong>
            </div>
            <span class="duel-row__stamp duel-row__stamp--sealed" style="font-size:0.7rem">${archiveEntry.totalVariantCount} locked files</span>
          </div>
          <p class="opponent-note dossier-quote">"${escapeHtml(rival.quote)}"</p>
          <div class="sealed-dossier__notice">
            <span class="teach-label" style="font-size:0.7rem">Unlock path</span>
            <p>${escapeHtml(archiveEntry.unlockHint)}</p>
          </div>
          ${schoolPreview}
          <div class="reward-card">
            <h4>Preview Intelligence</h4>
            <ul>
              <li><strong>Era:</strong> ${escapeHtml(rival.era)}</li>
              <li><strong>Style:</strong> ${escapeHtml(rival.styleTags.join(' / '))}</li>
              <li><strong>Known strength:</strong> ${escapeHtml(rival.strengths)}</li>
              <li><strong>Likely pressure point:</strong> ${escapeHtml(rival.weaknesses)}</li>
            </ul>
          </div>
        </div>`
      revealDuelPanel(shouldReveal)
      return
    }
    const history = flow
      .getMatchHistory()
      .filter(
        (h) =>
          h.opponentId === rival.opponentId ||
          (h.mode === 'match' && inferRivalIdFromSceneId(h.sourceId) === rival.opponentId),
      )
      .slice(-20)
    const tendencies = flow.getTendencies()
    const rivalMem = flow.getRivalMemory()[rival.opponentId]
    const wins = history.filter((h) => h.outcome === 'win').length
    const losses = history.filter((h) => h.outcome === 'loss').length
    const draws = history.filter((h) => h.outcome === 'draw').length
    const avgMoves = history.length
      ? (history.reduce((a, h) => a + h.moves, 0) / history.length).toFixed(1)
      : '0.0'
    const gradeCounts: Record<string, number> = { S: 0, A: 0, B: 0, C: 0, D: 0 }
    for (const h of history) gradeCounts[h.styleGrade] = (gradeCounts[h.styleGrade] ?? 0) + 1
    const gradeOrder: Array<'S' | 'A' | 'B' | 'C' | 'D'> = ['S', 'A', 'B', 'C', 'D']
    const dominantGrade = history.length
      ? gradeOrder.sort(
          (a: 'S' | 'A' | 'B' | 'C' | 'D', b: 'S' | 'A' | 'B' | 'C' | 'D') =>
            (gradeCounts[b] ?? 0) - (gradeCounts[a] ?? 0),
        )[0]
      : '—'
    const weaknessMap =
      tendencies.flankPawnPushes >= 8
        ? 'Flank overextension detected — prioritize center before wing pawn storms.'
        : tendencies.earlyQueenMoves >= 4
          ? 'Early queen drift detected — develop minors before queen sorties.'
          : tendencies.repeatedChecksWithoutGain >= 3
            ? 'Check-spam tendency detected — pair checks with material/position gains.'
            : 'Balanced pressure: keep applying tempo-aware development.'
    const recommendedDifficultyId = flow.recommendDuelDifficulty(rival.opponentId)
    const recommendedDifficulty =
      recommendedDifficultyId === 'relentless'
        ? 'Relentless'
        : recommendedDifficultyId === 'novice'
          ? 'Novice'
          : 'Balanced'
    const unlockedVariants = rival.variants.filter((v) =>
      flow.isDuelVariantUnlocked(v.id) && flow.highestUnlockedChapter >= v.minChapterUnlock,
    )
    if (!unlockedVariants.length) {
      duelPanel.innerHTML = `<p class="ledger-empty">No unlocked variants yet for ${escapeHtml(rival.opponentName)}.</p>`
      revealDuelPanel(shouldReveal)
      return
    }
    const skinOptions = flow.getUnlockedPieceSkins()
      .map((s) => `<option value="${s}" ${s === flow.getSelectedPieceSkin() ? 'selected' : ''}>${escapeHtml(PIECE_SKIN_LABEL[s])}</option>`)
      .join('')
    const variantOptions = unlockedVariants
      .map((v) => `<option value="${escapeHtml(v.id)}">${escapeHtml(v.label)}</option>`)
      .join('')
    const primaryVariant = unlockedVariants[0]
    const echoes = history.slice(-3).reverse()
    const echoCards = echoes.length
      ? echoes.map((e) => {
          const outcome = ECHO_OUTCOME_LABELS[e.outcome]
          return `<button type="button" class="ghost duel-echo-btn" data-echo-id="${escapeHtml(e.id)}"
            aria-label="Replay ${outcome} echo from ${new Date(e.timestamp).toLocaleDateString()}, grade ${e.styleGrade}, turning point ${escapeHtml(e.turningPointSan)}">
            <span class="duel-echo-btn__outcome duel-echo-btn__outcome--${e.outcome}">${escapeHtml(outcome)}</span>
            ${new Date(e.timestamp).toLocaleDateString()} · ${e.styleGrade} · ${escapeHtml(e.turningPointSan)}
          </button>`
        }).join('')
      : `<p class="ledger-empty">${escapeHtml(DOSSIER_ECHO_EMPTY)}</p>`
    const prepLines = (() => {
      /* Prefer the curated counter-prep when we have a known rival;
       * fall back to the heuristic-driven bullets for unknown ids
       * (composite scenes, future content). */
      if (rivalProfile) return rivalProfile.counterPrep.slice(0, 3)
      const lines: string[] = []
      if (rival.styleTags.some((t) => /tactic|attack|sac/i.test(t))) {
        lines.push('Prioritize king safety by move 10; avoid speculative pawn grabs near your king.')
      }
      if (rival.styleTags.some((t) => /positional|control|structure/i.test(t))) {
        lines.push('Break symmetry with purposeful pawn breaks; do not allow quiet squeezes.')
      }
      if (tendencies.earlyQueenMoves >= 4) {
        lines.push('Delay queen development unless it wins material immediately.')
      }
      if (tendencies.flankPawnPushes >= 8) {
        lines.push('Anchor center first before wing pawn storms.')
      }
      if ((rivalMem?.punishedCheckSpam ?? 0) >= 4) {
        lines.push('Only give checks that gain material, space, or force clear concessions.')
      }
      if (!lines.length) lines.push('Play principled development: center control, king safety, then dynamic expansion.')
      return lines.slice(0, 3)
    })()
    const schoolBlendHtml = rivalProfile
      ? `<div class="rival-school" aria-label="Doctrinal school blend">
          <span class="rival-school__primary">${escapeHtml(rivalProfile.blend.primary.school)}</span>
          <span class="rival-school__weight">${rivalProfile.blend.primary.weight}%</span>
          ${rivalProfile.blend.secondary
            ? `<span class="rival-school__plus" aria-hidden="true">+</span>
               <span class="rival-school__secondary">${escapeHtml(rivalProfile.blend.secondary.school)}</span>
               <span class="rival-school__weight">${rivalProfile.blend.secondary.weight}%</span>`
            : ''}
          <p class="rival-school__sig">${escapeHtml(rivalProfile.signature)}</p>
        </div>`
      : ''
    const trainingPlan = flow.getAdaptiveTrainingPlan(rival.opponentId)
    const lens = deriveCalibrationLens(history.filter((h) => h.mode === 'duel'), rivalMem)
    const lensTicks = Object.values(CALIBRATION_LEVEL_LABELS)
    const lensTickHtml = lensTicks
      .map((t, i) => {
        const fillIdx = Math.round(lens.dialPosition * 4)
        const cls = i === fillIdx ? 'cal-lens__tick cal-lens__tick--current'
          : i < fillIdx ? 'cal-lens__tick cal-lens__tick--filled'
          : 'cal-lens__tick'
        return `<span class="${cls}" aria-hidden="true" title="${escapeHtml(t)}"></span>`
      })
      .join('')
    const fold = (title: string, body: string, open = false) =>
      `<details class="dossier-fold"${open ? ' open' : ''}>
        <summary class="dossier-fold__summary">${escapeHtml(title)}</summary>
        <div class="dossier-fold__body">${body}</div>
      </details>`
    const openingWatch = (variantId: string) => {
      const variant = unlockedVariants.find((v) => v.id === variantId) ?? unlockedVariants[0]
      if (!variant) return []
      return getBookTopLines(variant.profileId, 9)
        .slice(0, 4)
        .map((x) => `Ply ${x.ply}: ${x.san}`)
    }
    const variantTraitHtml = (
      variantId: string,
      selectedBand: 'novice' | 'balanced' | 'relentless' = recommendedDifficultyId,
    ) => {
      const variant = unlockedVariants.find((v) => v.id === variantId) ?? unlockedVariants[0]
      const profile = variant ? AI_PROFILES[variant.profileId] : undefined
      if (!profile) return '<p class="ledger-empty">No dossier is filed for this variant.</p>'
      /* The ledger prices the pairing: player ladder vs the rival's filed
         strength at the selected pressure band. Skill stacking, visible. */
      const band = (
        selectedBand === 'novice' || selectedBand === 'relentless' ? selectedBand : 'balanced'
      ) as 'novice' | 'balanced' | 'relentless'
      const rivalRating = opponentRatingFromProfile(profile, DUEL_DIFFICULTY_RATING_OFFSET[band])
      const odds = duelOddsLabel(flow.getLadderRating().rating, rivalRating)
      return `${aiTraitBars(profile)}
        <p class="opponent-note duel-odds">The ledger gives you <strong>${escapeHtml(odds)}</strong> against this doctrine.</p>`
    }
    const SKIN_PREVIEW_TONES: Record<PieceSkinId, { w: [string, string]; b: [string, string] }> = {
      'classic-royal': { w: ['#fff6d8', '#3d2c12'], b: ['#071526', '#f0d28a'] },
      'high-contrast': { w: ['#ffffff', '#000000'], b: ['#000000', '#ffffff'] },
      'alexandrine-ornate': { w: ['#fdf5e2', '#6b4e14'], b: ['#12213a', '#dcae43'] },
      'obsidian-neon': { w: ['#09101a', '#00ffcc'], b: ['#09101a', '#ff007f'] },
    }
    const renderSkinPreviewHtml = (skin: PieceSkinId) => {
      const tones = SKIN_PREVIEW_TONES[skin] ?? SKIN_PREVIEW_TONES['classic-royal']
      const sample: Array<{ c: 'w' | 'b'; p: 'k' | 'q' | 'n' }> = [
        { c: 'w', p: 'k' },
        { c: 'w', p: 'q' },
        { c: 'w', p: 'n' },
        { c: 'b', p: 'k' },
        { c: 'b', p: 'q' },
        { c: 'b', p: 'n' },
      ]
      const pieces = sample
        .map(({ c, p }, i) => {
          const [fill, stroke] = tones[c]
          const bg = i % 2 === 0 ? '#cbb894' : '#5b4834'
          return `<span class="piece piece--${c}" aria-hidden="true" style="display:inline-flex;width:2rem;height:2rem;border-radius:4px;background:${bg};--piece-fill:${fill};--piece-stroke:${stroke}">${glyphForSkin(skin, c, p)}</span>`
        })
        .join('')
      return `${pieces}<span class="opponent-note" style="margin:0;font-size:0.78rem">${escapeHtml(PIECE_SKIN_LABEL[skin])} active</span>`
    }
    duelPanel.innerHTML = `
      <div class="match-card">
        <div class="match-card__top">
          <div class="match-card__header">
            <span class="match-card__vs">Dossier</span>
            <strong class="match-card__name">${escapeHtml(rival.opponentName)}</strong>
          </div>
          <span class="duel-row__stamp" style="font-size:0.7rem">Pressure band: ${recommendedDifficulty}</span>
        </div>
        <p class="opponent-note dossier-quote">"${escapeHtml(rival.quote)}"</p>
        ${primaryVariant ? `<p class="opponent-note">${escapeHtml(primaryVariant.bio)}</p>` : ''}
        <div class="duel-launch" aria-label="Duel setup">
          <div class="duel-launch__grid">
            <div class="duel-launch__field">
              <label class="teach-label" style="font-size:0.7rem" for="duel-variant">Variant</label>
              <select id="duel-variant" class="duel-select">${variantOptions}</select>
            </div>
            <div class="duel-launch__field">
              <label class="teach-label" style="font-size:0.7rem" for="duel-color">Color</label>
              <select id="duel-color" class="duel-select">
                <option value="w">White</option>
                <option value="b">Black</option>
              </select>
            </div>
            <div class="duel-launch__field">
              <label class="teach-label" style="font-size:0.7rem" for="duel-difficulty">Pressure Band</label>
              <select id="duel-difficulty" class="duel-select">
                <option value="novice">Forgiving band</option>
                <option value="balanced" selected>Balanced band</option>
                <option value="relentless">Relentless band</option>
              </select>
            </div>
            <div class="duel-launch__field">
              <label class="teach-label" style="font-size:0.7rem" for="duel-skin">Piece Skin</label>
              <select id="duel-skin" class="duel-select">${skinOptions}</select>
            </div>
          </div>
          <div class="duel-launch__actions">
            <button type="button" class="ghost" id="btn-auto-duel">Auto-Calibrate Duel</button>
            <button type="button" class="ghost" id="btn-preview-skin">Preview Skin</button>
            <button type="button" class="primary" id="btn-start-duel">Start Duel</button>
            <button type="button" class="secondary" id="btn-mastery-trial"
              aria-label="Begin a Mastery Trial against ${escapeHtml(rival.opponentName)} at the ceiling band">
              Mastery Trial
            </button>
          </div>
          <p class="opponent-note" id="duel-band-status" aria-live="polite">Lens suggests ${recommendedDifficulty} — selected.</p>
          <div id="duel-skin-preview" class="hidden" style="align-items:center;gap:0.4rem;margin:0.2rem 0 0.4rem;flex-wrap:wrap"></div>
          <span id="duel-skin-preview-status" class="sr-only" aria-live="polite"></span>
          <p class="mastery-trial-hint opponent-note">Mastery Trial locks the Relentless band for one match and the highest-tier skin unlock path.</p>
        </div>
        <div class="dossier-stat-grid" aria-label="Record against ${escapeHtml(rival.opponentName)}, campaign and duels">
          <span><strong>${wins}</strong><small style="font-size:0.7rem">Wins</small></span>
          <span><strong>${losses}</strong><small style="font-size:0.7rem">Losses</small></span>
          <span><strong>${draws}</strong><small style="font-size:0.7rem">Draws</small></span>
          <span><strong>${dominantGrade}</strong><small style="font-size:0.7rem">Common grade</small></span>
        </div>
        <div class="cal-lens" role="group" aria-label="Calibration Lens for ${escapeHtml(rival.opponentName)}">
          <div class="cal-lens__head">
            <span class="cal-lens__label">Calibration Lens</span>
            <strong class="cal-lens__level">${escapeHtml(lens.levelLabel)}</strong>
          </div>
          <div class="cal-lens__dial" aria-hidden="true">${lensTickHtml}</div>
          <p class="cal-lens__hint">${escapeHtml(lens.hint)}</p>
        </div>
        ${fold(
          'Counter-Prep Briefing',
          `<ul>${prepLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`,
          true,
        )}
        ${fold(
          'Opening Watchlist',
          `<ul id="duel-opening-watch">${openingWatch(unlockedVariants[0]!.id).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`,
        )}
        ${fold(
          'Adaptive Training Missions',
          `<ul>${trainingPlan.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`,
        )}
        <p class="opponent-note"><strong>Strengths:</strong> ${escapeHtml(rival.strengths)}</p>
        <p class="opponent-note"><strong>Weaknesses:</strong> ${escapeHtml(rival.weaknesses)}</p>
        ${fold(
          'Duel Analytics',
          `<ul>
            <li><strong>Record:</strong> ${wins}W · ${losses}L · ${draws}D (campaign and duels)</li>
            <li><strong>Average length:</strong> ${avgMoves} ply</li>
            <li><strong>Common style grade:</strong> ${dominantGrade}</li>
            <li><strong>Weakness map:</strong> ${escapeHtml(weaknessMap)}</li>
            <li><strong>Recommended pressure band:</strong> ${recommendedDifficulty}</li>
            ${rivalMem ? `<li><strong>Rival memory:</strong> ${rivalMem.games} logged games · adaptation intensity ${(Math.min(100, (rivalMem.punishedFlankPushes + rivalMem.punishedEarlyQueen + rivalMem.punishedCheckSpam) * 3)).toFixed(0)}%</li>` : ''}
            <li><strong>Archive rating:</strong> ${sanitizeRivalCalibrationRating(rivalMem?.calibrationRating)} (${formatRivalCalibrationLabel(sanitizeRivalCalibrationRating(rivalMem?.calibrationRating))})</li>
          </ul>`,
        )}
        ${fold(
          'Chronicle Echoes',
          echoCards,
          echoes.length > 0,
        )}
        ${schoolBlendHtml}
        ${fold(
          'Rival Trait Profile',
          `<div id="duel-ai-traits">${variantTraitHtml(unlockedVariants[0]!.id)}</div>`,
        )}
      </div>`
    revealDuelPanel(shouldReveal)
    for (const id of [
      'duel-variant',
      'duel-color',
      'duel-difficulty',
      'duel-skin',
      'btn-auto-duel',
      'btn-preview-skin',
      'btn-start-duel',
      'btn-mastery-trial',
    ]) {
      syncPhoneHitTarget(duelPanel.querySelector<HTMLElement>(`#${id}`), true)
    }
    for (const el of duelPanel.querySelectorAll<HTMLElement>('.duel-echo-btn')) {
      syncPhoneHitTarget(el, true)
    }
    syncPhoneDossierFolds(duelPanel)
    const skinPreviewEl = duelPanel.querySelector<HTMLDivElement>('#duel-skin-preview')
    const skinPreviewStatusEl = duelPanel.querySelector<HTMLSpanElement>('#duel-skin-preview-status')
    const showSkinPreview = () => {
      const val = (duelPanel.querySelector<HTMLSelectElement>('#duel-skin')?.value ?? 'classic-royal') as PieceSkinId
      flow.setPieceSkin(val)
      if (skinPreviewEl) {
        skinPreviewEl.innerHTML = renderSkinPreviewHtml(val)
        skinPreviewEl.style.display = 'flex'
        skinPreviewEl.classList.remove('hidden')
      }
      if (skinPreviewStatusEl) skinPreviewStatusEl.textContent = `${PIECE_SKIN_LABEL[val]} piece skin active.`
    }
    duelPanel.querySelector<HTMLButtonElement>('#btn-preview-skin')?.addEventListener('click', showSkinPreview)
    duelPanel.querySelector<HTMLSelectElement>('#duel-skin')?.addEventListener('change', showSkinPreview)
    const diffSelect = duelPanel.querySelector<HTMLSelectElement>('#duel-difficulty')
    if (diffSelect) diffSelect.value = recommendedDifficultyId
    const bandStatusEl = duelPanel.querySelector<HTMLParagraphElement>('#duel-band-status')
    const bandLabel = (id: string) =>
      id === 'relentless' ? 'Relentless' : id === 'novice' ? 'Forgiving' : 'Balanced'
    const variantSelect = duelPanel.querySelector<HTMLSelectElement>('#duel-variant')
    const openingWatchEl = duelPanel.querySelector<HTMLUListElement>('#duel-opening-watch')
    const traitEl = duelPanel.querySelector<HTMLDivElement>('#duel-ai-traits')
    const selectedBand = (): 'novice' | 'balanced' | 'relentless' => {
      const v = diffSelect?.value
      return v === 'novice' || v === 'relentless' ? v : 'balanced'
    }
    const updateOpeningWatch = () => {
      if (!openingWatchEl || !variantSelect) return
      const lines = openingWatch(variantSelect.value)
      openingWatchEl.innerHTML = lines.length
        ? lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')
        : '<li>No opening book lines for this variant; expect improvised play.</li>'
      if (traitEl) traitEl.innerHTML = variantTraitHtml(variantSelect.value, selectedBand())
    }
    const syncBandStatus = () => {
      if (!bandStatusEl || !diffSelect) return
      const selected = diffSelect.value
      if (selected === recommendedDifficultyId) {
        bandStatusEl.textContent = `Lens suggests ${recommendedDifficulty} — selected.`
      } else {
        bandStatusEl.textContent = `Lens suggests ${recommendedDifficulty}; you chose ${bandLabel(selected)}.`
      }
      if (traitEl && variantSelect) {
        traitEl.innerHTML = variantTraitHtml(variantSelect.value, selectedBand())
      }
    }
    syncBandStatus()
    diffSelect?.addEventListener('change', syncBandStatus)
    variantSelect?.addEventListener('change', updateOpeningWatch)
    duelPanel.querySelector<HTMLButtonElement>('#btn-auto-duel')?.addEventListener('click', () => {
      const diff = duelPanel.querySelector<HTMLSelectElement>('#duel-difficulty')
      if (diff) diff.value = recommendedDifficultyId
      const variantSel = duelPanel.querySelector<HTMLSelectElement>('#duel-variant')
      if (variantSel) {
        const candidate =
          recommendedDifficultyId === 'relentless'
            ? unlockedVariants[unlockedVariants.length - 1]
            : recommendedDifficultyId === 'novice'
              ? unlockedVariants[0]
              : unlockedVariants[Math.floor(unlockedVariants.length / 2)]
        if (candidate) variantSel.value = candidate.id
      }
      const colorSel = duelPanel.querySelector<HTMLSelectElement>('#duel-color')
      if (colorSel) colorSel.value = recommendedDifficultyId === 'novice' ? 'w' : 'b'
      updateOpeningWatch()
      syncBandStatus()
    })
    for (const btnEcho of [...duelPanel.querySelectorAll<HTMLButtonElement>('.duel-echo-btn')]) {
      btnEcho.addEventListener('click', () => {
        const id = btnEcho.dataset.echoId
        if (!id) return
        const entry = history.find((h) => h.id === id)
        if (!entry) return
        const replayFens = buildReplayFens(entry)
        let idx = 0
        const echoTimer = createEchoReplayTimer(window)
        const stopReplayTimer = () => {
          echoTimer.stop()
        }
        let opened = false
        const drawEcho = () => {
          const html = `
            <div class="reward-sheet">
              <p class="section-heading">Chronicle Echo: ${escapeHtml(rival.opponentName)}</p>
              <div class="reward-card">
                <h4>Annotated Turning Point</h4>
                <ul>
                  <li><strong>Outcome:</strong> ${entry.outcome.toUpperCase()}</li>
                  <li><strong>Style grade:</strong> ${entry.styleGrade}</li>
                  <li><strong>Turning move:</strong> ${escapeHtml(entry.turningPointSan)}</li>
                  <li><strong>Length:</strong> ${entry.moves} ply</li>
                </ul>
                <p class="opponent-note"><strong>Replay step:</strong> ${idx}/${Math.max(0, replayFens.length - 1)}</p>
                ${renderEchoBoardFen(replayFens[idx] ?? replayFens[0] ?? new Chess().fen(), flow.getSelectedPieceSkin())}
                ${formatEchoTimeline(entry, idx - 1)}
                <div class="echo-controls">
                  <button type="button" class="ghost" id="btn-echo-prev" ${idx <= 0 ? 'disabled' : ''}>Previous</button>
                  <button type="button" class="ghost" id="btn-echo-turn">Jump Turning Point</button>
                  <button type="button" class="ghost" id="btn-echo-play">${echoTimer.isRunning ? 'Pause' : 'Play'}</button>
                  <button type="button" class="ghost" id="btn-echo-next" ${idx >= replayFens.length - 1 ? 'disabled' : ''}>Next</button>
                </div>
              </div>
              <button type="button" class="primary" id="btn-reward-close">Close Echo</button>
            </div>`
          const bindEcho = (root: HTMLDivElement) => {
            root.querySelector<HTMLButtonElement>('#btn-echo-prev')?.addEventListener('click', () => {
              stopReplayTimer()
              idx = Math.max(0, idx - 1)
              drawEcho()
            })
            root.querySelector<HTMLButtonElement>('#btn-echo-next')?.addEventListener('click', () => {
              stopReplayTimer()
              idx = Math.min(replayFens.length - 1, idx + 1)
              drawEcho()
            })
            root.querySelector<HTMLButtonElement>('#btn-echo-turn')?.addEventListener('click', () => {
              stopReplayTimer()
              const target = (entry.replaySans ?? []).findIndex((s) => s === entry.turningPointSan)
              idx = target >= 0 ? Math.min(replayFens.length - 1, target + 1) : idx
              drawEcho()
            })
            root.querySelector<HTMLButtonElement>('#btn-echo-play')?.addEventListener('click', () => {
              if (echoTimer.isRunning) {
                stopReplayTimer()
                drawEcho()
                return
              }
              echoTimer.start(700, () => {
                if (idx >= replayFens.length - 1) {
                  stopReplayTimer()
                  drawEcho()
                  return
                }
                idx++
                drawEcho()
              })
              drawEcho()
            })
            root.querySelector<HTMLButtonElement>('#btn-reward-close')?.addEventListener('click', () => {
              closeRewardOverlay()
            })
          }
          if (!opened) {
            opened = true
            rewardOverlayCtl.open(html, bindEcho, stopReplayTimer)
          } else {
            rewardOverlayCtl.replaceInner(html, bindEcho)
          }
        }
        drawEcho()
      })
    }
    duelPanel.querySelector<HTMLButtonElement>('#btn-start-duel')?.addEventListener('click', async () => {
      const mustConfirm = flow.hasRecoverableSession() || flow.hasUnsavedPassageProgress()
      if (mustConfirm) {
        const allowed = await confirmReplaceSession(CONFIRM_COPY.replaceWithDuel)
        if (!allowed) return
      }
      const variantId = duelPanel.querySelector<HTMLSelectElement>('#duel-variant')?.value ?? unlockedVariants[0]!.id
      const color = (duelPanel.querySelector<HTMLSelectElement>('#duel-color')?.value ?? 'w') as 'w' | 'b'
      const difficulty =
        (duelPanel.querySelector<HTMLSelectElement>('#duel-difficulty')?.value ?? 'balanced') as
          | 'novice'
          | 'balanced'
          | 'relentless'
      const skin = (duelPanel.querySelector<HTMLSelectElement>('#duel-skin')?.value ?? flow.getSelectedPieceSkin()) as PieceSkinId
      flow.setPieceSkin(skin)
      const ok = flow.startDuel(rival.opponentId, variantId, color, undefined, difficulty)
      if (ok) {
        const variant = unlockedVariants.find((v) => v.id === variantId) ?? unlockedVariants[0]!
        renderDuelLabBrief(rival, variant, color, difficulty)
        openLab()
        updateAdvance(flow)
      }
    })
    duelPanel.querySelector<HTMLButtonElement>('#btn-mastery-trial')?.addEventListener('click', async () => {
      const mustConfirm = flow.hasRecoverableSession() || flow.hasUnsavedPassageProgress()
      if (mustConfirm) {
        const allowed = await confirmReplaceSession(CONFIRM_COPY.replaceWithDuel)
        if (!allowed) return
      }
      /* Mastery Trial: lock to ceiling, pick the highest-tier
       * unlocked variant, hand them the player's chosen color from
       * the dropdown if any, otherwise White. */
      const variantId = unlockedVariants[unlockedVariants.length - 1]!.id
      const color = (duelPanel.querySelector<HTMLSelectElement>('#duel-color')?.value ?? 'w') as 'w' | 'b'
      const skin = (duelPanel.querySelector<HTMLSelectElement>('#duel-skin')?.value ?? flow.getSelectedPieceSkin()) as PieceSkinId
      flow.setPieceSkin(skin)
      const ok = flow.startDuel(rival.opponentId, variantId, color, undefined, 'relentless')
      if (ok) {
        renderDuelLabBrief(rival, unlockedVariants[unlockedVariants.length - 1]!, color, 'relentless')
        openLab()
        updateAdvance(flow)
      }
    })
  })
  }
  duelList.querySelector<HTMLButtonElement>('.duel-row:not(.duel-row--sealed)')?.click()
}
