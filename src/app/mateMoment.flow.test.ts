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

  it('Escape during the beat opens the sheet at once; the leave confirm does not open', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(100)
    expect(sheetOpen()).toBe(false)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(overlay.textContent).toContain('New files')
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(overlay.contains(document.activeElement)).toBe(true)
    await vi.advanceTimersByTimeAsync(3000)
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
  })

  it('a second or held Escape does not close the sheet the first Escape opened; a later one does', async () => {
    const { overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(100)
    const esc = (repeat = false) => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, repeat }))
    esc()
    expect(sheetOpen()).toBe(true)
    await vi.advanceTimersByTimeAsync(60)
    esc()
    esc(true)
    expect(sheetOpen()).toBe(true)
    await vi.advanceTimersByTimeAsync(400)
    esc(true)
    expect(sheetOpen()).toBe(true)
    esc()
    expect(sheetOpen()).toBe(false)
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(0)
  })

  it('Reset during the beat opens the sheet over the mated board; the board is not reset', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(200)
    app.querySelector<HTMLButtonElement>('#btn-reset')!.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    /* The mated board stays: the queen is still on f7, not home on d1. */
    expect(app.querySelector<HTMLElement>('[data-square="f7"]')?.dataset.piece).toBe('wq')
    expect(app.querySelector<HTMLElement>('[data-square="d1"]')?.dataset.piece).toBeFalsy()
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
  })

  it.each([
    ['Take back', '#btn-undo'],
    ['Run it back', '#btn-run-back'],
    ['Hint', '#btn-hint'],
    ['the skip-ahead link', '#btn-skip-ahead'],
    ['← Chapters', '#btn-vestibule'],
    ['Chapters', '#btn-chapters'],
    ['Duel', '#btn-duel'],
    ['a board square', '[data-square="e2"]'],
    /* A finished grid takes no pointer events: a real tap lands on the frame. */
    ['the board frame under a locked grid', '#board-stage .board-brass'],
  ])('%s during the beat opens the sheet over the same board and does nothing else', async (_name, sel) => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(150)
    const progress = app.querySelector<HTMLElement>('#scene-progress')!.textContent
    const target = app.querySelector<HTMLElement>(sel)!
    /* Take back and Hint are live after a loss (not after this win): model the live button. */
    target.removeAttribute('disabled')
    target.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    expect(app.querySelector<HTMLElement>('[data-square="f7"]')?.dataset.piece).toBe('wq')
    expect(app.querySelector<HTMLElement>('#scene-progress')!.textContent).toBe(progress)
    await vi.advanceTimersByTimeAsync(2000)
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
    expect(app.querySelector('#chess-root')!.querySelectorAll('.sq-selected, .sq-legal')).toHaveLength(0)
  })

  it('cannot leave by Title during the beat without seeing the sheet; the next press leaves', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    app.querySelector<HTMLButtonElement>('#btn-title')!.click()
    app.querySelector<HTMLButtonElement>('#confirm-overlay:not(.hidden) #btn-confirm-ok')?.click()
    await vi.advanceTimersByTimeAsync(0)
    /* Still on the board, the verdict over it. */
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    expect(overlay.textContent).toContain('New files')
    /* Seen; dismissed; Title now leaves, and nothing reopens over the title screen. */
    await vi.advanceTimersByTimeAsync(500)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(sheetOpen()).toBe(false)
    app.querySelector<HTMLButtonElement>('#btn-title')!.click()
    app.querySelector<HTMLButtonElement>('#confirm-overlay:not(.hidden) #btn-confirm-ok')?.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(false)
    await vi.advanceTimersByTimeAsync(3000)
    expect(sheetOpen()).toBe(false)
  })

  it('a duel started after the win opens no stale verdict sheet (review: Amara sheet over a duel)', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    app.querySelector<HTMLButtonElement>('#btn-title')!.click()
    await vi.advanceTimersByTimeAsync(500)
    expect(sheetOpen()).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    app.querySelector<HTMLButtonElement>('#btn-duel')!.click()
    app.querySelector<HTMLButtonElement>('#confirm-overlay:not(.hidden) #btn-confirm-ok')?.click()
    await vi.advanceTimersByTimeAsync(0)
    app.querySelector<HTMLButtonElement>('.duel-row')!.click()
    app.querySelector<HTMLButtonElement>('#btn-start-duel')!.click()
    app.querySelector<HTMLButtonElement>('#confirm-overlay:not(.hidden) #btn-confirm-ok')?.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    /* A move on the fresh board, then time for any late sheet. */
    app.querySelector<HTMLButtonElement>('[data-square="e2"]')!.click()
    app.querySelector<HTMLButtonElement>('[data-square="e4"]')!.click()
    await vi.advanceTimersByTimeAsync(3000)
    expect(sheetOpen()).toBe(false)
    expect(overlay.textContent).not.toContain('Victory over Amara')
  })

  it('Reset confirmed on a confirm the verdict landed behind shows the verdict, not a reset board', async () => {
    const { app, overlay, sheetOpen } = bootAtMate()
    app.querySelector<HTMLButtonElement>('[data-square="h5"]')!.click()
    app.querySelector<HTMLButtonElement>('#btn-reset')!.click()
    const confirm = app.querySelector<HTMLElement>('#confirm-overlay')!
    expect(confirm.classList.contains('hidden')).toBe(false)
    app.querySelector<HTMLButtonElement>('[data-square="f7"]')!.click()
    await vi.advanceTimersByTimeAsync(1000)
    expect(sheetOpen()).toBe(false)
    app.querySelector<HTMLButtonElement>('#btn-confirm-ok')!.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
    await vi.advanceTimersByTimeAsync(1000)
    expect(app.querySelector<HTMLElement>('[data-square="f7"]')?.dataset.piece).toBe('wq')
  })

  it('a sheet kept by a route that skipped the reveal (unload) opens once, over the same board, on the next input', async () => {
    const { app, overlay, sheetOpen, mate } = bootAtMate()
    await mate()
    await vi.advanceTimersByTimeAsync(100)
    window.dispatchEvent(new Event('beforeunload'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(sheetOpen()).toBe(false)
    app.querySelector<HTMLButtonElement>('#btn-reset')!.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('New files')
    expect(app.querySelector<HTMLElement>('[data-square="f7"]')?.dataset.piece).toBe('wq')
    await vi.advanceTimersByTimeAsync(3000)
    expect(overlay.querySelectorAll('.reward-sheet')).toHaveLength(1)
  })

  it('a verdict that lands while a leave-board confirm is open waits for it, never stacks; Stay then shows it', async () => {
    const { app, overlay, sheetOpen } = bootAtMate()
    /* The confirm opens first (the queen is picked up), then the mate lands behind it. */
    app.querySelector<HTMLButtonElement>('[data-square="h5"]')!.click()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    const confirm = app.querySelector<HTMLElement>('#confirm-overlay')!
    expect(confirm.classList.contains('hidden')).toBe(false)
    app.querySelector<HTMLButtonElement>('[data-square="f7"]')!.click()
    await vi.advanceTimersByTimeAsync(1000)
    expect(app.querySelector<HTMLElement>('[data-square="f7"]')?.dataset.piece).toBe('wq')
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

  it('Leave on a confirm the verdict landed behind shows the verdict on the board first', async () => {
    const { app, overlay, sheetOpen } = bootAtMate()
    app.querySelector<HTMLButtonElement>('[data-square="h5"]')!.click()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    app.querySelector<HTMLButtonElement>('[data-square="f7"]')!.click()
    await vi.advanceTimersByTimeAsync(1000)
    expect(sheetOpen()).toBe(false)
    app.querySelector<HTMLButtonElement>('#btn-confirm-ok')!.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    expect(sheetOpen()).toBe(true)
    expect(overlay.textContent).toContain('Victory over Amara')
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

  it('a Reset inside the beat (after the sheet it opened is dismissed) cancels the delayed scroll to Advance', async () => {
    const { app, mate } = bootAtMate()
    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const scroll = vi.fn()
    next.scrollIntoView = scroll
    const reset = app.querySelector<HTMLButtonElement>('#btn-reset')!
    await mate()
    await vi.advanceTimersByTimeAsync(20)
    reset.click() /* opens the sheet, consumed */
    await vi.advanceTimersByTimeAsync(420)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    reset.click()
    app.querySelector<HTMLButtonElement>('#confirm-overlay:not(.hidden) #btn-confirm-ok')?.click()
    await vi.advanceTimersByTimeAsync(20)
    expect(next.disabled).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(scroll).not.toHaveBeenCalled()
  })
})
