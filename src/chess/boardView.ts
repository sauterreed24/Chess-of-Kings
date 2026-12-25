import { attachBoardDrag } from './boardDrag'
import { Chess } from 'chess.js'
import type { Color, Move, PieceSymbol, Square } from 'chess.js'
import type { PieceSkinId } from '../types'
import { glyphForSkin } from './skins'
import { capturedSquareFor, carryKeyframes, carryMs, castlingRookMove, walkedPieces } from './boardAnimation'
import type { PieceAt } from './boardAnimation'

const FILES = 'abcdefgh'
/** Avoid allocating `[...FILES].reverse()` on every square-order walk. */
const FILES_REV = 'hgfedcba'

const PROMO_NAMES: Record<PieceSymbol, string> = {
  q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight', p: '', k: '',
}

/** Corner file/rank marks beat the 0.4rem CSS floor so phone marble still reads. */
export const SQ_LABEL_SIZE = '0.7rem'

export function squareEdgeLabelHtml(fileIndex: number, rank: number): string {
  const size = `font-size:${SQ_LABEL_SIZE}`
  let html = ''
  if (fileIndex === 0) {
    html += `<span class="sq-label sq-label--rank" aria-hidden="true" style="${size}">${rank}</span>`
  }
  if (rank === 1) {
    html += `<span class="sq-label sq-label--file" aria-hidden="true" style="${size}">${FILES[fileIndex] ?? ''}</span>`
  }
  return html
}

/** Each square is cut from a different part of the slab, so no two show the same veins. */
export function squareVeinStyle(file: number, rank: number): string {
  return `${(file * 37 + rank * 61) % 100}% ${(file * 53 + rank * 29) % 100}%`
}

const HIGHLIGHTS = [
  'sq-mine',
  'sq-selected',
  'sq-legal',
  'sq-legal-dot',
  'sq-legal-capture',
  'sq-legal-castle',
  'sq-last',
  'sq-last-from',
  'sq-last-to',
  'sq-check',
  'sq-guard',
] as const

export type BoardPickMode = 'off' | 'solo' | 'free'

export interface BoardSelectionState {
  selected: Square | null
  legalMoveCount: number
  captureCount: number
  quietMoveCount: number
  castleSquares: Square[]
  guardTarget: Square | null
}

export interface BoardViewOptions {
  root: HTMLElement
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => void
  onSelectionChange?: (state: BoardSelectionState) => void
  orientation: 'w' | 'b'
}

/** Lift of a selected piece; the carry starts from this size. */
const SELECTED_SCALE = 1.07

export class BoardView {
  private root: HTMLElement
  private onMove: BoardViewOptions['onMove']
  private onSelectionChange: BoardViewOptions['onSelectionChange']
  orientation: 'w' | 'b'
  private cells = new Map<Square, HTMLButtonElement>()
  private selected: Square | null = null
  private legalTargets = new Set<Square>()
  private captureTargets = new Set<Square>()
  private castleTargets = new Set<Square>()
  private hintNarrowed = false
  private checkSquare: Square | null = null
  private lastMove: Move | null = null
  private pendingChess: Chess | null = null
  private pickMode: BoardPickMode = 'off'
  private soloColor: 'w' | 'b' = 'w'
  private promoBackdrop: HTMLElement | null = null
  private promoPanel: HTMLElement | null = null
  private readonly onBoardKeyDown = (e: KeyboardEvent) => this.handleBoardKeyNav(e)
  private skin: PieceSkinId = 'classic-royal'
  private moveGuard = false
  private guardFrom: Square | null = null
  private guardTo: Square | null = null
  /** Struck pieces still fading on their square. */
  private fading: HTMLElement[] = []
  /** The rival is thinking: a piece may be picked up, not yet moved. */
  private waiting = false
  /** Picked up while waiting; its targets show the moment the turn comes back. */
  private ready: Square | null = null
  /** Squares pieces are walking back to (Take back): raised like a moved piece. */
  private walkedTo = new Set<Square>()
  private drawnAt = 0
  /** Highlight classes and spoken label last written per square: unchanged squares are not touched. */
  private lastLook = new Map<Square, string>()
  /** Skip rewriting unchanged squares (majority of cells on typical moves). */
  private lastPieceSig = new Map<Square, string>()
  private lastSelectionSig = ''
  /** A drag set its piece down here, this far (in squares) from the centre; the next draw settles it. */
  private carriedTo: { sq: Square; dx: number; dy: number; scale: number } | null = null
  /** performance.now() when the last move's carry and settle finish (0 = none). */
  private settleAt = 0

  constructor(opts: BoardViewOptions) {
    this.root = opts.root
    this.onMove = opts.onMove
    this.onSelectionChange = opts.onSelectionChange
    this.orientation = opts.orientation
    this.buildGrid()
    attachBoardDrag(this.root, {
      canLift: (sq) =>
        !!this.pendingChess &&
        !this.promoPanel &&
        (this.waiting
          ? this.isOwn(this.pendingChess.get(sq))
          : !this.locked() && this.canPickPiece(this.pendingChess.get(sq), this.pendingChess)),
      lift: (sq) => (this.waiting ? this.setReady(sq) : this.showLegalFrom(this.pendingChess!, sq)),
      drop: (sq, at) => {
        /* Still the rival's turn: it goes home and stays picked up. */
        if (this.ready) this.bringHome(this.ready, at.dx, at.dy, at.scale)
        if (!sq || !this.selected || !this.legalTargets.has(sq)) {
          /* Not a move: the piece glides back to where it stood. */
          if (this.selected) this.bringHome(this.selected, at.dx, at.dy, at.scale)
          return false
        }
        const target = this.offsetBetween(this.selected, sq)
        /* The piece is all but there: the next draw only settles it
           (unless the move still waits for the guard's second press). */
        this.carriedTo = { sq, dx: at.dx + target.dx, dy: at.dy + target.dy, scale: at.scale }
        this.clickSquare(sq)
        if (this.guardTo === sq) this.carriedTo = null
        return true
      },
    })
  }

  setOrientation(o: 'w' | 'b') {
    this.orientation = o
    this.flipSquareOrder()
    this.renderLabels()
  }

  setSkin(skin: PieceSkinId) {
    if (this.skin !== skin) {
      this.skin = skin
      this.lastPieceSig.clear()
    }
    this.root.setAttribute('data-skin', skin)
  }

  setMoveGuard(enabled: boolean) {
    this.moveGuard = enabled
    this.clearGuard()
  }

  private flipSquareOrder() {
    const frag = document.createDocumentFragment()
    for (const sq of this.squareOrder()) {
      const cell = this.cells.get(sq)
      if (cell) frag.appendChild(cell)
    }
    this.root.appendChild(frag)
  }

  private squareOrder(): Square[] {
    const out: Square[] = []
    const ranks = this.orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]
    const files = this.orientation === 'w' ? FILES : FILES_REV
    for (const r of ranks) {
      for (let fi = 0; fi < 8; fi++) {
        out.push(`${files[fi]}${r}` as Square)
      }
    }
    return out
  }

  private buildGrid() {
    this.root.innerHTML = ''
    this.lastPieceSig.clear()
    this.lastLook.clear()
    this.root.classList.add('board-wrap', 'chess-grid')
    this.cells.clear()
    for (const sq of this.squareOrder()) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'sq'
      btn.dataset.square = sq
      const file = sq.charCodeAt(0) - 97
      const rank = Number(sq[1]) - 1
      const light = (file + rank) % 2 !== 0
      btn.classList.add(light ? 'sq-light' : 'sq-dark')
      btn.tabIndex = -1
      btn.setAttribute('aria-label', `Square ${sq}`)
      btn.setAttribute('aria-pressed', 'false')
      btn.style.backgroundPosition = squareVeinStyle(file, rank)
      btn.addEventListener('click', () => this.clickSquare(sq as Square))
      this.cells.set(sq as Square, btn)
      this.root.appendChild(btn)
    }
    this.root.addEventListener('keydown', this.onBoardKeyDown)
    this.renderLabels()
    const order = this.squareOrder()
    const start = order.includes('e4') ? ('e4' as Square) : order[0]!
    this.applyRovingTabindex(start)
  }

  /** One square participates in the tab order (0); the rest are −1 (roving tabindex pattern). */
  private applyRovingTabindex(active: Square) {
    for (const [s, btn] of this.cells) {
      btn.tabIndex = s === active ? 0 : -1
    }
  }

  /** Screen-oriented navigation: DOM order matches visual rows (8×8). */
  private handleBoardKeyNav(e: KeyboardEvent) {
    /* A locked board can still be read square by square; only moves are off. */
    if (this.promoPanel) return
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(e.key)) return
    const target = e.target
    if (!(target instanceof HTMLElement) || !target.classList.contains('sq')) return
    const sq = target.dataset.square as Square | undefined
    if (!sq) return
    const order = this.squareOrder()
    const idx = order.indexOf(sq)
    if (idx < 0) return
    let next: number
    switch (e.key) {
      case 'ArrowUp':
        next = idx - 8
        break
      case 'ArrowDown':
        next = idx + 8
        break
      case 'ArrowLeft':
        if (idx % 8 === 0) return
        next = idx - 1
        break
      case 'ArrowRight':
        if (idx % 8 === 7) return
        next = idx + 1
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = 63
        break
      default:
        return
    }
    if (next < 0 || next >= 64) return
    e.preventDefault()
    e.stopPropagation()
    const nextSq = order[next]!
    this.applyRovingTabindex(nextSq)
    this.cells.get(nextSq)?.focus()
  }

  private renderLabels() {
    for (const btn of this.cells.values()) {
      btn.querySelectorAll('.sq-label').forEach((el) => el.remove())
    }
    const rankOrder = this.orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]
    const fileOrder = this.orientation === 'w' ? 'abcdefgh' : 'hgfedcba'
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${fileOrder[f]}${rankOrder[r]}` as Square
        const btn = this.cells.get(sq)
        if (!btn) continue
        if (f === 0) {
          const span = document.createElement('span')
          span.className = 'sq-label sq-label--rank'
          span.textContent = String(rankOrder[r])
          span.setAttribute('aria-hidden', 'true')
          span.style.fontSize = SQ_LABEL_SIZE
          btn.appendChild(span)
        }
        if (r === 7) {
          const span = document.createElement('span')
          span.className = 'sq-label sq-label--file'
          span.textContent = fileOrder[f]!
          span.setAttribute('aria-hidden', 'true')
          span.style.fontSize = SQ_LABEL_SIZE
          btn.appendChild(span)
        }
      }
    }
  }

  private canPickPiece(piece: { color: Color } | undefined, ch: Chess): boolean {
    if (!piece) return false
    if (this.pickMode === 'off') return false
    if (this.pickMode === 'free') return piece.color === ch.turn()
    return piece.color === this.soloColor && piece.color === ch.turn()
  }

  private isOwn(piece: { color: Color } | undefined): boolean {
    return this.pickMode === 'solo' && piece?.color === this.soloColor
  }

  private locked(): boolean {
    return this.root.classList.contains('chess-grid--locked')
  }

  private setReady(sq: Square | null) {
    if (this.ready === sq) return
    this.ready = sq
    this.updateHighlights()
  }

  private clickSquare(sq: Square) {
    const ch = this.pendingChess
    if (!ch || (this.locked() && !this.waiting)) return
    this.applyRovingTabindex(sq)
    if (this.waiting) {
      /* The second tap of a double tap on the square just moved to is not a pick-up. */
      if (this.lastMove?.to === sq && performance.now() - this.drawnAt < 400) return
      this.setReady(this.ready !== sq && this.isOwn(ch.get(sq)) ? sq : null)
      return
    }

    if (this.legalTargets.has(sq) && this.selected) {
      const from = this.selected
      if (this.moveGuard) {
        const isSameGuard = this.guardFrom === from && this.guardTo === sq
        if (isSameGuard) {
          this.clearGuard()
          this.tryPromoteAndMove(from, sq)
        } else {
          this.guardFrom = from
          this.guardTo = sq
          this.updateHighlights()
        }
      } else {
        this.tryPromoteAndMove(from, sq)
      }
      return
    }

    const piece = ch.get(sq)
    if (this.canPickPiece(piece, ch)) {
      if (this.selected === sq && !this.hintNarrowed) {
        this.clearSelection()
      } else {
        this.showLegalFrom(ch, sq)
      }
    } else {
      this.clearSelection()
    }
  }

  private tryPromoteAndMove(from: Square, to: Square) {
    const piece = this.pendingChess?.get(from)
    const isPromo =
      piece?.type === 'p' &&
      ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'))
    if (isPromo) {
      this.showPromotionPicker(from, to, piece.color)
    } else {
      this.onMove(from, to)
    }
  }

  /* ─── Promotion picker ─────────────────────────────────────────────── */
  private showPromotionPicker(from: Square, to: Square, color: Color) {
    this.dismissPromo()

    const returnFocus = this.cells.get(from) ?? null
    const backdrop = document.createElement('div')
    backdrop.className = 'promo-backdrop'
    backdrop.addEventListener('click', () => {
      this.dismissPromo()
      this.clearSelection()
      this.applyRovingTabindex(from)
      returnFocus?.focus()
    })
    document.body.appendChild(backdrop)
    this.promoBackdrop = backdrop

    const panel = document.createElement('div')
    panel.className = 'promo-panel'
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')
    panel.setAttribute('aria-label', 'Choose promotion piece')
    panel.dataset.color = color

    const pieces: PieceSymbol[] = ['q', 'r', 'b', 'n']
    const choiceButtons: HTMLButtonElement[] = []
    for (const p of pieces) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'promo-btn'
      btn.setAttribute('aria-label', PROMO_NAMES[p])
      btn.innerHTML = `<span class="piece piece--${color}" aria-hidden="true">${glyphForSkin(this.skin, color, p)}</span>`
      btn.addEventListener('click', () => {
        this.dismissPromo()
        this.onMove(from, to, p)
      })
      panel.appendChild(btn)
      choiceButtons.push(btn)
    }

    /* Keyboard: Esc dismisses, ArrowLeft/Right move focus between choices,
     * Home/End jump to first/last, Tab cycles within the panel. Enter and
     * Space activate the focused button via native behavior. */
    panel.addEventListener('keydown', (e) => {
      const idx = choiceButtons.indexOf(document.activeElement as HTMLButtonElement)
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        this.dismissPromo()
        this.clearSelection()
        this.applyRovingTabindex(from)
        returnFocus?.focus()
        return
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        const next = idx <= 0 ? choiceButtons.length - 1 : idx - 1
        choiceButtons[next]?.focus()
        return
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        const next = idx < 0 || idx === choiceButtons.length - 1 ? 0 : idx + 1
        choiceButtons[next]?.focus()
        return
      }
      if (e.key === 'Home') {
        e.preventDefault()
        choiceButtons[0]?.focus()
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        choiceButtons[choiceButtons.length - 1]?.focus()
        return
      }
      if (e.key === 'Tab') {
        if (choiceButtons.length === 0) return
        e.preventDefault()
        const dir = e.shiftKey ? -1 : 1
        const cur = idx < 0 ? 0 : idx
        const next = (cur + dir + choiceButtons.length) % choiceButtons.length
        choiceButtons[next]?.focus()
      }
    })

    document.body.appendChild(panel)
    this.promoPanel = panel
    /* Keep the picker fully on-screen. White promotes on the top rank, so the
     * default "open upward" placement can clip off the top of a phone; flip and
     * clamp as needed so every choice stays tappable. */
    this.placePromo = () => {
      const rect = this.cells.get(to)?.getBoundingClientRect()
      if (rect) this.placePromoPanel(panel, rect, color)
    }
    this.placePromo()
    /* The board moves when a phone is turned: the picker follows its square. */
    window.addEventListener('resize', this.onPromoResize)
    /* focus first button for keyboard nav */
    choiceButtons[0]?.focus()
  }

  private placePromo: (() => void) | null = null
  /* Two frames: the board is resized in the first (mobileBoardFit). */
  private readonly onPromoResize = () => requestAnimationFrame(() => requestAnimationFrame(() => this.placePromo?.()))

  /** Puts the promotion picker over its square, nudged so it never spills past the viewport edges. */
  private placePromoPanel(panel: HTMLElement, target: DOMRect, color: Color) {
    const margin = 8
    const vw = window.innerWidth
    const vh = window.innerHeight
    panel.style.setProperty('--py', `${color === 'w' ? target.top : target.bottom}px`)
    panel.style.setProperty('--dir', color === 'w' ? '-100%' : '0%')
    /* Not the bounding box: the picker is still growing into place. */
    const { offsetWidth: width, offsetHeight: height } = panel

    /* Horizontal: clamp the centre so the panel stays within the viewport. */
    const halfW = width / 2
    let cx = target.left + target.width / 2
    cx = Math.min(Math.max(cx, margin + halfW), vw - margin - halfW)
    panel.style.setProperty('--px', `${cx}px`)

    /* Vertical: prefer above for White / below for Black, but flip if it clips. */
    if (color === 'w' && target.top - height < margin) {
      panel.style.setProperty('--py', `${target.bottom}px`)
      panel.style.setProperty('--dir', '0%')
    } else if (color === 'b' && target.bottom + height > vh - margin) {
      panel.style.setProperty('--py', `${target.top}px`)
      panel.style.setProperty('--dir', '-100%')
    }

    /* Final guard: if it still overflows either edge, pin it inside. */
    const pr = panel.getBoundingClientRect()
    if (pr.top < margin) {
      panel.style.setProperty('--py', `${margin}px`)
      panel.style.setProperty('--dir', '0%')
    } else if (pr.bottom > vh - margin) {
      panel.style.setProperty('--py', `${vh - margin}px`)
      panel.style.setProperty('--dir', '-100%')
    }
  }

  private dismissPromo() {
    this.placePromo = null
    window.removeEventListener('resize', this.onPromoResize)
    this.promoBackdrop?.remove()
    this.promoBackdrop = null
    this.promoPanel?.remove()
    this.promoPanel = null
  }

  /* ─── Draw board ───────────────────────────────────────────────────── */
  private pieceSpanHtml(p: { color: Color; type: PieceSymbol }) {
    const glyph = glyphForSkin(this.skin, p.color, p.type)
    return `<span class="piece piece--${p.color}" aria-hidden="true">${glyph}</span>`
  }

  private squareAriaLabel(sq: Square, p: { color: Color; type: PieceSymbol } | null): string {
    if (!p) return `Square ${sq}, empty`
    const name =
      p.type === 'k'
        ? 'King'
        : p.type === 'p'
          ? 'Pawn'
          : PROMO_NAMES[p.type] || p.type
    const colorWord = p.color === 'w' ? 'White' : 'Black'
    return `${sq}, ${colorWord} ${name}`
  }

  draw(chess: Chess, last?: Move | null, pick?: { mode: BoardPickMode; soloColor?: 'w' | 'b' }) {
    this.pendingChess = chess
    if (pick) {
      this.pickMode = pick.mode
      if (pick.soloColor) this.soloColor = pick.soloColor
    }
    this.lastMove = last ?? null
    this.drawnAt = performance.now()

    for (const el of this.fading) el.remove()
    this.fading.length = 0
    this.dismissPromo()

    const animate = !this.stillness() && typeof this.root.animate === 'function'

    const left: PieceAt[] = []
    const came: PieceAt[] = []
    for (const [sq, btn] of this.cells) {
      const p = chess.get(sq)
      const sig = p ? `${p.color}${p.type}` : ''
      const was = this.lastPieceSig.get(sq)
      if (was === sig) continue
      if (was) left.push({ sq, sig: was })
      if (sig) came.push({ sq, sig })
      this.lastPieceSig.set(sq, sig)
      btn.querySelector(':scope > .piece')?.remove()
      if (p) btn.insertAdjacentHTML('afterbegin', this.pieceSpanHtml(p))
      btn.dataset.piece = sig
    }

    /* A new position (not the rival's reply), or the piece was taken: nothing is picked up. */
    if (this.ready && (!last || !this.isOwn(chess.get(this.ready)))) this.ready = null

    this.settleAt = 0
    const lean = document.documentElement.classList.contains('perf-lean')
    this.walkedTo.clear()
    if (animate && last) this.animateMove(last, lean)
    else if (animate) {
      /* Taken back: the pieces go home the way they came. */
      for (const { from, to } of walkedPieces(left, came)) {
        const { dx, dy } = this.offsetBetween(from, to)
        this.bringHome(to, dx, dy, 1, lean)
        this.walkedTo.add(to)
      }
    }
    this.carriedTo = null

    this.selected = null
    this.legalTargets.clear()
    this.captureTargets.clear()
    this.castleTargets.clear()
    this.hintNarrowed = false
    this.guardFrom = null
    this.guardTo = null
    this.updateHighlights()
  }

  /* ─── Motion ───────────────────────────────────────────────────────── */

  /** How far `from` lies from `to` on screen, in squares. */
  private offsetBetween(from: Square, to: Square): { dx: number; dy: number } {
    const side = this.orientation === 'w' ? 1 : -1
    return {
      dx: (from.charCodeAt(0) - to.charCodeAt(0)) * side,
      dy: (Number(to[1]) - Number(from[1])) * side,
    }
  }

  /** The struck piece fades under the mover; the mover (and a castling rook) glide home. */
  private animateMove(last: Move, lean: boolean) {
    const struck = lean ? null : capturedSquareFor(last)
    if (struck) this.fadeStruck(struck, last.color === 'w' ? 'b' : 'w', last.captured ?? 'p')

    const dropped = this.carriedTo?.sq === last.to ? this.carriedTo : null
    const start = dropped ?? {
      ...this.offsetBetween(last.from, last.to),
      scale: this.selected === last.from ? SELECTED_SCALE : 1,
    }
    this.bringHome(last.to, start.dx, start.dy, start.scale, lean)
    const rook = castlingRookMove(last)
    if (rook) {
      const { dx, dy } = this.offsetBetween(rook.from, rook.to)
      this.bringHome(rook.to, dx, dy, 1, lean)
    }
  }

  /** The player asked for no motion, in the system or in the game. */
  private stillness(): boolean {
    return (
      (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      document.documentElement.classList.contains('force-reduced-motion')
    )
  }

  /** Glides the piece on `sq` home from `dx`, `dy` squares away. */
  private bringHome(sq: Square, dx: number, dy: number, scale: number, lean = false) {
    const piece = this.cells.get(sq)?.querySelector<HTMLElement>(':scope > .piece')
    if (!piece || typeof piece.animate !== 'function' || this.stillness()) return
    const duration = carryMs(dx, dy, lean)
    piece.animate(carryKeyframes(dx, dy, scale), { duration, easing: 'linear' })
    this.settleAt = Math.max(this.settleAt, performance.now() + duration)
  }

  /** Milliseconds until the last move has visibly landed (0 when nothing is moving). */
  settleMs(): number {
    return Math.max(0, this.settleAt - performance.now())
  }

  private fadeStruck(sq: Square, color: Color, piece: PieceSymbol) {
    const cell = this.cells.get(sq)
    if (!cell) return
    const el = document.createElement('span')
    el.className = `piece piece--${color} piece-struck`
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML = glyphForSkin(this.skin, color, piece)
    cell.appendChild(el)
    this.fading.push(el)
    const done = () => {
      el.remove()
      this.fading = this.fading.filter((other) => other !== el)
    }
    el.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: 'none', opacity: 1, offset: 0.35 },
        { transform: 'scale(0.82)', opacity: 0 },
      ],
      { duration: 240, easing: 'ease-out', fill: 'forwards' },
    ).onfinish = done
  }

  /** Marks the move that led here without playing it again (stepping back through a game). */
  markLast(last: Move) {
    this.lastMove = last
    this.updateHighlights()
  }

  setCheckSquare(sq: Square | null) {
    if (this.checkSquare === sq) return
    this.checkSquare = sq
    this.updateHighlights()
  }

  /** `waiting`: locked only until the rival has replied, so a piece can be picked up already. */
  setInteraction(enabled: boolean, waiting = false) {
    this.root.classList.toggle('chess-grid--locked', !enabled)
    this.waiting = !enabled && waiting
    this.root.classList.toggle('chess-grid--waiting', this.waiting)
    if (this.waiting) return
    const sq = this.ready
    this.setReady(null)
    const ch = this.pendingChess
    /* Focus stays where the player has taken it meanwhile. */
    if (enabled && sq && ch && this.canPickPiece(ch.get(sq), ch)) this.showTargets(ch, sq)
  }

  showLegalFrom(chess: Chess, from: Square, onlyTo?: Square | null) {
    this.applyRovingTabindex(from)
    this.showTargets(chess, from, onlyTo)
    this.cells.get(from)?.focus()
  }

  private showTargets(chess: Chess, from: Square, onlyTo?: Square | null) {
    this.selected = from
    this.hintNarrowed = Boolean(onlyTo)
    this.guardFrom = null
    this.guardTo = null
    this.legalTargets.clear()
    this.captureTargets.clear()
    this.castleTargets.clear()
    for (const m of chess.moves({ square: from, verbose: true })) {
      if (onlyTo && m.to !== onlyTo) continue
      this.legalTargets.add(m.to)
      if (m.captured || m.flags.includes('c') || m.flags.includes('e')) this.captureTargets.add(m.to)
      if (m.flags.includes('k') || m.flags.includes('q')) this.castleTargets.add(m.to)
    }
    this.updateHighlights()
  }

  private updateHighlights() {
    const ch = this.pendingChess
    /* The piece in motion passes over its neighbours. */
    const rookTo = this.lastMove ? castlingRookMove(this.lastMove)?.to : undefined
    for (const [sq, btn] of this.cells) {
      const piece = ch?.get(sq) ?? null
      const on: Array<(typeof HIGHLIGHTS)[number]> = []
      let label = this.squareAriaLabel(sq, piece)
      /* Marked through the rival's turn too: only the lock says when it may move. */
      const mine = !!ch && (this.isOwn(piece ?? undefined) || this.canPickPiece(piece ?? undefined, ch))
      if (mine) on.push('sq-mine')
      if (this.lastMove?.from === sq) {
        on.push('sq-last', 'sq-last-from')
        label += ', last move origin'
      }
      if (this.lastMove?.to === sq) {
        on.push('sq-last', 'sq-last-to')
        label += ', last move destination'
      }
      if (this.checkSquare === sq) {
        on.push('sq-check')
        label += ', king in check'
      }
      if (this.selected === sq) {
        on.push('sq-selected')
        label += `, selected; ${this.legalTargets.size} legal target${this.legalTargets.size === 1 ? '' : 's'}`
      }
      if (this.ready === sq) {
        on.push('sq-selected')
        label += ', picked up; its targets show after the reply'
      }
      if (this.legalTargets.has(sq)) {
        on.push('sq-legal')
        if (this.castleTargets.has(sq)) {
          on.push('sq-legal-castle')
          label += ', legal castle destination'
        } else if (piece || this.captureTargets.has(sq)) {
          on.push('sq-legal-capture')
          label += ', legal capture target'
        } else {
          on.push('sq-legal-dot')
          label += ', legal move target'
        }
      }
      if (this.guardTo === sq && this.guardFrom && this.guardFrom === this.selected) {
        on.push('sq-guard')
        label += ', confirm move target; activate again to move'
      }
      const raised = this.lastMove?.to === sq || rookTo === sq || this.walkedTo.has(sq)
      const look = `${on.join(' ')}|${label}|${raised}`
      if (this.lastLook.get(sq) === look) continue
      this.lastLook.set(sq, look)
      for (const cls of HIGHLIGHTS) btn.classList.toggle(cls, on.includes(cls))
      /* Your own movable pieces are for dragging; the page scrolls from any other square. */
      btn.style.touchAction = mine ? 'pinch-zoom' : ''
      btn.style.zIndex = raised ? '5' : ''
      btn.setAttribute('aria-pressed', String(this.selected === sq || this.ready === sq))
      btn.setAttribute('aria-label', label)
    }
    this.emitSelectionChange()
  }

  private currentSelectionState(): BoardSelectionState {
    let captureCount = 0
    const ch = this.pendingChess
    for (const sq of this.legalTargets) {
      if (ch?.get(sq) || this.captureTargets.has(sq)) captureCount++
    }
    return {
      selected: this.selected,
      legalMoveCount: this.legalTargets.size,
      captureCount,
      quietMoveCount: Math.max(0, this.legalTargets.size - captureCount),
      castleSquares: [...this.castleTargets],
      guardTarget: this.guardFrom === this.selected ? this.guardTo : null,
    }
  }

  private emitSelectionChange() {
    if (!this.onSelectionChange) return
    const state = this.currentSelectionState()
    const sig = [
      state.selected ?? '',
      state.legalMoveCount,
      state.captureCount,
      state.quietMoveCount,
      state.castleSquares.join(','),
      state.guardTarget ?? '',
    ].join('|')
    if (sig === this.lastSelectionSig) return
    this.lastSelectionSig = sig
    this.onSelectionChange(state)
  }

  private clearGuard() {
    this.guardFrom = null
    this.guardTo = null
    this.updateHighlights()
  }

  hasSelection(): boolean {
    return this.selected !== null || this.ready !== null
  }

  clearSelection() {
    this.dismissPromo()
    this.carriedTo = null
    this.selected = null
    this.ready = null
    this.hintNarrowed = false
    this.legalTargets.clear()
    this.captureTargets.clear()
    this.castleTargets.clear()
    this.clearGuard()
  }
}
