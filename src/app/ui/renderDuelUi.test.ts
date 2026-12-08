import { describe, expect, it, beforeEach, vi } from 'vitest'
import { GameFlow } from '../gameFlow'
import { PLAYABLE_CHAPTERS } from '../../data/chapters'
import { renderDuelUi } from './renderDuelUi'
import { getShellMarkup } from '../shellMarkup'

describe('renderDuelUi', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
  })

  it('includes Alexion doctrine lines in an open dossier panel', () => {
    const app = document.createElement('div')
    app.innerHTML = getShellMarkup()
    document.body.appendChild(app)
    const flow = new GameFlow(PLAYABLE_CHAPTERS, {
      onSceneChange: vi.fn(),
      onChessUpdate: vi.fn(),
      onChapterComplete: vi.fn(),
      onCampaignFinished: vi.fn(),
    })
    flow.newGame()
    const duelList = app.querySelector<HTMLDivElement>('#duel-list')!
    const duelPanel = app.querySelector<HTMLDivElement>('#duel-panel')!
    renderDuelUi({
      flow,
      duelList,
      duelPanel,
      rewardOverlayCtl: {
        isOpen: () => false,
        open: () => {},
        close: () => {},
        replaceInner: () => {},
        reveal: () => {},
        setCleanup: () => {},
      },
      closeRewardOverlay: () => {},
      openRewardOverlay: () => {},
      openLab: () => {},
      updateAdvance: () => {},
      renderDuelLabBrief: () => {},
    })
    const alexion = [...duelList.querySelectorAll<HTMLButtonElement>('.duel-row')].find(
      (row) => row.dataset.op === 'alexion',
    )
    expect(alexion?.getAttribute('aria-current')).toBe('true')
    const panelText = duelPanel.textContent ?? ''
    expect(panelText).toContain('Synthesis')
    expect(panelText).toContain('Do not mistake the mentor mask for mercy')
    expect(panelText).toContain('Rival Trait Profile')
    expect(panelText).toContain('Court Dossier')
    expect(panelText).toContain('Vigil')
    expect(panelText).toContain('Pressure band')
    expect(panelText).toContain('Pressure Band')
    expect(duelPanel.querySelector<HTMLElement>('.teach-label')?.style.fontSize).toBe('0.7rem')
    expect(duelList.querySelector<HTMLElement>('.duel-row__stamp')?.style.fontSize).toBe('0.7rem')
    expect(duelPanel.querySelector<HTMLElement>('.duel-row__stamp')?.style.fontSize).toBe('0.7rem')
    expect(duelList.querySelector<HTMLElement>('.ch-idx')?.style.fontSize).toBe('0.7rem')
    expect(duelPanel.querySelector<HTMLElement>('.dossier-stat-grid small')?.style.fontSize).toBe('0.7rem')
    expect(panelText).toContain('Recommended pressure band')
    expect(panelText).toContain('Balanced pressure')
    expect(panelText).toContain('Archive rating:')
    expect(panelText).toContain('Measured Foe')
    expect(panelText).toContain('Lens suggests Balanced — selected.')
    expect(panelText).not.toContain('Difficulty Profile')
    expect(panelText).not.toContain('Recommended next difficulty')
    expect(panelText).not.toContain('Balanced profile')
    expect(panelText.indexOf('Counter-Prep Briefing')).toBeLessThan(panelText.indexOf('Duel Analytics'))
    expect(panelText.indexOf('Opening Watchlist')).toBeLessThan(panelText.indexOf('Duel Analytics'))
    expect(panelText.indexOf('Adaptive Training Missions')).toBeLessThan(panelText.indexOf('Duel Analytics'))

    /* Unplayed rivals show a dash rather than an unearned 'S' common grade. */
    const commonGrade = duelPanel.querySelectorAll('.dossier-stat-grid span')[3]?.querySelector('strong')?.textContent
    expect(commonGrade).toBe('—')

    /* Changing the pressure band recomputes the ledger odds live. */
    const diffSelect = duelPanel.querySelector<HTMLSelectElement>('#duel-difficulty')!
    diffSelect.value = 'novice'
    diffSelect.dispatchEvent(new Event('change'))
    const noviceOdds = duelPanel.querySelector('.duel-odds')?.textContent ?? ''
    diffSelect.value = 'relentless'
    diffSelect.dispatchEvent(new Event('change'))
    const relentlessOdds = duelPanel.querySelector('.duel-odds')?.textContent ?? ''
    expect(noviceOdds).not.toBe(relentlessOdds)

    /* Preview Skin reveals carved piece glyphs and applies the selection. */
    const preview = duelPanel.querySelector<HTMLDivElement>('#duel-skin-preview')!
    expect(preview.classList.contains('hidden')).toBe(true)
    duelPanel.querySelector<HTMLButtonElement>('#btn-preview-skin')!.click()
    expect(preview.classList.contains('hidden')).toBe(false)
    expect(preview.querySelectorAll('.piece').length).toBe(6)
    expect(preview.textContent).toContain('active')
  })
})
