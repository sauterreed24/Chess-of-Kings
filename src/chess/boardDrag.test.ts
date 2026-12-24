import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chess } from 'chess.js'
import { BoardView } from './boardView'

const FILES = 'abcdefgh'
/** Centre of a square on a 40 px White-side board. */
const at = (sq: string) => ({ clientX: FILES.indexOf(sq[0]!) * 40 + 20, clientY: (8 - Number(sq[1])) * 40 + 20 })

function setup(fen?: string) {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const onMove = vi.fn()
  const view = new BoardView({ root, orientation: 'w', onMove })
  const chess = new Chess(fen)
  view.draw(chess, null, { mode: 'solo', soloColor: 'w' })
  const cell = (sq: string) => root.querySelector<HTMLButtonElement>(`[data-square="${sq}"]`)!
  const fire = (type: string, sq: string, extra: PointerEventInit = {}) => {
    const e = new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, isPrimary: true, pointerType: 'mouse', ...at(sq), ...extra })
    ;(type === 'pointerdown' ? cell(sq).querySelector('.piece') ?? cell(sq) : window).dispatchEvent(e)
  }
  return { root, view, chess, onMove, cell, fire }
}
const carried = () => document.querySelector<HTMLElement>('body > .piece-fly')

beforeEach(() => {
  document.body.innerHTML = ''
  ;(document as { elementFromPoint: unknown }).elementFromPoint = (x: number, y: number) => {
    const file = FILES[Math.floor(x / 40)]
    const rank = 8 - Math.floor(y / 40)
    return document.querySelector(`[data-square="${file}${rank}"]`)
  }
})
/** The drag's own click has been and gone. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0))
afterEach(async () => {
  await nextTask()
  delete (document as { elementFromPoint?: unknown }).elementFromPoint
})

describe('dragging a piece', () => {
  it('lifts it, shows its targets, and plays the square it is dropped on', () => {
    const { fire, cell, onMove } = setup()
    fire('pointerdown', 'e2')
    fire('pointermove', 'e3')
    expect(cell('e2').classList.contains('sq-selected')).toBe(true)
    expect(cell('e4').classList.contains('sq-legal')).toBe(true)
    expect(carried()).not.toBeNull()
    expect(cell('e2').querySelector('.piece--away')).not.toBeNull()
    fire('pointermove', 'e4')
    fire('pointerup', 'e4')
    expect(onMove).toHaveBeenCalledExactlyOnceWith('e2', 'e4')
    expect(carried()).toBeNull()
  })

  it('leaves a press that hardly moves to the tap', () => {
    const { fire, cell, onMove } = setup()
    fire('pointerdown', 'e2')
    fire('pointermove', 'e2', { clientX: at('e2').clientX + 4 })
    expect(carried()).toBeNull()
    fire('pointerup', 'e2')
    cell('e2').click()
    expect(cell('e2').classList.contains('sq-selected')).toBe(true)
    expect(onMove).not.toHaveBeenCalled()
  })

  it('puts the piece back, still selected, when dropped on a square it cannot reach', () => {
    const { fire, cell, onMove } = setup()
    fire('pointerdown', 'e2')
    fire('pointermove', 'h5')
    fire('pointerup', 'h5')
    expect(onMove).not.toHaveBeenCalled()
    expect(carried()).toBeNull()
    expect(cell('e2').querySelector('.piece--away')).toBeNull()
    expect(cell('e2').classList.contains('sq-selected')).toBe(true)
  })

  it('never lifts the rival’s piece, an empty square, or anything on a locked board', () => {
    const { fire, view } = setup()
    for (const sq of ['e7', 'e4']) {
      fire('pointerdown', sq)
      fire('pointermove', 'e5')
      expect(carried()).toBeNull()
      fire('pointerup', 'e5')
    }
    view.setInteraction(false)
    fire('pointerdown', 'e2')
    fire('pointermove', 'e4')
    expect(carried()).toBeNull()
  })

  it('a cancelled pointer or a second finger drops nothing', () => {
    const { fire, onMove } = setup()
    fire('pointerdown', 'e2')
    fire('pointermove', 'e4')
    fire('pointercancel', 'e4')
    expect(carried()).toBeNull()
    fire('pointerup', 'e4')
    fire('pointerdown', 'e2')
    fire('pointermove', 'e4')
    fire('pointerdown', 'd2', { pointerId: 2, isPrimary: false })
    fire('pointerup', 'e4')
    expect(carried()).toBeNull()
    expect(onMove).not.toHaveBeenCalled()
  })

  it('does not take the click that ends the drag for a tap', async () => {
    const { fire, cell } = setup()
    fire('pointerdown', 'e2')
    fire('pointermove', 'd1')
    fire('pointerup', 'd1')
    cell('d1').click()
    expect(cell('d1').classList.contains('sq-selected')).toBe(false)
    expect(cell('e2').classList.contains('sq-selected')).toBe(true)
    /* The next tap counts again. */
    await nextTask()
    cell('d1').click()
    expect(cell('d1').classList.contains('sq-selected')).toBe(true)
  })

  it('still asks which piece a dragged pawn becomes', async () => {
    const { fire, onMove } = setup('7k/P7/8/8/8/8/8/K7 w - - 0 1')
    fire('pointerdown', 'a7')
    fire('pointermove', 'a8')
    fire('pointerup', 'a8')
    expect(onMove).not.toHaveBeenCalled()
    await nextTask()
    document.querySelector<HTMLButtonElement>('.promo-btn[aria-label="Knight"]')!.click()
    expect(onMove).toHaveBeenCalledExactlyOnceWith('a7', 'a8', 'n')
  })

  it('still asks for the second press under Move Guard', () => {
    const { fire, cell, onMove, view } = setup()
    view.setMoveGuard(true)
    fire('pointerdown', 'e2')
    fire('pointermove', 'e4')
    fire('pointerup', 'e4')
    expect(onMove).not.toHaveBeenCalled()
    expect(cell('e4').classList.contains('sq-guard')).toBe(true)
  })

  it('only the pieces you may move hold the page still under a finger', () => {
    const { cell } = setup()
    expect(cell('e2').style.touchAction).toBe('pinch-zoom')
    expect(cell('e7').style.touchAction).toBe('')
    expect(cell('e4').style.touchAction).toBe('')
  })

  it('glides the rest of the way from where it was let go, or back home from a bad square', () => {
    const calls: Array<{ sq?: string; from: string }> = []
    const original = Element.prototype.animate
    Element.prototype.animate = function (this: Element, frames: unknown) {
      const from = (frames as Keyframe[])[0]!.transform as string
      calls.push({ sq: this.closest<HTMLElement>('.sq')?.dataset.square, from })
      return {} as Animation
    }
    const { fire, view, chess, onMove } = setup()
    const board = document.querySelector<HTMLElement>('[data-square="e2"]')!
    board.getBoundingClientRect = () => ({ left: 160, top: 240, width: 40, height: 40 }) as DOMRect
    onMove.mockImplementation((from: string, to: string) => {
      view.draw(chess, chess.move({ from, to }), { mode: 'solo', soloColor: 'w' })
    })
    fire('pointerdown', 'e2')
    fire('pointermove', 'h5')
    fire('pointerup', 'h5')
    expect(calls).toEqual([{ sq: 'e2', from: 'translate(300.00%, -300.00%) scale(1.1000)' }])
    calls.length = 0
    fire('pointerdown', 'e2')
    fire('pointermove', 'e4')
    fire('pointerup', 'e4', { clientX: at('e4').clientX + 10 })
    Element.prototype.animate = original
    /* A quarter of a square to the right of the centre of e4, not two squares away. */
    expect(calls).toEqual([{ sq: 'e4', from: 'translate(25.00%, 0.00%) scale(1.1000)' }])
  })

  it('a drag begun while the rival thinks can end as a move once the reply is in', () => {
    const { fire, view, chess, onMove, cell } = setup()
    const pick = { mode: 'solo' as const, soloColor: 'w' as const }
    view.draw(chess, chess.move('e4'), pick)
    view.setInteraction(false, true)
    fire('pointerdown', 'g1')
    fire('pointermove', 'f3')
    expect(carried()).not.toBeNull()
    view.draw(chess, chess.move('e5'), pick)
    view.setInteraction(true)
    expect(cell('f3').classList.contains('sq-legal')).toBe(true)
    fire('pointermove', 'f3')
    fire('pointerup', 'f3')
    expect(onMove).toHaveBeenCalledExactlyOnceWith('g1', 'f3')
  })

  it('a drag let go while the rival still thinks plays nothing and stays picked up', () => {
    const { fire, view, chess, onMove, cell } = setup()
    view.draw(chess, chess.move('e4'), { mode: 'solo', soloColor: 'w' })
    view.setInteraction(false, true)
    fire('pointerdown', 'g1')
    fire('pointermove', 'f3')
    fire('pointerup', 'f3')
    expect(onMove).not.toHaveBeenCalled()
    expect(carried()).toBeNull()
    expect(cell('g1').classList.contains('sq-selected')).toBe(true)
    expect(cell('g1').querySelector('.piece--away')).toBeNull()
  })
})
