/**
 * How {@link BoardView} moves pieces. jsdom has no Web Animations API, so
 * `animate` is stubbed to record each call and finish on demand.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import type { Move } from 'chess.js'
import { BoardView } from './boardView'

interface Played {
  el: Element
  frames: Keyframe[]
  finish: () => void
}
let played: Played[] = []
let originalAnimate: typeof Element.prototype.animate | undefined

beforeEach(() => {
  played = []
  originalAnimate = Element.prototype.animate
  Element.prototype.animate = function (this: Element, frames: unknown): Animation {
    const anim = { onfinish: null as null | (() => void) }
    played.push({ el: this, frames: frames as Keyframe[], finish: () => anim.onfinish?.() })
    return anim as unknown as Animation
  }
})

afterEach(() => {
  if (originalAnimate) Element.prototype.animate = originalAnimate
  else delete (Element.prototype as { animate?: unknown }).animate
  document.documentElement.classList.remove('perf-lean', 'force-reduced-motion')
  document.body.innerHTML = ''
  // @ts-expect-error optional test shim
  delete window.matchMedia
})

function mount(fen?: string, orientation: 'w' | 'b' = 'w') {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const view = new BoardView({ root, orientation, onMove() {} })
  const chess = new Chess(fen)
  view.draw(chess, null, { mode: 'free' })
  const cell = (sq: string) => root.querySelector<HTMLElement>(`[data-square="${sq}"]`)!
  const play = (from: string, to: string) => {
    const move = chess.move({ from, to }) as Move
    view.draw(chess, move, { mode: 'free' })
    return move
  }
  return { view, root, chess, cell, play }
}
const start = (p: Played) => (p.frames[0]!.transform as string).split(' scale')[0]

describe('BoardView motion', () => {
  it('moves the real piece from its old square: no stand-in, nothing hidden, nothing to swap back', () => {
    const { root, cell, play } = mount()
    play('e2', 'e4')
    expect(played).toHaveLength(1)
    expect(played[0]!.el).toBe(cell('e4').querySelector('.piece'))
    expect(start(played[0]!)).toBe('translate(0.00%, 200.00%)')
    expect(root.querySelectorAll('.piece')).toHaveLength(32)
    expect(document.querySelector('.piece-fly, .piece--away')).toBeNull()
  })

  it('comes from the right side when Black sits at the bottom', () => {
    const { play } = mount(undefined, 'b')
    play('b1', 'c3')
    expect(start(played[0]!)).toBe('translate(100.00%, -200.00%)')
  })

  it('measures nothing: reading the layout here cost a phone a frame', () => {
    const { play } = mount()
    const original = Element.prototype.getBoundingClientRect
    let reads = 0
    Element.prototype.getBoundingClientRect = function () {
      reads++
      return original.call(this)
    }
    play('e2', 'e4')
    Element.prototype.getBoundingClientRect = original
    expect(reads).toBe(0)
  })

  it('leaves from the lifted size when the piece was selected', () => {
    const { view, chess, play } = mount()
    view.showLegalFrom(chess, 'e2')
    play('e2', 'e4')
    expect(played[0]!.frames[0]!.transform).toContain('scale(1.0700)')
  })

  it('fades the struck piece under the mover, then removes it', () => {
    const { cell, play } = mount('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1')
    play('e4', 'd5')
    const struck = cell('d5').querySelector('.piece-struck')!
    expect(struck.classList.contains('piece--b')).toBe(true)
    played.find((p) => p.el === struck)!.finish()
    expect(cell('d5').querySelectorAll('.piece')).toHaveLength(1)
  })

  it('fades an en-passant pawn on its own square, not the destination', () => {
    const { cell, play } = mount('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')
    expect(play('e5', 'd6').flags).toContain('e')
    expect(cell('d5').querySelector('.piece-struck')).not.toBeNull()
    expect(cell('d6').querySelector('.piece-struck')).toBeNull()
  })

  it('carries both king and rook when castling, both above their neighbours', () => {
    const { cell, play } = mount('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    play('e1', 'g1')
    expect(played.map((p) => p.el)).toEqual([cell('g1').querySelector('.piece'), cell('f1').querySelector('.piece')])
    expect(start(played[0]!)).toBe('translate(-200.00%, 0.00%)')
    expect(start(played[1]!)).toBe('translate(200.00%, 0.00%)')
    expect([cell('g1').style.zIndex, cell('f1').style.zIndex]).toEqual(['5', '5'])
  })

  it('drops the fade on slow devices but still carries the mover', () => {
    document.documentElement.classList.add('perf-lean')
    const { root, play } = mount('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1')
    play('e4', 'd5')
    expect(root.querySelector('.piece-struck')).toBeNull()
    expect(played).toHaveLength(1)
  })

  it('does not animate under the system or the in-app reduced-motion setting', () => {
    const { view, play } = mount()
    document.documentElement.classList.add('force-reduced-motion')
    play('e2', 'e4')
    document.documentElement.classList.remove('force-reduced-motion')
    // @ts-expect-error optional test shim
    window.matchMedia = () => ({ matches: true })
    play('e7', 'e5')
    expect(played).toHaveLength(0)
    expect(view.settleMs()).toBe(0)
  })

  it('Take back walks both pieces home and simply returns the one that was struck', () => {
    const { view, chess, cell, play, root } = mount('4k3/8/2n5/4p3/8/5N2/8/4K3 w - - 0 1')
    play('f3', 'e5')
    play('c6', 'e5')
    played = []
    chess.undo()
    chess.undo()
    view.draw(chess, null, { mode: 'free' })
    expect(played.map((p) => [p.el === cell('c6').querySelector('.piece'), start(p)])).toEqual([
      [true, 'translate(200.00%, 100.00%)'],
    ])
    expect(cell('c6').style.zIndex).toBe('5')
    expect(root.querySelectorAll('.piece')).toHaveLength(5)
    play('f3', 'g5')
    expect(cell('c6').style.zIndex).toBe('')
  })

  it('sets up a new position without motion', () => {
    const { view } = mount()
    view.draw(new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), null, { mode: 'free' })
    expect(played).toHaveLength(0)
  })

  it('puts a dragged piece back without motion under reduced motion', () => {
    const { view, cell } = mount()
    const lift = view as unknown as { bringHome(sq: string, dx: number, dy: number, scale: number): void }
    document.documentElement.classList.add('force-reduced-motion')
    lift.bringHome('d2', 1, -3, 1.5)
    expect(played).toHaveLength(0)
    document.documentElement.classList.remove('force-reduced-motion')
    lift.bringHome('d2', 1, -3, 1.5)
    expect(played[0]!.el).toBe(cell('d2').querySelector('.piece'))
  })

  it('reports how long until the move has landed, and 0 after a plain redraw', () => {
    const { view, chess, play } = mount()
    expect(view.settleMs()).toBe(0)
    play('e2', 'e4')
    expect(view.settleMs()).toBeGreaterThan(150)
    expect(view.settleMs()).toBeLessThanOrEqual(300)
    view.draw(chess, null, { mode: 'free' })
    expect(view.settleMs()).toBe(0)
  })

  it('leaves no struck piece behind when the next move comes early', () => {
    const { root, play } = mount('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1')
    play('e4', 'd5')
    play('e8', 'd7')
    expect(root.querySelector('.piece-struck')).toBeNull()
    expect(root.querySelectorAll('.piece')).toHaveLength(3)
  })
})
