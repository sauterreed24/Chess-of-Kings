import { Chess, SQUARES } from 'chess.js'
import type { MatchHistoryEntry, PieceSkinId } from '../types'
import { squareEdgeLabelHtml, squareVeinStyle } from '../chess/boardView'
import { carryKeyframes, carryMs, walkedPieces, type PieceAt } from '../chess/boardAnimation'
import { glyphForSkin } from '../chess/skins'
import { devWarn } from './devLog'
import { escapeHtml } from './htmlEscape'

export function buildReplayFens(entry: MatchHistoryEntry): string[] {
  const startFen = entry.replayStartFen ?? new Chess().fen()
  let root: Chess
  try {
    root = new Chess(startFen)
  } catch {
    root = new Chess()
  }
  const out = [root.fen()]
  for (const san of entry.replaySans ?? []) {
    try {
      root.move(san)
      out.push(root.fen())
    } catch {
      break
    }
  }
  return out
}

export function formatEchoTimeline(entry: MatchHistoryEntry, plyIndex: number): string {
  const moves = entry.replaySans ?? []
  if (!moves.length) return '<p class="ledger-empty">No echo timeline recorded yet.</p>'
  const rows = moves.map((san, i) => {
    const marker = san === entry.turningPointSan ? ' echo-turning' : ''
    const active = i === plyIndex ? ' echo-active' : ''
    return `<span class="echo-move${marker}${active}" style="font-size:0.7rem;padding:0.32rem 0.48rem">${i + 1}. ${escapeHtml(san)}</span>`
  }).join('')
  return `<div class="echo-line">${rows}</div>`
}

/** After a replay step is drawn: the pieces that changed square glide there. */
export function glideEchoStep(root: ParentNode, fromFen: string | undefined, toFen: string | undefined): void {
  if (!fromFen || !toFen || fromFen === toFen) return
  if (
    document.documentElement.classList.contains('force-reduced-motion') ||
    (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  ) return
  const before = new Chess(fromFen)
  const after = new Chess(toFen)
  const left: PieceAt[] = []
  const came: PieceAt[] = []
  for (const sq of SQUARES) {
    const [was, now] = [before.get(sq), after.get(sq)].map((p) => (p ? p.color + p.type : ''))
    if (was === now) continue
    if (was) left.push({ sq, sig: was })
    if (now) came.push({ sq, sig: now })
  }
  const cells = root.querySelectorAll<HTMLElement>('.echo-sq')
  for (const { from, to } of walkedPieces(left, came)) {
    const cell = cells[SQUARES.indexOf(to)]
    const piece = cell?.querySelector<HTMLElement>('.piece')
    if (!cell || !piece || typeof piece.animate !== 'function') continue
    cell.style.zIndex = '4'
    const dx = from.charCodeAt(0) - to.charCodeAt(0)
    const dy = Number(to[1]) - Number(from[1])
    piece.animate(carryKeyframes(dx, dy), { duration: carryMs(dx, dy), easing: 'linear' })
  }
}

export function renderEchoBoardFen(fen: string, skin: PieceSkinId): string {
  let c: Chess
  try {
    c = new Chess(fen)
  } catch {
    devWarn('renderEchoBoardFen: invalid FEN, using start position', fen)
    c = new Chess()
  }
  const board = c.board()
  let html = '<div class="echo-board">'
  for (let r = 7; r >= 0; r--) {
    for (let f = 0; f < 8; f++) {
      const dark = (r + f) % 2 === 0
      const square = board[7 - r]?.[f]
      const glyph = square
        ? `<span class="piece piece--${square.color}" aria-hidden="true">${glyphForSkin(skin, square.color, square.type)}</span>`
        : ''
      html += `<span class="echo-sq ${dark ? 'sq-dark' : 'sq-light'}" style="background-position:${squareVeinStyle(f, r)}">${squareEdgeLabelHtml(f, r + 1)}${glyph}</span>`
    }
  }
  html += '</div>'
  return html
}
