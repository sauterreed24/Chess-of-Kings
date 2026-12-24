import type { Color, PieceSymbol } from 'chess.js'
import type { PieceSkinId } from '../types'

/**
 * The Staunton set, drawn as turned parts.
 *
 * Each piece is a stack of lathe sections (foot, stem, collar, head) sharing
 * one side-lit gradient, so it reads as a solid object. All colour lives here:
 * a glyph is a constant string, the same on the board, in flight, in the
 * captured rows and in previews. The gradients sit once in the page
 * ({@link pieceDefs}), and nothing uses an SVG filter, so a board of thirty-two
 * is cheap to paint on a phone.
 */

export const PIECE_SKIN_LABEL: Record<PieceSkinId, string> = {
  'classic-royal': 'Classic Royal',
  'high-contrast': 'High Contrast Tournament',
  'alexandrine-ornate': 'Alexandrine Ornate',
  'obsidian-neon': 'Obsidian Neon',
}

export interface PieceTone {
  /** Side-lit body, left to right: edge, highlight, body, shade, deep, rim. */
  body: readonly [string, string, string, string, string, string]
  /** Collars, finials and crosses: edge, highlight, body, deep. */
  trim: readonly [string, string, string, string]
  /** Fine lines between the turned parts. */
  line: string
  /** Silhouette outline, and the eye and cleft. */
  outline: string
  /** Light ring outside the outline: keeps a dark piece clear of a dark square. */
  halo: string
  /** Opacity of the polished highlight. */
  shine: number
}

const GOLD = ['#8a5a1c', '#fff0bd', '#dba94a', '#74481a'] as const

export const PIECE_TONES: Record<PieceSkinId, Record<Color, PieceTone>> = {
  'classic-royal': {
    w: {
      body: ['#dcc394', '#fffdf4', '#f6e8c8', '#dcc394', '#9a7646', '#e9d3a6'],
      trim: GOLD, line: '#8a6a3c', outline: '#2b1d0c', halo: '', shine: 0.85,
    },
    b: {
      body: ['#162132', '#6f86a6', '#2c3b52', '#162132', '#05080f', '#43587a'],
      trim: GOLD, line: '#050910', outline: '#04070c', halo: '#e9d3a0', shine: 0.42,
    },
  },
  'high-contrast': {
    w: {
      body: ['#fff', '#fff', '#fff', '#fff', '#fff', '#fff'],
      trim: ['#fff', '#fff', '#fff', '#fff'], line: '#000', outline: '#000', halo: '', shine: 0,
    },
    b: {
      body: ['#000', '#000', '#000', '#000', '#000', '#000'],
      trim: ['#000', '#000', '#000', '#000'], line: '#fff', outline: '#000', halo: '#fff', shine: 0,
    },
  },
  'alexandrine-ornate': {
    w: {
      body: ['#c99a3d', '#fffbe6', '#f3d68c', '#d3a548', '#7c5315', '#f0cf80'],
      trim: ['#0d3154', '#8fc4ea', '#2f74a8', '#0a2440'], line: '#7c5315', outline: '#3a2607', halo: '', shine: 0.9,
    },
    b: {
      body: ['#0f3a5f', '#84bde6', '#1f5f92', '#0f3a5f', '#041424', '#3a7cae'],
      trim: GOLD, line: '#041424', outline: '#020b15', halo: '#f0cf80', shine: 0.55,
    },
  },
  'obsidian-neon': {
    w: {
      body: ['#0b1a1f', '#3b7a78', '#10262b', '#0a161b', '#03080a', '#1f5552'],
      trim: ['#00705a', '#d2fff5', '#00ffcc', '#005e4c'], line: '#0f8f78', outline: '#02070a', halo: '#00ffcc', shine: 0.5,
    },
    b: {
      body: ['#1d0b17', '#7f3a62', '#2b1022', '#190913', '#080306', '#5a1f42'],
      trim: ['#7a003e', '#ffd6ea', '#ff2d95', '#66002f'], line: '#a01a5e', outline: '#080206', halo: '#ff2d95', shine: 0.5,
    },
  },
}

const CX = 22.5
const n2 = (v: number): number => Number(v.toFixed(2))

/**
 * One turned section: an elliptical top edge of radius `r1`, a curved side
 * (`c1`, `c2` are the radii a third and two thirds of the way down) and an
 * elliptical bottom edge of radius `r2`, seen from slightly above.
 */
function turned(y1: number, r1: number, y2: number, r2: number, c1: number, c2: number): string {
  const h = y2 - y1
  const ya = n2(y1 + h * 0.36)
  const yb = n2(y1 + h * 0.66)
  return (
    `M${n2(CX - r1)} ${n2(y1)}A${n2(r1)} ${n2(r1 * 0.13)} 0 0 1 ${n2(CX + r1)} ${n2(y1)}` +
    `C${n2(CX + c1)} ${ya} ${n2(CX + c2)} ${yb} ${n2(CX + r2)} ${n2(y2)}` +
    `A${n2(r2)} ${n2(r2 * 0.13)} 0 0 1 ${n2(CX - r2)} ${n2(y2)}` +
    `C${n2(CX - c2)} ${yb} ${n2(CX - c1)} ${ya} ${n2(CX - r1)} ${n2(y1)}Z`
  )
}

const ring = (y: number, r: number, h: number): string =>
  turned(y - h / 2, r - 0.5, y + h / 2, r - 0.5, r + 0.5, r + 0.5)

const ball = (cy: number, r: number, cx = CX): string =>
  `M${n2(cx - r)} ${cy}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`

const foot = (r: number): string[] => [
  turned(35.8, r - 1.5, 39.2, r, r - 0.1, r + 0.35),
  turned(33.6, r - 3.2, 36, r - 1.6, r - 1.2, r - 1),
]

interface PieceArt {
  /** Foot radius: sizes the shadow on the square. */
  r: number
  /** Sections from the foot up. A `*` prefix marks gilt trim. */
  parts: string[]
  /** Polished highlights on the lamp side. */
  shine: string
}

const ART: Record<PieceSymbol, PieceArt> = {
  p: {
    r: 10.4,
    parts: [...foot(10.4), turned(20.6, 3.2, 33.6, 6.9, 3.3, 4.1), `*${ring(19.6, 6.3, 2.1)}`, ball(12.6, 6.1)],
    shine: 'M18.7 12.4C18.9 10.4 20.2 9 22 8.7M20.6 23.5C20.4 27 19.4 30 18 32',
  },
  r: {
    r: 12.2,
    parts: [
      ...foot(12.2),
      turned(14.8, 6.9, 33.6, 8.6, 6.7, 6.9),
      `*${ring(14.6, 8.9, 2.2)}`,
      'M12.6 5.4H17V8H20.3V5.4H24.7V8H28V5.4H32.4L31.6 12.9C28 14.6 17 14.6 13.4 12.9Z',
    ],
    shine: 'M15.2 8.6L15.7 11.8M18 17.6C18 23 17.6 28 16.6 31.8',
  },
  b: {
    r: 11.6,
    parts: [
      ...foot(11.6),
      turned(21, 3.8, 33.6, 7.7, 3.7, 4.6),
      `*${ring(21.6, 7.1, 2)}`,
      ring(19.5, 5.4, 1.7),
      'M22.5 5.6C27.6 8.8 30.2 12.6 29.3 15.9C28.7 18.1 26.6 19.1 22.5 19.1S16.3 18.1 15.7 15.9C14.8 12.6 17.4 8.8 22.5 5.6Z',
      `*${ball(4.3, 2)}`,
    ],
    shine: 'M18.2 14.6C18.2 12.2 19.6 10.2 21.4 8.6M20 24.4C19.8 27.6 18.8 30 17.6 32',
  },
  q: {
    r: 12.8,
    parts: [
      ...foot(12.8),
      turned(19, 4.8, 33.6, 8.6, 4.3, 5.1),
      `*${ring(20.2, 7.8, 2)}`,
      ring(18, 6.2, 1.7),
      'M10.6 8.2L15.5 11.4L16.6 6L20.3 10.6L22.5 5.2L24.7 10.6L28.4 6L29.5 11.4L34.4 8.2C33 12.2 30.2 15 28.9 17.2C25 18.6 20 18.6 16.1 17.2C14.8 15 12 12.2 10.6 8.2Z',
      `*${ball(7.2, 1.6, 10.6)}${ball(4.9, 1.6, 16.5)}${ball(3.9, 1.8)}${ball(4.9, 1.6, 28.5)}${ball(7.2, 1.6, 34.4)}`,
    ],
    shine: 'M15 12.4L17.6 15.6M19.4 22.8C19 26.6 18 29.6 16.6 31.8',
  },
  k: {
    r: 13,
    parts: [
      ...foot(13),
      turned(19.2, 5, 33.6, 8.8, 4.5, 5.3),
      `*${ring(20.4, 8.1, 2)}`,
      ring(18.2, 6.5, 1.7),
      'M12.4 10.6C13.4 7.8 18 7.4 22.5 9.4C27 7.4 31.6 7.8 32.6 10.6C33 13.2 30.4 15.4 29 17.4C25 18.8 20 18.8 16 17.4C14.6 15.4 12 13.2 12.4 10.6Z',
      '*M21.1 1.2H23.9V3.4H26.2V5.9H23.9V9.4H21.1V5.9H18.8V3.4H21.1Z',
    ],
    shine: 'M14.7 11.2C15.2 9.9 17 9.6 18.8 9.9M19.2 23C18.8 26.8 17.8 29.6 16.4 31.8',
  },
  n: {
    r: 12,
    parts: [
      ...foot(12),
      `*${ring(33.4, 9.4, 2)}`,
      'M13.6 32.8C13.2 28.8 16 26.4 18.9 22.6C16.8 23.7 15.2 24 13.7 25.6C12.5 26.9 9.6 26.8 8.3 24.6C7.4 23 8.1 21.6 9 20.3C11 17.4 11.2 13.4 15.2 10.6L14.7 5.2C16.6 5.7 18.4 7.1 19.4 8.7C28 8 34.6 14.4 34.2 23.2C34 27.4 32 29.8 31.6 32.8C27 34.5 18.2 34.5 13.6 32.8Z',
    ],
    shine: 'M10.4 21.6C12.4 18.8 12.8 15 16.4 12.6M17.6 31C17.4 28 19.4 25.8 21.2 23.6',
  },
}

/** Mane, cheek, mouth, eye and nostril. */
function horseFace(tone: PieceTone, flat: boolean): string {
  const ink = flat ? tone.line : tone.outline
  const mane = flat ? 1 : 0.5
  return (
    `<g fill="none" stroke="${ink}" stroke-width=".85" stroke-linecap="round">` +
    `<path opacity="${mane}" d="M20.4 9.4C27.4 10.6 31.6 16.4 31 24.4M21.6 12.4C26.6 14 29 18.4 28.6 24.6M22.4 15.6C25.2 17.2 26.4 20.4 26.2 24.6"/>` +
    `<path d="M18.9 22.6C20.6 21.4 21.6 20 21.8 17.8M9.4 24.6C10.8 24.7 11.8 24.3 12.6 23.4"/></g>` +
    `<path class="piece-eye" fill="${ink}" d="M14.1 15.7C15 14.2 16.8 14.1 18 15.3C16.8 16.8 15.3 16.9 14.1 15.7Z${ball(21.8, 0.6, 10.4)}"/>` +
    (flat ? '' : `<circle cx="16" cy="15.2" r=".45" fill="#fff"/>`)
  )
}

const SKIN_KEY: Record<PieceSkinId, string> = {
  'classic-royal': 'c',
  'high-contrast': 'h',
  'alexandrine-ornate': 'a',
  'obsidian-neon': 'o',
}

const flatSkin = (skin: PieceSkinId): boolean => skin === 'high-contrast'

function drawPiece(skin: PieceSkinId, color: Color, piece: PieceSymbol): string {
  const art = ART[piece]
  const tone = PIECE_TONES[skin][color]
  const flat = flatSkin(skin)
  const key = `${SKIN_KEY[skin]}${color}`
  const solid = art.parts.map((d) => d.replace('*', '')).join('')
  const body = flat ? tone.body[2] : `url(#pc-${key}-b)`
  const trim = flat ? tone.trim[2] : `url(#pc-${key}-t)`
  const halo = tone.halo
    ? `<path fill="none" stroke="${tone.halo}" stroke-width="2.9" d="${solid}"/>`
    : ''
  const sections = art.parts
    .map((d) => (d.startsWith('*') ? `<path fill="${trim}" d="${d.slice(1)}"/>` : `<path d="${d}"/>`))
    .join('')
  const cleft =
    piece === 'b'
      ? `<path class="piece-cleft" fill="none" stroke="${flat ? tone.line : tone.outline}" stroke-width="1.5" stroke-linecap="round" d="M26.4 8.8L21.8 14.4"/>`
      : ''
  /* The viewBox starts a unit high: the king's cross keeps its outline clear of the square's edge. */
  return (
    `<svg class="svg-piece svg-piece--${piece}" xmlns="http://www.w3.org/2000/svg" viewBox="0 -1 45 45" aria-hidden="true" focusable="false">` +
    `<ellipse cx="24" cy="40" rx="${n2(art.r + 4)}" ry="3.4" fill="url(#pc-ground)"/>` +
    `<g stroke-linejoin="round">${halo}` +
    `<path class="piece-outline" fill="${tone.outline}" stroke="${tone.outline}" stroke-width="${tone.halo ? 1.5 : 2}" d="${solid}"/>` +
    `<g class="piece-body" fill="${body}" stroke="${tone.line}" stroke-width="${flat ? 1 : 0.5}">${sections}</g></g>` +
    (flat ? '' : `<path fill="url(#pc-shade)" d="${solid}"/>`) +
    cleft +
    (piece === 'n' ? horseFace(tone, flat) : '') +
    (tone.shine
      ? `<path fill="none" stroke="#fff" stroke-opacity="${tone.shine}" stroke-width="1.1" stroke-linecap="round" d="${art.shine}"/>`
      : '') +
    `</svg>`
  )
}

const glyphs = new Map<string, string>()

export function glyphForSkin(skin: PieceSkinId, color: Color, piece: PieceSymbol): string {
  const known: PieceSkinId = PIECE_TONES[skin] ? skin : 'classic-royal'
  const key = `${known}${color}${piece}`
  let svg = glyphs.get(key)
  if (!svg) glyphs.set(key, (svg = drawPiece(known, color, piece)))
  return svg
}

const stops = (list: ReadonlyArray<readonly [number, string]>): string =>
  list.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')

/** The shared gradients every glyph points at. Rendered once, by the app shell. */
export function pieceDefs(): string {
  let out =
    `<radialGradient id="pc-ground"><stop offset="0" stop-opacity=".6"/><stop offset=".6" stop-opacity=".34"/><stop offset="1" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="pc-shade" gradientUnits="userSpaceOnUse" x1="0" y1="4" x2="0" y2="41"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2a1503" stop-opacity=".32"/></linearGradient>` +
    `<linearGradient id="cm-skin" x1="1" y1=".1" x2="0" y2=".9"><stop offset="0" stop-color="#fff6e0"/><stop offset=".55" stop-color="#ecd4a8"/><stop offset="1" stop-color="#b98f5c"/></linearGradient>`
  for (const skin of Object.keys(PIECE_TONES) as PieceSkinId[]) {
    if (flatSkin(skin)) continue
    for (const color of ['w', 'b'] as const) {
      const { body, trim } = PIECE_TONES[skin][color]
      const at = `gradientUnits="userSpaceOnUse" x1="10.5" y1="0" x2="34.5" y2="0"`
      const key = `pc-${SKIN_KEY[skin]}${color}`
      out +=
        `<linearGradient id="${key}-b" ${at}>` +
        stops([[0, body[0]], [0.22, body[1]], [0.45, body[2]], [0.78, body[3]], [0.93, body[4]], [1, body[5]]]) +
        `</linearGradient><linearGradient id="${key}-t" ${at}>` +
        stops([[0, trim[0]], [0.28, trim[1]], [0.55, trim[2]], [1, trim[3]]]) +
        `</linearGradient>`
    }
  }
  return out
}
