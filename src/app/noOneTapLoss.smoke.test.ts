import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CONFIRM_COPY } from '../data/strings'
import { mountApp } from './mountApp'
import { PLAYABLE_CHAPTERS } from '../data/chapters'

const SAVE_KEY = 'calculus-of-kings-progress-v3'
/* Chapter I, Amara's match, four plies in (1.e4 e5 2.Nf3 Nc6), White to move. */
const fixture = JSON.parse(
  readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../../eval/fixtures/match-in-progress.state.json'),
    'utf8',
  ),
) as { origins: Array<{ localStorage: Array<{ name: string; value: string }> }> }

function bootMatch() {
  for (const { name, value } of fixture.origins[0]!.localStorage) localStorage.setItem(name, value)
  const app = document.createElement('div')
  document.body.appendChild(app)
  mountApp(app)
  return app
}

const saved = () => JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')
const q = <T extends HTMLElement>(app: HTMLElement, sel: string) => app.querySelector<T>(sel)!

describe('no single tap throws a game away (RP4, KS9-3)', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('Reset on a live match asks first; Stay keeps every move and focus on Reset', async () => {
    const app = bootMatch()
    const reset = q<HTMLButtonElement>(app, '#btn-reset')
    const overlay = q<HTMLElement>(app, '#confirm-overlay')
    expect(q(app, '#move-counter').textContent).toContain('4 ply')

    reset.focus()
    reset.click()
    expect(overlay.classList.contains('hidden')).toBe(false)
    expect(overlay.textContent).toContain(CONFIRM_COPY.resetBoard.title)
    q<HTMLButtonElement>(app, '#btn-confirm-cancel').click()
    await vi.waitFor(() => expect(document.activeElement).toBe(reset))
    expect(overlay.classList.contains('hidden')).toBe(true)
    expect(q(app, '#move-counter').textContent).toContain('4 ply')
    expect(saved().inProgress.sanLog).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])

    reset.click()
    q<HTMLButtonElement>(app, '#btn-confirm-ok').click()
    await vi.waitFor(() => expect(q(app, '#move-counter').textContent).toContain('0 ply'))
    expect(saved().inProgress.sanLog).toEqual([])
    /* Reset hides itself on the empty board: focus goes to the board, not <body>. */
    await Promise.resolve()
    expect(document.activeElement?.hasAttribute('data-square')).toBe(true)

    /* Nothing left to lose: the empty board resets without a dialog. */
    reset.click()
    expect(overlay.classList.contains('hidden')).toBe(true)
  })

  it('the restored-game strip is plain words with one OK, and OK keeps the game', () => {
    const app = bootMatch()
    const strip = q<HTMLElement>(app, '#recovery-controls')
    expect(strip.classList.contains('hidden')).toBe(false)
    expect(strip.textContent).toContain('Game restored where you left off.')
    expect(strip.querySelectorAll('button')).toHaveLength(1)
    expect(app.querySelector('#btn-recovery-restore')).toBeNull()

    q<HTMLButtonElement>(app, '#btn-recovery-dismiss').click()
    expect(strip.classList.contains('hidden')).toBe(true)
    expect(q(app, '#move-counter').textContent).toContain('4 ply')
    expect(saved().inProgress.sanLog).toHaveLength(4)
    expect(document.activeElement?.hasAttribute('data-square')).toBe(true)
  })
})

function bootStory() {
  const app = document.createElement('div')
  document.body.appendChild(app)
  mountApp(app)
  q<HTMLButtonElement>(app, '#btn-enter-archive').click()
  q<HTMLButtonElement>(app, '.chapter-btn').click()
  return { app, next: q<HTMLButtonElement>(app, '#btn-next'), progress: q<HTMLElement>(app, '#scene-progress') }
}

describe('a double tap on Advance moves one passage (BI-2, KS9-1)', () => {
  /* Fake timers move performance.now() (the gate's monotonic clock) only when
     the test advances them, so the gaps between presses are exact. */
  const wait = (ms: number) => vi.advanceTimersByTime(ms)
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('a double tap on a passage still writing itself reveals it and does not skip it', () => {
    const { app, next, progress } = bootStory()
    expect(progress.textContent).toContain('Passage 1')
    expect(app.querySelector('.spoken-char')).not.toBeNull()
    expect(q(app, '.btn-advance-label').textContent).toBe('Reveal')
    next.click() /* reveals the animated text */
    expect(q(app, '.btn-advance-label').textContent).toBe('Advance')
    wait(120)
    next.click() /* the second half of the double tap */
    expect(progress.textContent).toContain('Passage 1')
    wait(500)
    next.click()
    expect(progress.textContent).toContain('Passage 2')
  })

  it('a wall-clock step back does not lock Advance (the gate is monotonic)', () => {
    const { next, progress } = bootStory()
    next.click() /* reveal */
    wait(500)
    vi.setSystemTime(Date.now() - 3_600_000) /* NTP correction / user sets the clock back */
    next.click()
    expect(progress.textContent).toContain('Passage 2')
    wait(500)
    next.click()
    expect(progress.textContent).toContain('Passage 3')
  })

  it('a double tap on the last passage leaves the chapter-complete sheet open', async () => {
    const ids = PLAYABLE_CHAPTERS[0]!.scenes.map((s) => s.id)
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: 3,
        chapterIndex: 0,
        sceneIndex: ids.length - 1,
        highestUnlockedChapter: 0,
        lastScreen: 'play',
        completedSceneIds: ids.slice(0, -1),
        unlockedDuelVariantIds: [],
        cosmetics: { unlockedPieceSkins: ['classic-royal'], selectedPieceSkin: 'classic-royal' },
      }),
    )
    const app = document.createElement('div')
    document.body.appendChild(app)
    mountApp(app)
    const next = q<HTMLButtonElement>(app, '#btn-next')
    const sheet = q<HTMLElement>(app, '#reward-overlay')
    expect(q(app, '#scene-progress').textContent).toContain(`Passage ${ids.length}`)
    next.click() /* reveal */
    wait(500)
    next.click() /* first tap: the chapter is sealed, its sheet opens */
    await vi.advanceTimersByTimeAsync(0)
    expect(sheet.classList.contains('hidden')).toBe(false)
    expect(sheet.textContent).toContain('Chapter Threshold Crossed')
    const primary = q<HTMLButtonElement>(app, '#btn-chapter-advance')
    expect(document.activeElement).toBe(primary)
    wait(150)
    primary.click() /* second tap lands on the sheet's primary button */
    expect(sheet.classList.contains('hidden')).toBe(false)
    wait(400)
    primary.click() /* a deliberate press still works */
    expect(sheet.classList.contains('hidden')).toBe(true)
    expect(q(app, '#scene-progress').textContent).toContain('Passage 1')
  })

  it('ignores a second press right after a scene change, keeps focus on Advance', () => {
    const { app, next, progress } = bootStory()

    next.click() /* reveal passage 1 */
    wait(500)
    next.focus()
    next.click()
    expect(progress.textContent).toContain('Passage 2')
    expect(document.activeElement).toBe(next)
    wait(120)
    next.click() /* the second half of a double tap */
    expect(progress.textContent).toContain('Passage 2')
    expect(saved().completedSceneIds ?? []).not.toContain('pr-codex-pieces')

    /* A reader who presses Enter once per passage still moves on. */
    wait(500)
    next.blur()
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(progress.textContent).toContain('Passage 3')

    /* Advancing onto a proof disables Advance: focus lands on the scene heading. */
    const tag = q<HTMLElement>(app, '#scene-tag')
    next.focus()
    for (let i = 0; i < 8 && !tag.textContent?.startsWith('Calibration'); i += 1) {
      wait(500)
      next.click()
    }
    expect(next.disabled).toBe(true)
    expect(document.activeElement?.id).toBe('play-chapter-title')
  })
})
