/**
 * Drag a piece to its square, with mouse, pen or finger. Tap-tap stays as it
 * was: a drag starts only after the pointer has travelled a few pixels, so a
 * press that stays put is still a click. The board owns the rules; this file
 * only follows the pointer.
 */
import type { Square } from 'chess.js'

export interface BoardDragHost {
  /** May this square's piece be picked up now? */
  canLift(sq: Square): boolean
  /** Pick it up: select it and show its targets. */
  lift(sq: Square): void
  /** Set it down on `sq` (null: off the board). True when that was a legal target. */
  drop(sq: Square | null): boolean
}

const START_PX = 7
/** A finger hides the square under it: carry the piece above the fingertip, larger. */
const TOUCH_LIFT = 0.85

export function attachBoardDrag(root: HTMLElement, host: BoardDragHost): void {
  let from: Square | null = null
  let pointer = -1
  let x0 = 0
  let y0 = 0
  let carried: HTMLElement | null = null
  let source: HTMLElement | null = null
  let over: HTMLElement | null = null

  const cellAt = (x: number, y: number): HTMLElement | null => {
    const cell = document.elementFromPoint?.(x, y)?.closest<HTMLElement>('.sq') ?? null
    return cell && root.contains(cell) ? cell : null
  }
  const mark = (cell: HTMLElement | null) => {
    if (cell === over) return
    if (over) over.style.filter = ''
    over = cell
    if (over) over.style.filter = 'brightness(1.3)'
  }
  const end = () => {
    mark(null)
    carried?.remove()
    source?.classList.remove('piece--fly-pending')
    carried = source = from = null
    pointer = -1
  }

  root.addEventListener('pointerdown', (e) => {
    if (carried) {
      end() /* a second finger is not a move */
      return
    }
    const sq = (e.target as Element | null)?.closest<HTMLElement>('.sq')?.dataset.square as Square | undefined
    if (!sq || e.button !== 0 || !e.isPrimary || !host.canLift(sq)) return
    from = sq
    pointer = e.pointerId
    x0 = e.clientX
    y0 = e.clientY
  })

  window.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== pointer) return
    if (!carried) {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) < START_PX) return
      if (!host.canLift(from)) return end()
      const cell = root.querySelector<HTMLElement>(`[data-square="${from}"]`)
      const piece = cell?.querySelector<HTMLElement>('.piece') ?? null
      if (!cell || !piece) return end()
      host.lift(from)
      const size = cell.getBoundingClientRect().width * (e.pointerType === 'touch' ? 1.5 : 1.1)
      carried = piece.cloneNode(true) as HTMLElement
      carried.classList.add('piece-fly')
      carried.style.width = carried.style.height = `${size}px`
      carried.dataset.skin = root.dataset.skin ?? ''
      document.body.appendChild(carried)
      source = piece
      source.classList.add('piece--fly-pending')
    }
    const lift = e.pointerType === 'touch' ? carried.offsetHeight * TOUCH_LIFT * 0.5 : 0
    carried.style.transform = `translate(${e.clientX}px, ${e.clientY - lift}px) translate(-50%, -50%)`
    mark(cellAt(e.clientX, e.clientY))
  })

  window.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer) return
    if (!carried) return end()
    const target = cellAt(e.clientX, e.clientY)
    end()
    host.drop((target?.dataset.square as Square | undefined) ?? null)
    /* The click that ends this drag is not a tap on the square under it. */
    const swallow = (click: Event) => {
      click.stopPropagation()
      click.preventDefault()
    }
    window.addEventListener('click', swallow, { capture: true, once: true })
    window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
  })
  window.addEventListener('pointercancel', (e) => {
    if (e.pointerId === pointer) end()
  })
}
