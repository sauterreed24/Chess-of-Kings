/**
 * The mating move lands before the verdict sheet covers the board
 * (playtest FLC-1). Drives the mounted app through a real Qxf7# against
 * Amara with board motion stubbed on (jsdom has no layout or WAAPI).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chess } from 'chess.js'
import { mountApp } from './mountApp'
import { loadSave } from './storage'

const FILES = 'abcdefgh'
let originalRect: typeof Element.prototype.getBoundingClientRect
let originalAnimate: typeof Element.prototype.animate | undefined

function seedAmaraBeforeMate() {
  const chess = new Chess()
  const history = [chess.fen()]
  for (const san of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']) {
    chess.move(san)
    history.push(chess.fen())
  }
  localStorage.setItem(
    'calculus-of-kings-progress-v3',
    JSON.stringify({
      version: 3,
      chapterIndex: 1,
      sceneIndex: 8,
      highestUnlockedChapter: 1,
      lastScreen: 'play',
      completedSceneIds: ['c1-before-amara'],
      completedPuzzleIds: [],
      unlockedDuelVariantIds: ['alexion-mentor'],
      cosmetics: { unlockedPieceSkins: ['classic-royal'], selectedPieceSkin: 'classic-royal' },
      matchHistory: [],
      ladder: { rating: 800, peak: 800, rated: 0 },
      inProgress: {
        mode: 'match',
        chapterIndex: 1,
        sceneIndex: 8,
        fen: chess.fen(),
        history,
        sanLog: chess.history(),
        sanQuality: chess.history().map(() => null),
        playerColor: 'w',
        calibrationMoves: 0,
        scriptedMoveIndex: 6,
        sceneTendencies: { flankPawnPushes: 0, earlyQueenMoves: 1, repeatedChecksWithoutGain: 0 },
      },
    }),
  )
}

function bootAtMate() {
  seedAmaraBeforeMate()
  const app = document.createElement('div')
  document.body.appendChild(app)
  mountApp(app)
  /* lastScreen 'play' reopens the board; no dialog may be left open behind it. */
  expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
  expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
  expect(app.querySelector<HTMLElement>('[data-square="h5"]')?.dataset.piece).toBe('wq')
  const overlay = app.querySelector<HTMLElement>('#reward-overlay')!
  const sheetOpen = () => !overlay.classList.contains('hidden')
  const mate = async () => {
    app.querySelector<HTMLButtonElement>('[data-square="h5"]')!.click()
    app.querySelector<HTMLButtonElement>('[data-square="f7"]')!.click()
    /* The batched repaint (rAF). */
    await vi.advanceTimersByTimeAsync(20)
  }
  return { app, overlay, sheetOpen, mate }
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
  vi.useFakeTimers()
  originalRect = Element.prototype.getBoundingClientRect
  originalAnimate = Element.prototype.animate
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    const sq = (this as HTMLElement).dataset?.square
    const x = sq ? FILES.indexOf(sq[0]!) * 40 : 0
    const y = sq ? (8 - Number(sq[1])) * 40 : 0
    return { width: 40, height: 40, left: x, top: y, right: x + 40, bottom: y + 40, x, y, toJSON() {} } as DOMRect
  }
  Element.prototype.animate = function (): Animation {
    return { onfinish: null, cancel() {}, finish() {} } as unknown as Animation
  }
})

afterEach(() => {
  Element.prototype.getBoundingClientRect = originalRect
  if (originalAnimate) Element.prototype.animate = originalAnimate
  else delete (Element.prototype as { animate?: unknown }).animate
  vi.useRealTimers()
})

describe('the mating move lands before the verdict sheet', () => {
  it('records the win at once, shows the mated board, then opens the sheet a beat later', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    /* Result is already recorded (a reload now still finds it). */
    expect(loadSave()?.matchHistory?.at(-1)?.outcome).toBe('win')
    expect(app.querySelector<HTMLElement>('[data-square="f7"]')?.dataset.piece).toBe('wq')
    /* The queen is still in flight: nothing may cover the board yet. */
    expect(document.querySelector('.piece-fly')).not.toBeNull()
    expect(sheetOpen()).toBe(false)
    await vi.advanceTimersByTimeAsync(500)
    expect(sheetOpen()).toBe(false)
    await vi.advanceTimersByTimeAsync(400)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    await vi.advanceTimersByTimeAsync(3000)
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
  })

  it('keeps the board in view during the beat: Advance is scrolled to only after the move lands', async () => {
    const { app, mate } = bootAtMate()
    const scroll = vi.fn()
    app.querySelector<HTMLButtonElement>('#btn-next')!.scrollIntoView = scroll
    await mate()
    await vi.advanceTimersByTimeAsync(400)
    expect(scroll).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(500)
    expect(scroll).toHaveBeenCalledTimes(1)
  })

  it('parks the waiting sheet when the player leaves during the beat; it opens, rewards and all, on return', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    app.querySelector<HTMLButtonElement>('#btn-title')!.click()
    /* Leaving a live board asks first; confirm it within the beat. */
    app.querySelector<HTMLButtonElement>('#confirm-overlay:not(.hidden) #btn-confirm-ok')?.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(false)
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
    await vi.advanceTimersByTimeAsync(3000)
    /* Not over the title screen. */
    expect(sheetOpen()).toBe(false)
    /* Back to the same board: the verdict and its rewards are still owed. */
    app.querySelector<HTMLButtonElement>('#btn-resume')!.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn[data-idx="1"]')!.click()
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    await vi.advanceTimersByTimeAsync(20)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(overlay.textContent).toContain('New files')
    expect(overlay.contains(document.activeElement)).toBe(true)
  })

  it('Reset during the beat still shows the rewards the win earned', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(200)
    app.querySelector<HTMLButtonElement>('#btn-reset')!.click()
    await vi.advanceTimersByTimeAsync(2000)
    /* The board is back at the start: the queen is home on d1. */
    expect(app.querySelector<HTMLElement>('[data-square="d1"]')?.dataset.piece).toBe('wq')
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(overlay.textContent).toContain('New files')
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
  })

  it('does not stack the sheet with a leave-board confirm opened during the beat; Stay then shows it', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    const confirm = app.querySelector<HTMLElement>('#confirm-overlay')!
    expect(confirm.classList.contains('hidden')).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    /* The confirm keeps the floor and the focus; the sheet waits behind it. */
    expect(confirm.classList.contains('hidden')).toBe(false)
    expect(sheetOpen()).toBe(false)
    expect(confirm.contains(document.activeElement)).toBe(true)
    app.querySelector<HTMLButtonElement>('#btn-confirm-cancel')!.click()
    await vi.advanceTimersByTimeAsync(500)
    expect(confirm.classList.contains('hidden')).toBe(true)
    expect(sheetOpen()).toBe(true)
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(overlay.contains(document.activeElement)).toBe(true)
  })

  it('keeps the waiting sheet when the keyboard help opens and closes during the beat', async () => {
    const { overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    const key = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
    key('?')
    expect(sheetOpen()).toBe(true) /* the help */
    await vi.advanceTimersByTimeAsync(150)
    key('?')
    expect(sheetOpen()).toBe(false)
    await vi.advanceTimersByTimeAsync(1500)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
  })

  it('an Advance press during the beat opens the recap at once instead of skipping it', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(300)
    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const progress = app.querySelector<HTMLElement>('#scene-progress')!.textContent
    expect(next.disabled).toBe(false)
    next.click()
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(app.querySelector<HTMLElement>('#scene-progress')!.textContent).toBe(progress)
    await vi.advanceTimersByTimeAsync(3000)
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
  })

  it('a double tap on Advance during the beat opens the sheet and leaves it open (UI-1)', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(300)
    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const progress = app.querySelector<HTMLElement>('#scene-progress')!.textContent
    next.click()
    expect(sheetOpen()).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    const advance = overlay.querySelector<HTMLButtonElement>('#btn-reward-close')!
    expect(advance.dataset.advance).toBe('1')
    expect(document.activeElement).toBe(advance)
    await vi.advanceTimersByTimeAsync(120)
    advance.click() /* the second tap (or Enter) lands on the sheet's own Advance */
    expect(sheetOpen()).toBe(true)
    expect(app.querySelector<HTMLElement>('#scene-progress')!.textContent).toBe(progress)
    await vi.advanceTimersByTimeAsync(400)
    advance.click() /* a deliberate press closes it and advances */
    expect(sheetOpen()).toBe(false)
    expect(app.querySelector<HTMLElement>('#scene-progress')!.textContent).not.toBe(progress)
  })

  it('Reset during the beat cancels the delayed scroll to Advance', async () => {
    const { app, mate } = bootAtMate()
    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const scroll = vi.fn()
    next.scrollIntoView = scroll
    await mate()
    await vi.advanceTimersByTimeAsync(200)
    app.querySelector<HTMLButtonElement>('#btn-reset')!.click()
    await vi.advanceTimersByTimeAsync(20)
    expect(next.disabled).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(scroll).not.toHaveBeenCalled()
  })
})
