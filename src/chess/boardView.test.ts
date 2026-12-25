import { describe, expect, it, beforeEach, vi } from 'vitest'
import { Chess } from 'chess.js'
import { BoardView, squareEdgeLabelHtml } from './boardView'
import type { BoardSelectionState } from './boardView'

describe('BoardView keyboard navigation', () => {
  it('moves focus with arrow keys in screen/DOM order', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
    })
    const chess = new Chess()
    view.draw(chess, null, { mode: 'free' })

    const e4 = root.querySelector<HTMLButtonElement>('[data-square="e4"]')
    const e5 = root.querySelector<HTMLButtonElement>('[data-square="e5"]')
    expect(e4 && e5).toBeTruthy()
    expect(e4!.tabIndex).toBe(0)
    expect(root.querySelectorAll('button.sq[tabindex="-1"]').length).toBe(63)
    e4!.focus()
    expect(document.activeElement).toBe(e4)

    e4!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    const e5Focused = document.activeElement === e5
    expect(e5Focused).toBe(true)
    expect(e5!.tabIndex).toBe(0)

    e5!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(e4)

    e4!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(document.activeElement?.getAttribute('data-square')).toBe('f4')

    root.remove()
  })

  it('Home and End jump to first and last squares in visual order', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
    })
    view.draw(new Chess(), null, { mode: 'free' })
    const e4 = root.querySelector<HTMLButtonElement>('[data-square="e4"]')!
    e4.focus()
    e4.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    expect(document.activeElement?.getAttribute('data-square')).toBe('a8')
    ;(document.activeElement as HTMLButtonElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
    )
    expect(document.activeElement?.getAttribute('data-square')).toBe('h1')
    root.remove()
  })

  it('a locked board can be read with the arrows but plays nothing', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const onMove = vi.fn()
    const view = new BoardView({ root, orientation: 'w', onMove })
    view.draw(new Chess())
    view.setInteraction(false)
    const at = (sq: string) => root.querySelector<HTMLButtonElement>(`[data-square="${sq}"]`)!
    at('e2').focus()
    at('e2').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(at('e1'))
    at('e2').click()
    expect(root.querySelector('.sq-legal, .sq-selected')).toBeNull()
    at('e4').click()
    expect(onMove).not.toHaveBeenCalled()
    root.remove()
  })

  it('announces selected pieces and legal targets', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
    })
    const chess = new Chess()
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })

    view.showLegalFrom(chess, 'e2')

    const e2 = root.querySelector<HTMLButtonElement>('[data-square="e2"]')!
    const e4 = root.querySelector<HTMLButtonElement>('[data-square="e4"]')!
    expect(e2.getAttribute('aria-pressed')).toBe('true')
    expect(e2.getAttribute('aria-label')).toContain('selected')
    expect(e4.getAttribute('aria-label')).toContain('legal move target')
    expect(e4.classList.contains('sq-legal-dot')).toBe(true)
    expect(e2.classList.contains('sq-legal-dot')).toBe(false)
    view.clearSelection()
    expect(e4.classList.contains('sq-legal-dot')).toBe(false)
    expect(e4.getAttribute('aria-label')).toBe('Square e4, empty')
    root.remove()
  })

  it('marks only the archive recommendation, then restores the full legal set', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
    })
    const chess = new Chess()
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })

    view.showLegalFrom(chess, 'd2', 'd4')

    const d2 = root.querySelector<HTMLButtonElement>('[data-square="d2"]')!
    const d3 = root.querySelector<HTMLButtonElement>('[data-square="d3"]')!
    const d4 = root.querySelector<HTMLButtonElement>('[data-square="d4"]')!
    expect(d2.getAttribute('aria-pressed')).toBe('true')
    expect(d2.getAttribute('aria-label')).toContain('1 legal target')
    expect(d4.classList.contains('sq-legal-dot')).toBe(true)
    expect(d3.classList.contains('sq-legal')).toBe(false)
    expect(root.querySelectorAll('.sq-legal').length).toBe(1)

    view.showLegalFrom(chess, 'd2', 'd5')
    expect(root.querySelector('.sq-legal')).toBeNull()

    view.draw(chess, null, { mode: 'free' })
    expect(root.querySelector('.sq-legal')).toBeNull()
    root.remove()
  })

  it('distinguishes last-move origin and destination for visual and screen-reader feedback', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
    })
    const chess = new Chess()
    const last = chess.move({ from: 'e2', to: 'e4' })!
    view.draw(chess, last, { mode: 'free' })

    const e2 = root.querySelector<HTMLButtonElement>('[data-square="e2"]')!
    const e4 = root.querySelector<HTMLButtonElement>('[data-square="e4"]')!
    expect(e2.classList.contains('sq-last')).toBe(true)
    expect(e2.classList.contains('sq-last-from')).toBe(true)
    expect(e2.getAttribute('aria-label')).toContain('last move origin')
    expect(e4.classList.contains('sq-last')).toBe(true)
    expect(e4.classList.contains('sq-last-to')).toBe(true)
    expect(e4.style.zIndex).toBe('5')
    expect(e2.style.zIndex).toBe('')
    expect(e4.getAttribute('aria-label')).toContain('last move destination')

    view.draw(new Chess(), null, { mode: 'free' })
    expect(root.querySelector('.sq-last')).toBeNull()
    expect(e2.getAttribute('aria-label')).not.toContain('last move origin')
    expect(e4.getAttribute('aria-label')).not.toContain('last move destination')
    expect(e4.style.zIndex).toBe('')
    root.remove()
  })

  it('reports quiet legal targets and clears selection state', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const states: BoardSelectionState[] = []
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
      onSelectionChange: (state) => states.push(state),
    })
    const chess = new Chess()
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })

    view.showLegalFrom(chess, 'e2')
    expect(states[states.length - 1]).toMatchObject({
      selected: 'e2',
      legalMoveCount: 2,
      captureCount: 0,
      quietMoveCount: 2,
      guardTarget: null,
    })

    view.clearSelection()
    expect(states[states.length - 1]).toMatchObject({
      selected: null,
      legalMoveCount: 0,
      captureCount: 0,
      quietMoveCount: 0,
      guardTarget: null,
    })
    root.remove()
  })

  it('reports capture targets in selection state', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const states: BoardSelectionState[] = []
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
      onSelectionChange: (state) => states.push(state),
    })
    const chess = new Chess('4k3/8/8/8/3n4/2B5/8/4K3 w - - 0 1')
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })

    view.showLegalFrom(chess, 'c3')

    const state = states[states.length - 1]
    expect(state).toMatchObject({ selected: 'c3', captureCount: 1 })
    expect(state?.legalMoveCount).toBeGreaterThan(state?.captureCount ?? 0)
    root.remove()
  })

  it('marks kingside castle as a castle destination, not a quiet move dot', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const states: BoardSelectionState[] = []
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
      onSelectionChange: (state) => states.push(state),
    })
    const chess = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1')
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })
    view.showLegalFrom(chess, 'e1')

    const g1 = root.querySelector<HTMLButtonElement>('[data-square="g1"]')!
    expect(g1.classList.contains('sq-legal-castle')).toBe(true)
    expect(g1.classList.contains('sq-legal-dot')).toBe(false)
    expect(g1.getAttribute('aria-label')).toContain('legal castle destination')
    expect(states[states.length - 1]?.castleSquares).toEqual(['g1'])
    root.remove()
  })

  it('reports pending move-guard confirmation targets', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const states: BoardSelectionState[] = []
    const moves: Array<{ from: string; to: string }> = []
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove(from, to) {
        moves.push({ from, to })
      },
      onSelectionChange: (state) => states.push(state),
    })
    view.setMoveGuard(true)
    view.draw(new Chess(), null, { mode: 'solo', soloColor: 'w' })

    root.querySelector<HTMLButtonElement>('[data-square="e2"]')!.click()
    root.querySelector<HTMLButtonElement>('[data-square="e4"]')!.click()

    expect(states[states.length - 1]).toMatchObject({
      selected: 'e2',
      guardTarget: 'e4',
      legalMoveCount: 2,
    })
    expect(moves).toEqual([])
    root.remove()
  })
})

describe('BoardView squares', () => {
  it('labels the edge squares, cuts each square from its own part of the stone, and rewrites only what a move changed', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
    })
    const chess = new Chess()
    view.draw(chess, null, { mode: 'free' })
    const cut = [...root.querySelectorAll<HTMLElement>('.sq')].map((sq) => sq.style.backgroundPosition)
    expect(new Set(cut).size).toBeGreaterThan(56)
    const a1File = root.querySelector('[data-square="a1"] .sq-label--file') as HTMLElement | null
    const a1Rank = root.querySelector('[data-square="a1"] .sq-label--rank') as HTMLElement | null
    expect(a1File?.textContent).toBe('a')
    expect(a1Rank?.textContent).toBe('1')
    expect(a1File?.style.fontSize).toBe('0.7rem')
    expect(a1Rank?.style.fontSize).toBe('0.7rem')
    expect(squareEdgeLabelHtml(0, 1)).toContain('sq-label--rank')
    expect(squareEdgeLabelHtml(0, 1)).toContain('sq-label--file')
    expect(squareEdgeLabelHtml(0, 1)).toContain('>a<')
    expect(squareEdgeLabelHtml(7, 8)).toBe('')
    const untouched = root.querySelector('[data-square="d2"] .piece')
    const last = chess.move({ from: 'e2', to: 'e4' })!
    view.draw(chess, last, { mode: 'free' })
    expect(root.querySelector('[data-square="d2"] .piece')).toBe(untouched)
    expect(root.querySelector('[data-square="e4"] .piece')).toBeTruthy()
    expect(root.querySelector('[data-square="e2"] .piece')).toBeNull()
    root.remove()
  })
})

describe('BoardView promotion picker keyboard', () => {
  /** Position with White to play b7-b8=?, sets up the promotion picker via clickSquare. */
  const PROMO_FEN = '4k3/1P6/8/8/8/8/8/4K3 w - - 0 1'

  beforeEach(() => {
    /* Some tests open a picker and don't activate a button; the panel
     * is appended to document.body, not the test root, so we must
     * sweep stragglers between tests. */
    document.querySelectorAll('.promo-panel, .promo-backdrop').forEach((el) => el.remove())
  })

  function openPicker(): {
    root: HTMLDivElement
    moves: Array<{ from: string; to: string; promo?: string }>
    panel: HTMLDivElement
  } {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const moves: Array<{ from: string; to: string; promo?: string }> = []
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove(from, to, promotion) {
        moves.push({ from, to, promo: promotion })
      },
    })
    const chess = new Chess(PROMO_FEN)
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })
    /* Click the b7 pawn, then click b8 to trigger the picker. */
    root.querySelector<HTMLButtonElement>('[data-square="b7"]')!.click()
    root.querySelector<HTMLButtonElement>('[data-square="b8"]')!.click()
    const panel = document.querySelector<HTMLDivElement>('.promo-panel')!
    return { root, moves, panel }
  }

  it('focuses the queen choice first and Enter activates it', () => {
    const { root, moves, panel } = openPicker()
    const buttons = panel.querySelectorAll<HTMLButtonElement>('.promo-btn')
    expect(buttons).toHaveLength(4)
    expect(document.activeElement).toBe(buttons[0])
    expect(buttons[0]!.getAttribute('aria-label')).toBe('Queen')
    buttons[0]!.click()
    expect(moves).toEqual([{ from: 'b7', to: 'b8', promo: 'q' }])
    expect(document.querySelector('.promo-panel')).toBeNull()
    root.remove()
  })

  it('invokes onMove with the selected promotion piece for every underpromotion option', () => {
    const expectations: Array<{ index: number; promo: string }> = [
      { index: 0, promo: 'q' },
      { index: 1, promo: 'r' },
      { index: 2, promo: 'b' },
      { index: 3, promo: 'n' },
    ]
    for (const { index, promo } of expectations) {
      const { root, moves, panel } = openPicker()
      const buttons = panel.querySelectorAll<HTMLButtonElement>('.promo-btn')
      buttons[index]!.click()
      expect(moves).toEqual([{ from: 'b7', to: 'b8', promo }])
      expect(document.querySelector('.promo-panel')).toBeNull()
      root.remove()
    }
  })

  it('ArrowRight cycles forward, ArrowLeft cycles backward, wrapping at the ends', () => {
    const { root, panel } = openPicker()
    const buttons = panel.querySelectorAll<HTMLButtonElement>('.promo-btn')
    const fire = (key: string) => {
      panel.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    }
    fire('ArrowRight')
    expect(document.activeElement).toBe(buttons[1])
    fire('ArrowRight')
    expect(document.activeElement).toBe(buttons[2])
    fire('ArrowRight')
    expect(document.activeElement).toBe(buttons[3])
    fire('ArrowRight')
    expect(document.activeElement).toBe(buttons[0])
    fire('ArrowLeft')
    expect(document.activeElement).toBe(buttons[3])
    root.remove()
  })

  it('Home jumps to first, End jumps to last', () => {
    const { root, panel } = openPicker()
    const buttons = panel.querySelectorAll<HTMLButtonElement>('.promo-btn')
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    expect(document.activeElement).toBe(buttons[3])
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    expect(document.activeElement).toBe(buttons[0])
    root.remove()
  })

  it('Escape dismisses the picker without invoking onMove, stops propagation, and restores focus + roving tabIndex to the pawn square', () => {
    const { root, moves, panel } = openPicker()
    const windowEsc = vi.fn()
    window.addEventListener('keydown', windowEsc)
    try {
      panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      expect(document.querySelector('.promo-panel')).toBeNull()
      expect(moves).toEqual([])
      expect(windowEsc).not.toHaveBeenCalled()
      const b7 = root.querySelector<HTMLButtonElement>('[data-square="b7"]')!
      const b8 = root.querySelector<HTMLButtonElement>('[data-square="b8"]')!
      expect(document.activeElement).toBe(b7)
      expect(b7.tabIndex).toBe(0)
      expect(b8.tabIndex).toBe(-1)
    } finally {
      window.removeEventListener('keydown', windowEsc)
      root.remove()
    }
  })

  it('Tab cycles forward, Shift+Tab cycles backward inside the panel (focus trap)', () => {
    const { root, panel } = openPicker()
    const buttons = panel.querySelectorAll<HTMLButtonElement>('.promo-btn')
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(document.activeElement).toBe(buttons[1])
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }))
    expect(document.activeElement).toBe(buttons[0])
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }))
    expect(document.activeElement).toBe(buttons[3])
    root.remove()
  })
})

describe('BoardView skin, en passant, and deselect regressions', () => {
  it('redraws all pieces when setSkin changes to a different skin', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({ root, orientation: 'w', onMove() {} })
    const chess = new Chess()
    view.setSkin('classic-royal')
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })
    const beforeHtml = root.querySelector('[data-square="e2"] .piece')?.outerHTML ?? ''

    view.setSkin('alexandrine-ornate')
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })
    const afterHtml = root.querySelector('[data-square="e2"] .piece')?.outerHTML ?? ''
    expect(afterHtml).not.toBe(beforeHtml)
    expect(afterHtml).toContain('url(#pc-aw-b)')
    root.remove()
  })

  it('marks en passant as a legal capture target and counts it as a capture', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const states: BoardSelectionState[] = []
    const view = new BoardView({
      root,
      orientation: 'w',
      onMove() {},
      onSelectionChange: (s) => states.push(s),
    })
    const chess = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })
    view.showLegalFrom(chess, 'e5')

    const d6 = root.querySelector<HTMLButtonElement>('[data-square="d6"]')!
    expect(d6.classList.contains('sq-legal-capture')).toBe(true)
    expect(d6.classList.contains('sq-legal-dot')).toBe(false)
    expect(d6.getAttribute('aria-label')).toContain('legal capture target')
    expect(states.at(-1)).toMatchObject({ selected: 'e5', captureCount: 1, quietMoveCount: 1 })
    root.remove()
  })

  it('deselects on second click of the same piece, and expands a narrowed hint on re-click', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({ root, orientation: 'w', onMove() {} })
    const chess = new Chess()
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })

    const e2 = root.querySelector<HTMLButtonElement>('[data-square="e2"]')!
    e2.click()
    expect(e2.classList.contains('sq-selected')).toBe(true)
    e2.click()
    expect(e2.classList.contains('sq-selected')).toBe(false)
    expect(root.querySelector('.sq-legal')).toBeNull()

    /* Narrowed hint: clicking the same piece widens back to all legal moves. */
    view.showLegalFrom(chess, 'e2', 'e4')
    expect(root.querySelectorAll('.sq-legal').length).toBe(1)
    e2.click()
    expect(root.querySelectorAll('.sq-legal').length).toBe(2)
    root.remove()
  })

  it('syncs roving tabindex and clears staged move guard when showLegalFrom is called', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const view = new BoardView({ root, orientation: 'w', onMove() {} })
    const chess = new Chess()
    view.setMoveGuard(true)
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })

    root.querySelector<HTMLButtonElement>('[data-square="e2"]')!.click()
    root.querySelector<HTMLButtonElement>('[data-square="e4"]')!.click()
    expect(root.querySelector('[data-square="e4"]')?.classList.contains('sq-guard')).toBe(true)

    /* Same origin square (e.g. pressing Hint while e2->e4 is guarded) must still clear .sq-guard. */
    view.showLegalFrom(chess, 'e2', 'e4')
    expect(root.querySelector('.sq-guard')).toBeNull()

    view.showLegalFrom(chess, 'g1', 'f3')
    expect(root.querySelector('.sq-guard')).toBeNull()
    const tabbable = [...root.querySelectorAll<HTMLButtonElement>('.sq')].filter((b) => b.tabIndex === 0)
    expect(tabbable.map((b) => b.dataset.square)).toEqual(['g1'])
    root.remove()
  })

  it('confirms a staged Move Guard target cleanly even after >1600ms pause', () => {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const moves: Array<[string, string]> = []
    const view = new BoardView({ root, orientation: 'w', onMove: (f, t) => moves.push([f, t]) })
    const chess = new Chess()
    view.setMoveGuard(true)
    view.draw(chess, null, { mode: 'solo', soloColor: 'w' })

    const nowSpy = vi.spyOn(performance, 'now')
    nowSpy.mockReturnValue(1000)
    root.querySelector<HTMLButtonElement>('[data-square="e2"]')!.click()
    const e4 = root.querySelector<HTMLButtonElement>('[data-square="e4"]')!
    e4.click()
    expect(e4.classList.contains('sq-guard')).toBe(true)
    expect(moves).toHaveLength(0)

    /* Screen-reader or mobile user takes 5 seconds before confirming. */
    nowSpy.mockReturnValue(6000)
    e4.click()
    expect(moves).toEqual([['e2', 'e4']])
    expect(root.querySelector('.sq-guard')).toBeNull()
    nowSpy.mockRestore()
    root.remove()
  })
})

describe('BoardView while the rival thinks', () => {
  function afterE4() {
    const root = document.createElement('div')
    document.body.appendChild(root)
    const moves: string[] = []
    const view = new BoardView({ root, orientation: 'w', onMove: (from, to) => moves.push(`${from}${to}`) })
    const chess = new Chess()
    const pick = { mode: 'solo' as const, soloColor: 'w' as const }
    view.draw(chess, chess.move('e4'), pick)
    view.setInteraction(false, true)
    const cell = (sq: string) => root.querySelector<HTMLElement>(`[data-square="${sq}"]`)!
    const reply = (san: string) => {
      view.draw(chess, chess.move(san), pick)
      view.setInteraction(true)
    }
    const targets = () => [...root.querySelectorAll<HTMLElement>('.sq-legal')].map((el) => el.dataset.square).sort()
    return { root, view, chess, moves, pick, cell, reply, targets }
  }

  it('a piece picked up early shows its targets the moment the reply is in, and one tap then moves it', () => {
    const { cell, reply, targets, moves } = afterE4()
    cell('g1').click()
    expect(cell('g1').classList.contains('sq-selected')).toBe(true)
    expect(cell('g1').getAttribute('aria-label')).toContain('picked up; its targets show after the reply')
    expect(targets()).toEqual([])
    cell('f3').click()
    expect(moves, 'nothing is played in the rival’s turn').toEqual([])
    cell('g1').click()
    reply('e5')
    expect(targets()).toEqual(['e2', 'f3', 'h3'])
    cell('f3').click()
    expect(moves).toEqual(['g1f3'])
  })

  it('puts it down again on a second tap, on another square, and when it is taken', () => {
    const { cell, reply, chess, view, pick, root } = afterE4()
    const up = () => root.querySelector<HTMLElement>('.sq-selected')?.dataset.square
    cell('g1').click()
    cell('g1').click()
    expect(up()).toBeUndefined()
    cell('g1').click()
    cell('e5').click()
    expect(up()).toBeUndefined()
    cell('e7').click()
    expect(up(), 'not a rival piece').toBeUndefined()
    reply('d5')
    view.draw(chess, chess.move('a3'), pick)
    view.setInteraction(false, true)
    cell('e4').click()
    expect(up()).toBe('e4')
    reply('dxe4')
    expect(up()).toBeUndefined()
  })

  it('a finished or paused board still takes nothing', () => {
    const { cell, view, root } = afterE4()
    cell('g1').click()
    view.setInteraction(false)
    expect(root.classList.contains('chess-grid--waiting')).toBe(false)
    expect(root.querySelector('.sq-selected')).toBeNull()
    cell('g1').click()
    expect(root.querySelector('.sq-selected')).toBeNull()
  })

  it('leaves keyboard focus where the player took it while the reply came in', () => {
    const { cell, reply, moves } = afterE4()
    cell('d2').click()
    cell('d4').focus()
    reply('e5')
    expect(document.activeElement).toBe(cell('d4'))
    cell('d4').click()
    expect(moves).toEqual(['d2d4'])
  })

  it('the second tap of a double tap on the move just played picks nothing up', () => {
    const { cell, root } = afterE4()
    cell('e4').click()
    expect(root.querySelector('.sq-selected')).toBeNull()
  })
})
