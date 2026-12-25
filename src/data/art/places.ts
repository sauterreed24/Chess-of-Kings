/**
 * The ten chambers and the title's harbour, drawn as layered silhouettes with one light each.
 * Decoration only. Loaded on demand; an SVG string becomes an image, so it adds no elements.
 */
type Paint = string
const W = 1200
const H = 640

/** Same picture every time. */
function dice(seed: number): () => number {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
const n = (v: number) => +v.toFixed(1)
const times = (count: number, draw: (i: number) => string) => Array.from({ length: count }, (_, i) => draw(i)).join('')
const rect = (x: number, y: number, w: number, h: number, fill: Paint, more = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${more}/>`
const path = (d: string, fill: Paint, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`
const line = (d: string, stroke: Paint, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${more}/>`
const dot = (x: number, y: number, r: number, fill: Paint, more = '') =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${more}/>`
const stops = (list: string[]) =>
  list
    .map((c, i) => {
      const [color, alpha] = c.split('/')
      return `<stop offset="${n((i / (list.length - 1)) * 100)}%" stop-color="${color}"${alpha ? ` stop-opacity="${alpha}"` : ''}/>`
    })
    .join('')
const fade = (id: string, list: string[], turn = 'x2="0" y2="1"') => `<linearGradient id="${id}" ${turn}>${stops(list)}</linearGradient>`
const glow = (id: string, color: string, alpha = 0.9) => `<radialGradient id="${id}">${stops([`${color}/${alpha}`, `${color}/${alpha * 0.35}`, `${color}/0`])}</radialGradient>`
const light = (id: string, x: number, y: number, rx: number, ry = rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`

const stars = (seed: number, count: number, floor: number, fill = '#fff') => {
  const r = dice(seed)
  return times(count, () => dot(r() * W, r() * floor, 0.7 + r() * 1.3, fill, `opacity="${n(0.25 + r() * 0.65)}"`))
}
/** Chessmen as silhouettes, standing at (x, y), `s` tall. */
const MEN = {
  pawn: 'M-22 0h44l-4-10h-6l-6-38h8v-6h-7a15 15 0 1 0-14 0h-7v6h8l-6 38h-6z',
  rook: 'M-26 0h52l-4-11h-6l-4-45h8v-24h-9v8h-7v-8h-8v8h-7v-8h-9v24h8l-4 45h-6z',
  bishop: 'M-26 0h52l-5-11h-7l-6-42h8v-6h-7c12-11 4-25-7-35a4 4 0 1 0-4 0c-11 10-19 24-7 35h-7v6h8l-6 42h-7z',
  knight: 'M-26 0h52l-5-11h-3c2-20 3-62-22-76l-2-9-7 9c-12 5-20 20-23 32l7 9 15-6c-1 14-13 21-10 41h-3z',
  queen: 'M-28 0h56l-5-11h-7l-7-45h8v-6h-7l13-30-11 9-6-13-6 11a5 5 0 1 0-4 0l-6-11-6 13-11-9 13 30h-7v6h8l-7 45h-7z',
  king: 'M-28 0h56l-5-11h-7l-7-47h8v-6h-7l9-24-14-4v-7h6v-5h-6v-7h-5v7h-6v5h6v7l-14 4 9 24h-7v6h8l-7 47h-7z',
}
const man = (kind: keyof typeof MEN, x: number, y: number, s: number, fill: Paint, more = '') =>
  `<path transform="translate(${n(x)} ${n(y)}) scale(${n(s) / 100})" d="${MEN[kind]}" fill="${fill}" ${more}/>`

/** A fluted column: `stone` is a sideways gradient. */
const column = (x: number, top: number, base: number, w: number, stone: Paint, shade: string) =>
  rect(x - w / 2, top, w, base - top, stone) +
  times(4, (i) => rect(x - w / 2 + w * (0.16 + i * 0.2), top + w * 0.3, w * 0.05, base - top - w * 0.3, shade, 'opacity=".35"')) +
  path(`M${n(x - w * 0.82)} ${top}h${n(w * 1.64)}l${n(-w * 0.26)} ${n(w * 0.34)}h${n(-w * 1.12)}z`, stone) +
  rect(x - w * 0.9, top - w * 0.2, w * 1.8, w * 0.22, stone) +
  rect(x - w * 0.72, base - w * 0.22, w * 1.44, w * 0.24, stone) +
  rect(x - w * 0.86, base, w * 1.72, w * 0.2, stone)

/** A tiled floor running to a vanishing point. */
const floor = (y: number, vx: number, a: Paint, b: Paint, tiles = 14, spread = 190) => {
  const rows = [0, 0.045, 0.11, 0.2, 0.33, 0.52, 0.76, 1.1].map((t) => y + (H - y) * t)
  const at = (col: number, yy: number) => n(vx + (col - tiles / 2) * spread * (0.16 + (0.84 * (yy - y)) / (H - y)))
  let out = rect(0, y, W, H - y, a)
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = -8; c < tiles + 8; c++) {
      if ((r + c) % 2) continue
      const [t, u] = [rows[r]!, rows[r + 1]!]
      out += path(`M${at(c, t)} ${n(t)}L${at(c + 1, t)} ${n(t)} ${at(c + 1, u)} ${n(u)} ${at(c, u)} ${n(u)}z`, b)
    }
  }
  return out
}
/** The Pharos: three storeys and a fire. */
const pharos = (x: number, base: number, s: number, stone: Paint, fire: string) =>
  `<g transform="translate(${x} ${base}) scale(${s})">` +
  path('M-46 0-34-120h68L46 0zM-38-120h76v-8h-76zM-24-128l5-70h38l5 70zM-27-198h54v-7h-54zM-13-205l2-34h22l2 34zM-17-239h34v-6h-34z', stone) +
  path('M-11-245v-18h3v18zM8-245v-18h3v18zM-15-263h30L0-284z', stone) +
  dot(0, -254, 8, fire) +
  path('M-7 0v-26a7 7 0 0 1 14 0V0zM-3-60h6v14h-6zM-3-92h6v14h-6zM-3-160h6v14h-6z', '#000', 'opacity=".45"') +
  '</g>'
const beam = (x: number, y: number, fill: Paint) =>
  path(`M${x} ${y}L-80 ${y - 150}V${y - 40}zM${x} ${y}L${W + 80} ${y - 130}V${y + 10}z`, fill)

const skyline = (seed: number, base: number, low: number, high: number, fill: Paint, lamp?: string) => {
  const r = dice(seed)
  let out = ''
  for (let x = -10; x < W + 10; ) {
    const w = 26 + r() * 54
    const h = low + r() * (high - low)
    out += rect(x, base - h, w + 1, h, fill)
    const roof = r()
    if (roof > 0.72) out += path(`M${n(x)} ${n(base - h + 1)}v-1a${n(w / 2)} ${n(w / 2.4)} 0 0 1 ${n(w)} 0v1z`, fill)
    else if (roof > 0.5) out += path(`M${n(x - 3)} ${n(base - h + 1)}h${n(w + 6)}L${n(x + w / 2)} ${n(base - h - w * 0.32)}z`, fill)
    if (lamp) {
      for (let y = base - h + 10; y < base - 8; y += 13) {
        for (let a = x + 6; a < x + w - 6; a += 11) if (r() > 0.72) out += rect(a, y, 4, 6, lamp, `opacity="${n(0.35 + r() * 0.6)}"`)
      }
    }
    x += w
  }
  return out
}
const lampOn = (x: number, y: number, s: number, metal: string, flame: string, halo: string) =>
  line(`M${x} 0V${y}`, metal, 2 * s) +
  light(halo, x, y + 16 * s, 90 * s) +
  path(`M${x - 15 * s} ${y + 8 * s}h${30 * s}l${-7 * s} ${15 * s}h${-16 * s}zM${x - 9 * s} ${y}h${18 * s}v${4 * s}h${-18 * s}z`, metal) +
  path(`M${x} ${y - 10 * s}q${9 * s} ${11 * s} 0 ${18 * s}q${-9 * s} ${-7 * s} 0 ${-18 * s}z`, flame)

const gear = (x: number, y: number, r: number, teeth: number, fill: Paint, hole: string) => {
  let d = ''
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2
    const step = Math.PI / teeth
    for (const [t, q] of [[0, 0.88], [0.25, 1], [0.8, 1], [1.05, 0.88]] as const) {
      d += `${d ? 'L' : 'M'}${n(x + Math.cos(a + step * t) * r * q)} ${n(y + Math.sin(a + step * t) * r * q)}`
    }
  }
  return (
    path(`${d}z`, fill) +
    dot(x, y, r * 0.68, hole) +
    times(6, (i) => `<g transform="rotate(${i * 60} ${x} ${y})">${rect(x - r * 0.055, y - r * 0.72, r * 0.11, r * 0.6, fill)}</g>`) +
    dot(x, y, r * 0.22, fill) +
    dot(x, y, r * 0.09, hole)
  )
}
const arch = (x: number, base: number, w: number, h: number) =>
  `M${n(x - w / 2)} ${n(base)}V${n(base - h + w / 2)}a${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(w)} 0V${n(base)}z`

const DRAW: Record<string, () => [defs: string, body: string]> = {
  /* Night over the harbour of the Long Reign: the Pharos still burns above a lit city. */
  title: () => [
    fade('a', ['#071426', '#12305a', '#3d5f86', '#c79a63']) + glow('b', '#ffe2a0') + fade('c', ['#ffe9b8/0', '#ffe9b8/.42', '#ffe9b8/0'], 'x2="1" y2="0"') + fade('d', ['#26466b', '#081420']),
    rect(0, 0, W, 440, 'url(#a)') + stars(7, 90, 250) + beam(600, 168, 'url(#c)') + skyline(11, 440, 24, 96, '#1b3452', '#ffd98a') +
      path('M430 440q170-52 340 0z', '#122438') + pharos(600, 420, 0.94, '#0f1e31', '#fff3cf') + light('b', 600, 181, 130) +
      rect(0, 438, W, 210, 'url(#d)') +
      times(26, (i) => { const r = dice(i + 3); r(); const y = 446 + i * 7.4; const w = 20 + r() * 90; return rect(600 - w / 2 + (r() - 0.5) * (30 + i * 5), y, w, 2.4, '#ffd98a', `opacity="${n(0.5 - i * 0.016)}" rx="1"`) }) +
      skyline(29, 470, 8, 40, '#0b1826', '#ffcf7a') +
      rect(0, 468, W, 172, 'url(#d)', 'opacity=".55"'),
  ],
  /* Rain on the window; one screen is the only light in the room. */
  prologue: () => {
    const r = dice(5)
    return [
      fade('a', ['#0b1018', '#1a222d']) + fade('b', ['#16263c', '#45607e', '#8a8f94']) + glow('c', '#fdf6dd') + fade('d', ['#fffdf2', '#e9dfbd']),
      rect(0, 0, W, H, 'url(#a)') + rect(520, 36, 560, 380, 'url(#b)') +
        `<svg x="520" y="36" width="560" height="380" viewBox="0 0 560 380"><g transform="translate(-320 -20)">${skyline(17, 400, 60, 190, '#22364e', '#ffdf9c')}${pharos(640, 400, 0.95, '#1a2a3f', '#fff0c4')}</g>${times(70, () => { const x = r() * 620; const y = r() * 380; const l = 14 + r() * 34; return line(`M${n(x)} ${n(y)}l${n(-l * 0.22)} ${n(l)}`, '#dbe8f5', 1.2, `opacity="${n(0.12 + r() * 0.35)}"`) })}</svg>` +
        line('M520 36h560v380H520zM706 36v380M894 36v380M520 176h560', '#0a0f16', 13) + rect(496, 414, 608, 18, '#0d131c') +
        light('c', 330, 380, 420, 330) +
        rect(0, 500, W, 140, '#0a0e14') + rect(0, 500, W, 5, '#8d8467', 'opacity=".5"') +
        path('M196 268h268l-12 178H208z', '#0b0f15') + path('M206 278h248l-10 158H216z', 'url(#d)') + rect(314, 446, 32, 48, '#0b0f15') + rect(276, 490, 108, 12, '#0b0f15') +
        times(4, (i) => times(4, (j) => ((i + j) % 2 ? '' : rect(282 + i * 24, 308 + j * 24, 24, 24, '#b9ab84', 'opacity=".55"')))) +
        path('M560 500v-46h54v46zM614 462h12q10 14 0 26h-12v-6h9q5-8 0-14h-9z', '#141b25') + line('M576 440q-12-16 0-30t0-30M598 440q-12-16 0-30t0-30', '#e8e4d8', 2.4, 'opacity=".22"') +
        man('king', 716, 500, 96, '#c9bd98') + man('pawn', 778, 500, 88, '#3d4c60') +
        path('M60 640c4-88 44-124 92-134 -10-14-12-24-12-34 -20-60 6-104 52-106 50-2 74 42 58 100 -2 14-6 26-12 38 60 12 96 50 104 136z', '#05070b') +
        line('M250 372q22 30 10 74M262 502q58 20 78 104', '#f3e8c4', 3, 'opacity=".5"'),
    ]
  },
  /* A lapis dusk seen through the scholars' colonnade. */
  ch1: () => [
    fade('a', ['#0d2747', '#1f5288', '#6d94ab', '#f0c98a']) + glow('b', '#ffe3a3') + fade('c', ['#ffeec2/0', '#ffeec2/.4', '#ffeec2/0'], 'x2="1" y2="0"') + fade('e', ['#3b4d5e', '#8c8166', '#d9bf8b', '#6a614e', '#25303c'], 'x2="1" y2="0"') + fade('f', ['#c79f5d', '#2a4866', '#0f2236']),
    rect(0, 0, W, 430, 'url(#a)') + stars(3, 60, 190) + beam(600, 142, 'url(#c)') + skyline(23, 418, 10, 46, '#2c4f74', '#ffe0a0') + pharos(600, 418, 1.02, '#1b3959', '#fff6d8') + light('b', 600, 156, 150) +
      rect(0, 416, W, 40, 'url(#f)') + floor(446, 600, '#1a3047', '#c2a672') + rect(0, 446, W, 194, '#0c1a2a', 'opacity=".42"') +
      light('b', 600, 470, 380, 90) + [70, 262, 938, 1130].map((x, i) => column(x, 76, 566 - (i % 3 ? 40 : 0), i % 3 ? 62 : 84, 'url(#e)', '#1d2935')).join('') +
      rect(-10, 0, W + 20, 60, '#1c2b3b') + rect(-10, 58, W + 20, 6, '#c9a35c') + times(31, (i) => rect(i * 40, 22, 22, 22, '#c9a35c', 'opacity=".32"')) +
      lampOn(420, 132, 1, '#c9a35c', '#fff1c0', 'b') + lampOn(780, 132, 1, '#c9a35c', '#fff1c0', 'b') +
      path('M486 540h228l-22-18H508zM520 540h160v44H520z', '#101d2b') + man('knight', 552, 524, 46, '#0c1620') + man('king', 600, 524, 60, '#f1dfb4') + man('bishop', 648, 524, 46, '#0c1620'),
  ],
  /* The forge: a knight still glowing on the anvil. */
  ch2: () => {
    const r = dice(9)
    return [
      glow('a', '#ff9a3d') + glow('b', '#ffdf8a') + fade('c', ['#fff1b0', '#ffae42', '#e2461c']) + fade('d', ['#1c0906', '#3d130b', '#1a0705']),
      rect(0, 0, W, H, 'url(#d)') +
        times(9, (row) => times(17, (c) => rect(c * 76 - (row % 2) * 38, 12 + row * 48, 72, 44, '#7a2a18', `opacity="${n(0.1 + r() * 0.16)}"`))) +
        path(arch(600, 520, 470, 440), '#140504') + path(arch(600, 520, 400, 398), '#4a140a') + light('a', 600, 400, 520, 380) + path(arch(600, 520, 340, 350), 'url(#c)') +
        path('M430 520c10-90 60-90 58-170 40 40 34 80 52 110 20-60 6-120 50-190 10 80 70 110 62 190 24-20 26-50 24-80 50 50 60 90 94 140z', '#fff6cf', 'opacity=".75"') +
        times(13, (i) => { const a = Math.PI * (1 + i / 12); return `<path transform="translate(${n(600 + Math.cos(a) * 204)} ${n(338 + Math.sin(a) * 204)}) rotate(${n((a * 180) / Math.PI + 90)})" d="M-24-28h48l-6 52h-36z" fill="#2a0d08" stroke="#a8421f" stroke-width="2"/>` }) +
        rect(0, 516, W, 124, '#120504') + light('a', 600, 540, 460, 80) +
        path('M470 470h260c-10 30-50 38-80 40l10 60h40v24H500v-24h40l10-60c-40-2-90-10-120-44z', '#0d0403') + rect(470, 466, 262, 6, '#ffb25a', 'opacity=".9"') +
        light('b', 604, 400, 170) + man('knight', 604, 466, 176, '#8c1f0a', 'stroke="#ffe9a8" stroke-width="2.2"') +
        [130, 210, 1000, 1084].map((x, i) => line(`M${x} 0V${170 + (i % 2) * 70}`, '#0d0403', 5, 'stroke-dasharray="14 5"') + path(`M${x - 9} ${170 + (i % 2) * 70}q9 34 26 14l-6-5q-8 8-8-9z`, '#0d0403')).join('') +
        path('M210 640V470h90v170zM196 456h118v18H196zM900 640V500h130v140zM888 486h154v18H888z', '#0d0403') + line('M930 486l58-150', '#0d0403', 12) + path('M962 312l74 30-14 36-74-30z', '#0d0403') +
        times(60, () => { const a = r() * Math.PI; const d = 60 + r() * 420; return dot(604 + Math.cos(a) * d * 1.15, 440 - Math.sin(a) * d * 0.9, 1 + r() * 2.4, '#ffd27a', `opacity="${n(0.35 + r() * 0.6)}"`) }),
    ]
  },
  /* Pale stone, tall windows, long shelves of files. */
  ch3: () => [
    fade('a', ['#3d4d5c', '#728798', '#4a5a68']) + fade('b', ['#f3f8fb', '#c4d5e2']) + fade('c', ['#f2f8ff/.55', '#f2f8ff/0']) + fade('d', ['#38475466', '#c9d4dc', '#8b9ba8', '#3f4d59'], 'x2="1" y2="0"') + glow('e', '#ffffff', 0.7),
    rect(0, 0, W, H, 'url(#a)') +
      [360, 600, 840].map((x) => path(arch(x, 400, 150, 350), '#2f3d49') + path(arch(x, 392, 122, 330), 'url(#b)') + line(`M${x} 62v330M${x - 61} 180h122M${x - 61} 290h122M${x - 61} 124h122`, '#5b6c7a', 5)).join('') +
      times(2, (s) => { const r = dice(31 + s); const x0 = s ? 960 : 0; return rect(x0, 40, 240, 430, '#2c3843') + times(6, (row) => times(15, (i) => { const h = 38 + r() * 18; return rect(x0 + 10 + i * 15, 100 + row * 66 - h, 12, h, ['#8d9aa5', '#a9896a', '#5f7484', '#b7b09c', '#6b5a52'][Math.floor(r() * 5)]!, 'opacity=".8"') }) + rect(x0, 100 + row * 66, 240, 8, '#1d2731')) }) +
      floor(462, 600, '#5e6f7c', '#93a3ae') + rect(0, 462, W, 178, '#22303b', 'opacity=".35"') +
      [360, 600, 840].map((x) => path(`M${x - 60} 100h122l250 540h-300z`, 'url(#c)')).join('') +
      [262, 938].map((x) => column(x, 40, 500, 52, 'url(#d)', '#34424e')).join('') + rect(0, 0, W, 34, '#2c3843') + rect(0, 32, W, 5, '#b9c6d0') +
      light('e', 600, 420, 220, 160) + path('M520 412l150-34 14 26-150 36zM584 430h40l14 150h60v24H510v-24h60z', '#1f2a34') + path('M530 402l66-22 3-10-72 24zM600 380l62-16 2-10-62 16z', '#fbfdff') +
      path('M420 604h360l24 36H396z', '#2a3742') + man('rook', 742, 604, 60, '#1f2a34') + man('bishop', 452, 604, 72, '#e9eef2'),
  ],
  /* Caravan roads that go around the empty centre. */
  ch4: () => [
    fade('a', ['#0c211c', '#1e5243', '#7fa37a', '#e9d9a0']) + glow('b', '#fbf3c8') + fade('c', ['#a99c64', '#3f5a3e']) + fade('d', ['#5d7450', '#1c3627']) + fade('e', ['#24452f', '#08130d']),
    rect(0, 0, W, H, 'url(#a)') + stars(13, 70, 200) + light('b', 600, 178, 270) + dot(600, 178, 58, '#fbf6da') + dot(582, 166, 9, '#e6dfb4') + dot(618, 192, 13, '#e6dfb4') +
      `<g opacity=".85">${path('M430 372v-36h24v-22a24 24 0 0 1 48 0v22h26v-52h14v-26l8-16 8 16v26h14v52h20v-30a34 34 0 0 1 68 0v30h22v-60h12v-20l7-14 7 14v20h12v60h30v-18a20 20 0 0 1 40 0v54z', '#355f49')}</g>` +
      path('M0 400C160 330 330 350 460 372S820 340 960 364s180-20 240-10v290H0z', 'url(#c)') +
      line('M600 372C420 392 210 420 120 640', '#f3e6b2', 15, 'opacity=".5"') + line('M600 372c180 20 390 48 480 268', '#f3e6b2', 15, 'opacity=".5"') +
      path('M0 470c180-70 330 20 470 30s300-60 430-40 210 10 300-20v204H0z', 'url(#d)', 'opacity=".9"') +
      line('M262 470C200 520 150 580 120 640M936 468c70 50 112 110 144 172', '#f3e6b2', 17, 'opacity=".34"') +
      times(5, (i) => `<g transform="translate(${250 + i * 74} ${470 + [4, 12, 20, 24, 24][i]!}) scale(.8)">${path('M-30 0l4-34c-4-14 6-22 14-22 4-16 20-16 24 0 8 0 14 4 18 10l6-28c2-8 14-8 18-2l-4 8-6 2-4 34c-4 10-8 12-10 14l2 18h-6l-4-18h-26l-4 18z', '#10231a')}${i % 2 ? path('M-6-56l4-22h10l4 22z', '#10231a') + dot(3, -84, 6, '#10231a') : path('M-12-52h30l-4 18h-22z', '#7c5b2e')}</g>`) +
      path('M0 560c220-60 420-10 600 8s420-50 600-20v92H0z', 'url(#e)') + man('bishop', 180, 572, 150, '#0b1a12') + man('bishop', 1030, 566, 150, '#0b1a12'),
  ],
  /* Desks and clocks. */
  ch5: () => [
    fade('a', ['#120d07', '#3a2a17', '#201609']) + glow('b', '#ffd48a') + fade('c', ['#fff3d2', '#e4bf7c']) + fade('e', ['#5a3f20', '#24180b']),
    rect(0, 0, W, H, 'url(#a)') + times(13, (i) => rect(i * 100 - 4, 0, 8, 420, '#5d4524', 'opacity=".4"')) + rect(0, 404, W, 14, '#6e522b') +
      light('b', 600, 206, 420, 340) + dot(600, 206, 170, '#241708') + dot(600, 206, 158, '#a87c3c') + dot(600, 206, 144, 'url(#c)') +
      times(12, (i) => `<g transform="rotate(${i * 30} 600 206)">${rect(i % 3 ? 597 : 594, 72, i % 3 ? 6 : 12, i % 3 ? 16 : 28, '#3a2611')}</g>`) +
      `<g transform="rotate(-52 600 206)">${rect(594, 124, 12, 92, '#2a1a0a')}</g><g transform="rotate(62 600 206)">${rect(596, 90, 8, 126, '#2a1a0a')}</g>` + dot(600, 206, 11, '#2a1a0a') +
      [150, 310, 890, 1050].map((x) => path(arch(x, 404, 96, 250), '#120c05') + path(arch(x, 404, 78, 232), '#3d2c18') + line(`M${x} 236v90`, '#c39650', 4) + dot(x, 332, 16, '#d9ad62') + dot(x, 222, 24, '#e9cf98') + line(`M${x} 222v-14M${x} 222l10 6`, '#2a1a0a', 3)).join('') +
      rect(0, 416, W, 224, 'url(#e)') +
      [[448, 0.52], [500, 0.74], [580, 1.08]].map(([y, s], row) => times(5 + (row ? 0 : 2), (i) => {
        const x = 600 + (i - (row ? 2 : 3)) * 268 * s!
        const at = (dx: number) => n(x + dx * s!)
        return light('b', x, y! - 40 * s!, 96 * s!, 70 * s!) +
          path(`M${at(-104)} ${y}h${208 * s!}v${12 * s!}h${-10 * s!}v${70 * s!}h${-14 * s!}v${-70 * s!}h${-160 * s!}v${70 * s!}h${-14 * s!}v${-70 * s!}h${-10 * s!}z`, '#0f0904') +
          path(`M${at(-30)} ${y! - 44 * s!}q${30 * s!} ${-40 * s!} ${60 * s!} 0z`, '#c99a4e') + rect(x - 2.5 * s!, y! - 46 * s!, 5 * s!, 46 * s!, '#0f0904') + rect(x + 44 * s!, y! - 8 * s!, 40 * s!, 8 * s!, '#f0dcae') + man('pawn', x - 66 * s!, y!, 44 * s!, '#0f0904')
      })).join(''),
  ],
  /* Brass gears turning behind lapis glass. */
  ch6: () => [
    fade('a', ['#05181d', '#0f3f48', '#08262d']) + glow('b', '#8ff0ee') + fade('c', ['#e4c27a', '#8a6428'], 'x2="1" y2="1"') + fade('d', ['#8d7038', '#4b3a1c'], 'x2="1" y2="1"') + fade('e', ['#bff8f5/.22', '#bff8f5/0', '#bff8f5/.1'], 'x2="1" y2="1"') + fade('f', ['#4a3517', '#1d1408']),
    rect(0, 0, W, H, 'url(#a)') + light('b', 600, 230, 560, 330) +
      gear(250, 120, 128, 18, '#1d5660', '#0d3942') + gear(980, 300, 150, 20, '#1d5660', '#0d3942') + gear(716, 60, 96, 14, '#1d5660', '#0f4650') +
      gear(600, 236, 168, 24, 'url(#c)', '#0e3d46') + gear(388, 318, 88, 13, 'url(#d)', '#0e3d46') + gear(804, 344, 74, 11, 'url(#d)', '#0e3d46') + gear(828, 164, 108, 16, 'url(#d)', '#0f434c') + gear(424, 90, 70, 10, 'url(#c)', '#0e3d46') +
      man('king', 600, 274, 78, '#fff0c6') + rect(0, 0, W, 424, 'url(#e)') + line('M0 24h1200M120 0v424M400 0v424M800 0v424M1080 0v424', '#041317', 12) + line('M0 24h1200M120 0v424M400 0v424M800 0v424M1080 0v424', '#b98f49', 2.5, 'opacity=".7"') +
      rect(0, 420, W, 220, 'url(#f)') + rect(0, 416, W, 8, '#c79b50') +
      times(4, (row) => times(12, (i) => rect(8 + i * 100, 434 + row * 52, 88, 44, '#2f210e', 'stroke="#7d5f2e" stroke-width="2"') + rect(30 + i * 100, 444 + row * 52, 44, 11, '#e9dcb6', 'opacity=".75"') + path(`M${43 + i * 100} ${463 + row * 52}h18q-2 8-9 8t-9-8z`, '#c79b50'))) +
      light('b', 600, 424, 420, 60),
  ],
  /* A practice hall at rose dusk, boards already mid-game. */
  ch7: () => {
    const table = (x: number, y: number, s: number, men: [keyof typeof MEN, number, boolean][]) =>
      light('b', x, y - 40 * s, 170 * s, 100 * s) + path(`M${x - 120 * s} ${y}h${240 * s}l${-26 * s} ${-26 * s}h${-188 * s}z`, '#e7c9a4') +
      times(8, (i) => path(`M${n(x + (-94 + i * 23.5) * s)} ${n(y - 26 * s)}h${n(23.5 * s)}l${n((i - 3) * 6.5 * s * 0.5)} ${n(13 * s)}h${n(-26 * s)}z`, i % 2 ? '#7a3a52' : '#e7c9a4', 'opacity=".9"')) +
      rect(x - 120 * s, y, 240 * s, 12 * s, '#3a1826') + path(`M${x - 14 * s} ${y + 12 * s}h${28 * s}l${8 * s} ${90 * s}h${40 * s}v${10 * s}h${-124 * s}v${-10 * s}h${40 * s}z`, '#2a101b') +
      men.map(([kind, dx, pale]) => man(kind, x + dx * s, y - 10 * s, 62 * s, pale ? '#fff0d8' : '#2a101b')).join('')
    return [
      fade('a', ['#3b2350', '#a6506f', '#f0a77f', '#ffdca6']) + glow('b', '#ffe0a8') + fade('c', ['#6d3a50', '#33172a']) + fade('d', ['#c98d86', '#7c4258', '#3f1d30'], 'x2="1" y2="0"') + fade('e', ['#a4506c', '#3a1c34']),
      rect(0, 0, W, 460, 'url(#a)') + dot(600, 330, 62, '#fff1c9') + light('b', 600, 330, 340) + skyline(41, 408, 12, 66, '#7c3b5b') + rect(0, 404, W, 60, 'url(#e)') + times(9, (i) => rect(560 - i * 7, 410 + i * 6, 80 + i * 14, 2, '#ffe0a8', 'opacity=".6"')) +
        path(`M0 0h${W}v470H0z${arch(220, 470, 250, 400)}${arch(600, 470, 340, 440)}${arch(980, 470, 250, 400)}`, 'url(#c)', 'fill-rule="evenodd"') +
        [[220, 250, 400], [600, 340, 440], [980, 250, 400]].map(([x, w, h]) => line(arch(x!, 470, w! + 16, h! + 8), '#d99a8a', 5, 'opacity=".75"')).join('') +
        [386, 814].map((x) => column(x, 176, 470, 44, 'url(#d)', '#2f1424')).join('') + [40, 1160].map((x) => column(x, 176, 470, 44, 'url(#d)', '#2f1424')).join('') +
        floor(470, 600, '#4a2236', '#8a4a60') + rect(0, 470, W, 170, '#1e0c17', 'opacity=".4"') +
        lampOn(220, 120, 0.9, '#e2b27a', '#fff3cf', 'b') + lampOn(980, 120, 0.9, '#e2b27a', '#fff3cf', 'b') + lampOn(600, 74, 1.1, '#e2b27a', '#fff3cf', 'b') +
        table(250, 520, 0.85, [['bishop', -60, true], ['pawn', -10, false], ['knight', 50, false]]) + table(950, 520, 0.85, [['queen', -50, false], ['pawn', 14, true], ['rook', 62, true]]) + table(600, 566, 1.12, [['king', -70, true], ['knight', -16, true], ['pawn', 36, false], ['queen', 80, false]]),
    ]
  },
  /* A city laid out as a board, its towers the pieces. */
  ch8: () => [
    fade('a', ['#0d0a24', '#35256b', '#8662ab', '#f2b9a0']) + glow('b', '#efe2ff') + fade('d', ['#3c2d70', '#120d29']) + fade('e', ['#8d76c4', '#2d2159'], 'x2="1" y2="0"'),
    rect(0, 0, W, 430, 'url(#a)') + stars(19, 110, 260) + light('b', 600, 214, 360) + dot(600, 214, 104, '#f7eeff') + dot(566, 190, 15, '#d9c8ee') + dot(634, 240, 22, '#d9c8ee') + dot(622, 176, 9, '#d9c8ee') +
      skyline(53, 424, 14, 70, '#49367f', '#ffd9a0') +
      ([['rook', 96, 190], ['knight', 226, 200], ['bishop', 352, 224], ['queen', 482, 258], ['king', 716, 276], ['bishop', 846, 224], ['knight', 972, 200], ['rook', 1102, 190]] as [keyof typeof MEN, number, number][])
        .map(([kind, x, s]) => { const r = dice(x); return man(kind, x, 432, s, 'url(#e)') + times(12, () => rect(x - s * 0.1 + r() * s * 0.18, 432 - s * (0.14 + r() * 0.36), 3.4, 6, '#ffe1a6', `opacity="${n(0.4 + r() * 0.6)}"`)) }).join('') +
      floor(428, 600, '#1d1540', '#7d66b8', 16, 200) + rect(0, 428, W, 212, 'url(#d)', 'opacity=".45"') + light('b', 600, 440, 420, 70) +
      times(22, (i) => { const r = dice(i + 61); r(); const y = 452 + r() * 170; return dot(r() * W, y, 1.5 + (y - 450) * 0.014, '#ffe1a6', 'opacity=".85"') }) + man('pawn', 600, 600, 118, '#0c0820') + line('M600 546q12 26 12 42', '#efe2ff', 2, 'opacity=".5"'),
  ],
  /* The engine: every ring a school, one seat at the centre. */
  ch9: () => {
    const [x, y] = [600, 268]
    const ring = (r: number, width: number, marks: number, turn: number) =>
      dot(x, y, r, 'none', `stroke="url(#c)" stroke-width="${width}"`) +
      times(marks, (i) => { const a = (i / marks) * Math.PI * 2 + turn; return dot(x + Math.cos(a) * r, y + Math.sin(a) * r, width * 1.3 + 2, '#ffe9a8') + dot(x + Math.cos(a) * r, y + Math.sin(a) * r, width * 0.6 + 1, '#5c430e') })
    return [
      fade('a', ['#070502', '#2b1f08', '#100b03']) + glow('b', '#ffe08a') + fade('c', ['#fbe6a6', '#a87a24', '#5a3f10'], 'x2="1" y2="1"') + fade('e', ['#7d5c1e', '#1f1605']),
      rect(0, 0, W, H, 'url(#a)') + stars(37, 60, 420, '#ffe9b0') + light('b', x, y, 600, 430) +
        times(36, (i) => `<g transform="rotate(${i * 10} ${x} ${y})">${rect(x - 1, y - 640, 2, 440, '#ffe08a', `opacity="${i % 3 ? 0.1 : 0.28}"`)}</g>`) +
        ring(238, 7, 12, 0.13) + ring(190, 4, 8, 0.4) + ring(142, 8, 6, 0.9) +
        `<g fill="none" stroke="url(#c)" stroke-width="4"><ellipse cx="${x}" cy="${y}" rx="330" ry="96" transform="rotate(-18 ${x} ${y})"/><ellipse cx="${x}" cy="${y}" rx="330" ry="96" transform="rotate(22 ${x} ${y})"/></g>` + dot(286, 370, 15, '#ffe9a8') + dot(906, 392, 11, '#ffe9a8') + dot(908, 172, 17, '#f0c860') +
        dot(x, y, 92, '#1a1204', 'stroke="url(#c)" stroke-width="6"') + light('b', x, y, 130) + man('king', x, y + 62, 118, '#fff3cd') +
        [150, 1050].map((cx) => column(cx, 120, 560, 74, 'url(#e)', '#120c02')).join('') +
        times(5, (i) => path(`M${360 - i * 52} ${520 + i * 25}h${480 + i * 104}v26H${360 - i * 52}z`, i % 2 ? '#4f390f' : '#6d5017') + rect(360 - i * 52, 520 + i * 25, 480 + i * 104, 3, '#ffe08a', 'opacity=".6"')) +
        light('b', x, 524, 260, 40) + path('M586 612c0-38 2-56 6-66a12 12 0 1 1 18 0c5 12 8 30 8 66z', '#0a0701'),
    ]
  },
}

export const PLACES = Object.keys(DRAW)

/** The place as a standalone SVG document, or '' for an unknown one. */
export function placeSvg(id: string): string {
  const [defs, body] = DRAW[id]?.() ?? ['', '']
  return body && `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`
}
