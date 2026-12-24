/**
 * Cameo portraits: every speaker and rival as a carved profile on a coloured
 * stone, drawn from shared parts so the whole cast costs a few kilobytes.
 *
 * Pure data and string building (this file lives in the `game-data` chunk).
 * Faces share one stone; hair, headwear, profile and collar tell them apart.
 */
export type CameoMood = 'calm' | 'glad' | 'grim'

/** Offsets on the one profile: brow, bridge depth, nose length, nose tip height, lips, chin, jaw weight. */
type Face = [brow: number, bridge: number, nose: number, tip: number, lip: number, chin: number, jaw: number]

interface Cameo {
  /** Stone behind the head. */
  ground: Ground
  face: Face
  /** Hair tone. */
  hair: Hair
  /** Parts behind the head, then in front of it. */
  back?: Part[]
  front: Part[]
  /** Collar cut and its colour. */
  collar: Collar
  cloth: string
  /** Older faces carry cheek and brow lines. */
  aged?: boolean
}

type Ground = keyof typeof GROUNDS
type Hair = keyof typeof HAIR
type Part = keyof typeof PARTS
type Collar = keyof typeof COLLARS

const GROUNDS = {
  lapis: ['#3f78ab', '#14304f'],
  wine: ['#9a4650', '#40151d'],
  fire: ['#c06a35', '#54210f'],
  pine: ['#4d8170', '#142f29'],
  slate: ['#6a7488', '#1f2633'],
  violet: ['#74609c', '#2a1f45'],
  umber: ['#8f6c43', '#38260f'],
} as const

const HAIR = {
  ink: ['#4a3a33', '#1f1613'],
  brown: ['#8a5a35', '#4a2a14'],
  copper: ['#c4743a', '#6e3212'],
  gold: ['#d9a94f', '#80571a'],
  ash: ['#b9b3a6', '#6c675e'],
  snow: ['#f1ead9', '#a59b85'],
} as const

const INK = '#2a1a0e'
const GILT = '#e8c97e'

/** Rows of drill-hole curls, as on a Hellenistic coin. */
const curls = (spots: string, r: number) =>
  spots.split(' ').map((s) => { const [x, y] = s.split(','); return `<circle cx="${x}" cy="${y}" r="${r}"/><path class="cm-l" d="M${+x! - r / 2} ${y}a${r / 2} ${r / 2} 0 1 1 ${r / 2} ${r / 2}"/>` }).join('')

const CAP = 'M64 32C66 20 55 13 44 13.500C29 14 20 26 21 42C21.5 52 25 60 31 66C35 64 37 60 38.5 56C39 51 41 48 45 46C47 40 50 36 55 34.500C59 33.5 62 34 64 32Z'
const p = (d: string, extra = '') => `<path d="${d}"${extra}/>`
const line = (d: string) => `<path class="cm-l" d="${d}"/>`
const gilt = (d: string) => `<path class="cm-g" d="${d}"/>`

/* `H` = hair fill, cloth uses `C`; both are set on the wrapping group. */
const PARTS = {
  crop: p(CAP) + line('M26 36C32 24 44 19 58 22M24 46C28 34 38 27 52 27M27 56C29 46 35 38 45 34'),
  curly: p(CAP) + curls('58,24 50,19 41,18 32,23 26,31 24,41 26,51 30,60 54,30 45,27 37,30 32,38 32,48 41,37 37,54', 4.6),
  swept: p('M64 33C70 24 66 16 60 14C62 11 60 8 56 9C50 5 42 7 38 9C28 9 22 16 20 23C13 28 14 38 17 43C13 50 18 58 23 61C24 66 28 69 32 69C35 65 38 60 39 55C40 50 43 47 46 45C48 39 52 36 57 35C60 34.5 62 35 64 33Z') +
    line('M60 14C52 14 40 18 33 28M56 21C46 22 36 28 31 38M20 23C25 24 29 27 30 31M17 43C22 41 27 42 29 46M23 61C25 56 29 52 33 51'),
  part: p('M64.5 33C68 26 68 17 61 13C54 7 40 8 32 14C23 20 20 31 22 42C23 50 27 57 31 62C35 61 37.5 58 38.5 54C39 50 41 47.5 44 46C45.5 41 48 37.5 52 35C56 33 61 35.5 64.5 33Z') +
    line('M64 31C60 22 50 17 38 19M61 31C55 26 46 24 36 27M27 34C26 42 28 50 33 56M33 30C31 38 32 45 37 50'),
  nape: p('M22 36C21 48 24 60 31 67C36 64 38 59 38.5 55C40 50 43 48 46 46C48 42 49 39 50 36Z') + line('M27 44C28 52 30 58 33 62M34 42C34 48 35 53 37 57'),
  coil: p('M30 60C22 64 18 72 20 82C22 92 32 95 38 90C43 85 41 76 38 71C36 67 36 62 38 57Z') + line('M22 70C28 68 34 69 39 73M20 78C27 76 35 77 41 81M22 86C28 84 35 85 40 88'),
  wig: p('M65 34C67 20 55 12 43 12.500C27 13 18 26 18 44L15 82C24 87 34 86 40 80L41 56C42 50 46 47 47 42C52 38 60 37 65 34Z') +
    line('M22 40L20 82M27 32L26 84M32 27L32 84M38 24L37.5 80M44 22C41 32 40 44 40 54M54 21C50 27 48 33 47 41') + gilt('M19 41C28 33 50 25 66 30L65.5 34C50 30 30 37 18.5 46Z') + gilt('M17 74L40 72L40 76L16.5 78Z'),
  bob: p('M65 34C67 19 56 12 44 12.500C27 13 18 27 19 45C19.5 56 22 64 25 71C33 72 42 70 47 66C45 60 46 53 48 47C49 41 52 37 57 36C61 35.5 63 36 65 34Z') + line('M27 66C25 50 28 32 46 22M34 68C31 52 35 36 54 27M41 67C38 56 41 44 48 38'),
  bun: p('M22 34C12 32 6 40 9 48C12 55 21 56 26 51Z') + line('M12 40C16 38 21 39 24 43M11 47C16 47 20 48 23 50'),
  tail: p('M24 26C12 24 5 34 8 50C9 62 5 70 10 80C16 78 20 68 19 58C19 48 22 42 28 40Z') + line('M20 30C13 34 13 46 14 56C14 64 12 70 11 76') + gilt('M22 25L30 30L27.5 41L20.5 36Z'),
  waves: p(CAP) + p('M28 58C20 62 22 72 17 78C19 88 28 90 34 86C38 78 36 68 38 58Z') + line('M27 34C33 24 45 19 60 23M24 45C29 33 40 27 54 28M28 60C28 68 24 74 23 82M34 58C34 68 30 76 30 86'),
  braid: p('M22 36C20 24 30 12 45 12C57 12 67 20 65 31C61 30 57 28 53 28C41 28 30 33 25 42Z') + line('M28 31C31 28 33 25 33 20M36 28C38 24 40 21 40 16M44 26C46 22 48 19 47 14M52 26C54 23 56 20 55 16M60 28C61 26 62 24 61 21'),
  bald: line('M41 25C36 28 33 33 32 38') + p('M31 45C27 50 27 60 32 66C36 63 38 58 38 53C37 49 34 45 31 45Z') + line('M30 52C32 51 34 52 36 54M31 59C33 58 34 58 36 59'),
  fringe: p('M45 46C41 41 34 40 27 43C24 51 27 61 32 67C36 64 38 60 38.5 56C39 51 42 49 45 46Z') + line('M28 48C32 46 37 46 40 48M29 56C32 54 35 54 37 55'),
  stubble: `<path opacity=".35" d="M46 56C48 62 52 65 58 63C61 61 64 61 66 60C68 64 66 66 67 69C65 74 60 75 57 74.500C50 72 46 65 46 56Z"/>`,
  beard: p('M45 52C46 57 50 60 55 59C59 57.5 62 56 66 56.500C65 58 62 59 61 60.500C63 62 66 61.5 67.5 62.500C67 65 69 68 67 72C65 79 60 82 55 82C47 80 43 66 45 52Z') + line('M50 63C52 69 55 74 57 79M56 63C58 68 60 72 61 77M61 64C63 67 64 70 64.5 73'),
  longbeard: p('M45 52C46 57 50 60 55 59C59 57.5 62 56 66 56.500C65 58 62 59 61 60.500C63 62 66 61.5 67.5 62.500C68 67 71 72 70 79C69 88 63 95 58 96C49 90 42 68 45 52Z') + line('M49 63C51 73 54 82 58 91M55 63C58 72 61 80 62 89M61 64C64 70 66 77 66 84'),
  point: p('M58 60.500C61 58 64 56.5 67 57C66 58.5 63 59.5 62 60.500C64 62 66 62 67 62.500C67 66 69 70 69 74C68 79 66 82 64 83C61 79 58 74 56 71C57 67 57 64 58 60.500Z') + line('M62 65C63 70 64 75 65 79'),
  laurel: `<g class="cm-gg">${gilt('M31 47C32 40 38 33 50 29')}${['27,48,-70', '31,41,-52', '37,35,-38', '44,30.5,-26', '52,27.5,-16', '60,26.5,-4', '28,41,-105', '33,34,-80', '40,28.5,-62', '48,25,-46', '56,23,-34'].map((s) => { const [x, y, a] = s.split(','); return `<path d="M0 0C3-3.2 7-3 9.5 0C7 2.6 3 2.6 0 0Z" transform="translate(${x} ${y}) rotate(${a})"/>` }).join('')}</g>`,
  fillet: gilt('M65 30C52 25 34 30 23 43L25 47C35 35 52 30 65.5 34Z') + gilt('M24 44C18 46 14 52 13 58L17 57C19 53 22 50 26 48Z'),
  horn: `<g class="cm-gg"><path d="M41 38C48 34 54 40 52 47C50 54 41 55 38 49C36.5 45 39.5 41.5 43 42.500C46 43.5 46 47.5 43.5 48C42.5 51 48 50 48.5 46C49 42 45 40 42 42Z"/></g>`,
  helm: p('M66 33C67 17 55 9 42 10C26 11 17 25 19 43C20 56 25 66 33 74C41 74 47 70 50 65C46 59 46 53 48 48C49 41 54 38 66 38Z', ' fill="#c79d55"') + line('M66 33C54 32 44 36 41 46C39 56 43 64 48 67M24 44C27 32 35 23 48 20') +
    p('M61 13C50 1 24 1 14 20C7 34 9 54 17 68C19 58 16 44 20 33C25 19 40 10 61 13Z', ' fill="#9b3a33"') + line('M52 8L49 13M41 6L41 12M30 8L33 15M21 14L26 20M14 24L21 28M10.5 36L18 38M11 49L17.5 48'),
  kausia: p('M72 30C68 33 30 40 14 39C8 34 14 22 26 17C38 11 60 12 68 19C72 22 74 27 72 30Z', ' fill="C"') + line('M16 35C32 35 54 31 70 26M24 22C36 17 52 16 64 20'),
  phrygian: p('M66 34C64 20 58 14 52 11C56 7 62 8 64 13C70 9 68 1 58 1C40 0 20 16 18 42C18 60 22 74 28 82C36 80 39 72 38 64C38 54 42 48 47 44C52 38 60 37 66 34Z', ' fill="C"') + line('M24 40C27 27 38 17 52 13M27 74C25 60 28 46 40 38') + gilt('M66 34C54 33 44 39 40 48L43 50C47 42 55 37 66 37.500Z'),
  hood: p('M68 33C70 16 56 6 42 7C22 8 11 26 13 48C14 66 10 82 6 100L40 100C36 86 37 74 40 64C39 52 44 42 52 37C58 34 64 35 68 33Z', ' fill="C"') + line('M60 15C40 13 26 26 24 46C23 64 22 82 18 98M54 24C40 28 33 40 32 54C31 68 30 82 28 98') + gilt('M68 33C56 32 44 40 41 52C40 58 40 62 40 65L43 64C43 50 50 39 68 36.500Z'),
  veil: p('M58 15C40 6 18 18 15 44C14 62 12 82 6 100L36 100C34 82 34 70 32 58C27 44 36 24 58 15Z', ' fill="C"') + line('M46 14C30 20 22 38 23 56C24 72 20 88 16 99M52 14C38 22 28 38 29 56'),
  turban: p('M67 32C70 18 58 6 42 7C24 8 14 22 19 38C32 44 54 40 67 32Z', ' fill="C"') + line('M20 34C32 36 52 32 66 24M22 24C34 28 50 24 61 14M31 14C38 17 46 15 52 9') + `<circle cx="62" cy="25" r="3.4" class="cm-g"/>`,
  lens: `<g fill="none" stroke="${GILT}" stroke-width="1.8"><circle cx="60" cy="43.5" r="5.6" fill="#bfe0f5" fill-opacity=".35"/><path d="M54.5 43C50 42 46 43 43 46"/></g>`,
  drop: `<circle cx="46" cy="60" r="2.4" class="cm-g"/>`,
  comb: gilt('M27 20L31 11L34 17L38 8.500L40.5 15L46 8L47.5 14L54 10L53 17C44 15 35 17 28 23Z'),
} as const

const COLLARS = {
  drape: 'M10 100C12 90 22 84 31 82C38 88 48 89 55 87C66 88 78 92 84 100Z|M31 82C36 92 50 96 58 100M24 85C30 94 38 98 44 100M55 87C62 90 68 95 70 100',
  high: 'M12 100C14 90 22 86 29 84L29 74C36 80 47 82 54 79L56 87C68 88 78 92 82 100Z|M29 84C37 89 48 90 56 87M56 87L58 100',
  armour: 'M8 100C10 88 20 83 30 82C38 88 48 89 55 87C68 87 82 90 88 100Z|M16 92C30 97 60 97 82 93M30 82L26 100M55 87L62 100M43 88L43 100',
  shirt: 'M10 100C12 90 22 85 30 82L42 91L55 87C66 88 78 92 84 100Z|M30 82L38 97L44 90L52 98L55 87M44 91L44 100',
} as const

const CAST: Record<string, Cameo> = {
  reed: { ground: 'lapis', face: [0, 0, 0, 0, 0, 0, 0], hair: 'brown', front: ['part'], collar: 'shirt', cloth: '#dfe6ec' },
  alexion: { ground: 'violet', face: [0.6, -1, 1.2, 0.6, 0, 0.8, 0], hair: 'gold', front: ['curly', 'fillet', 'horn'], collar: 'drape', cloth: '#5c3f86' },
  scholar: { ground: 'slate', face: [0, 0, 0.6, 0.6, 0, 0, 0], hair: 'ash', front: ['fringe', 'beard'], collar: 'drape', cloth: '#c9bfa8', aged: true },
  amara: { ground: 'lapis', face: [-0.6, 0.6, -1, 0.2, 0.8, -0.6, -1], hair: 'ink', front: ['wig'], collar: 'drape', cloth: '#f0e4c6' },
  lukas: { ground: 'lapis', face: [0.4, -1, 0.6, 0, 0, 0.8, 0], hair: 'copper', front: ['curly'], collar: 'armour', cloth: '#b98a4a' },
  edred: { ground: 'wine', face: [1.2, 0.4, 1, 0, -0.4, 1.4, 0.8], hair: 'ink', front: ['stubble', 'helm'], collar: 'armour', cloth: '#7d3b34' },
  marius: { ground: 'pine', face: [1, 0.6, 1.8, 1.4, -0.6, 0, 0.6], hair: 'ash', front: ['bald', 'longbeard'], collar: 'drape', cloth: '#44695c', aged: true },
  demetrios: { ground: 'wine', face: [1, 0, 1.6, 1.2, -0.6, 0.8, 1], hair: 'snow', front: ['fringe', 'crop', 'laurel'], collar: 'drape', cloth: '#e9dcc0', aged: true },
  rowan: { ground: 'fire', face: [0.2, 0.6, 0.2, -0.6, 0.2, 0.2, -0.4], hair: 'copper', front: ['point', 'swept'], collar: 'high', cloth: '#7a2c1c' },
  vega: { ground: 'fire', face: [-0.2, 0, 0.6, -0.4, 0.4, 0, -0.8], hair: 'ink', back: ['tail'], front: ['crop', 'drop'], collar: 'high', cloth: '#2b2430' },
  kallistos: { ground: 'pine', face: [-0.2, -1, 0.4, 0.2, 0.2, 0, -0.6], hair: 'ash', back: ['bun'], front: ['braid', 'crop', 'fillet'], collar: 'drape', cloth: '#d9d2bd', aged: true },
  nysa: { ground: 'umber', face: [-0.4, 0.4, 0, -0.4, 0.6, -0.4, -0.8], hair: 'brown', front: ['phrygian'], collar: 'drape', cloth: '#a8552f' },
  cassian: { ground: 'violet', face: [0.4, 0.2, 1.8, 0.8, -0.2, 0, -0.2], hair: 'ink', front: ['nape', 'point', 'turban'], collar: 'high', cloth: '#54477c' },
  gage: { ground: 'slate', face: [1, 0.8, 0.4, 0.8, -0.6, 1.2, 1.2], hair: 'brown', front: ['nape', 'beard', 'kausia'], collar: 'high', cloth: '#66717f' },
  helia: { ground: 'umber', face: [-0.4, -0.6, 0, 0, 0.4, -0.2, -0.8], hair: 'gold', back: ['bun'], front: ['waves', 'comb'], collar: 'drape', cloth: '#f2e2b4' },
  prax: { ground: 'slate', face: [0.2, 0.4, 0.8, 0, 0, 0.4, -0.4], hair: 'ink', front: ['crop', 'lens'], collar: 'high', cloth: '#39506a' },
  iota: { ground: 'slate', face: [-0.6, 0.4, -0.8, -0.4, 0.4, -0.4, -1], hair: 'snow', front: ['bob'], collar: 'high', cloth: '#1f2b3a' },
  mira: { ground: 'pine', face: [-0.4, 0.8, -0.4, 0.2, 0.8, 0, -0.4], hair: 'brown', back: ['bun'], front: ['curly', 'drop'], collar: 'shirt', cloth: '#8a3f3a' },
  soren: { ground: 'pine', face: [0.8, 0.2, 0.8, 0.4, -0.2, 0.8, 0.4], hair: 'gold', front: ['beard', 'waves'], collar: 'high', cloth: '#335248' },
  voss: { ground: 'violet', face: [0.8, 0, 1.4, 1, -0.8, 0.6, 0.2], hair: 'ash', front: ['fringe', 'crop', 'lens'], collar: 'high', cloth: '#2f2747', aged: true },
  elara: { ground: 'violet', face: [-0.4, 0, 0.2, -0.2, 0.4, -0.2, -0.8], hair: 'copper', front: ['coil', 'crop', 'braid'], collar: 'drape', cloth: '#7d6bb0' },
  wren: { ground: 'wine', face: [-0.4, 0.6, 0.4, -0.2, 0, -0.2, -0.8], hair: 'ink', front: ['hood'], collar: 'drape', cloth: '#6b2a36' },
  bram: { ground: 'umber', face: [1.2, 1, 0.2, 1, 0.6, 1, 1.2], hair: 'ink', front: ['bald', 'beard', 'drop'], collar: 'armour', cloth: '#6f5a35' },
}

const n = (v: number) => +v.toFixed(1)

function profile([b, d, s, t, l, c, j]: Face): string {
  return `M38 28C48 19 60 23 63.5 31C64.5 34 ${n(65.2 + b)} 36 ${n(65 + b)} 38.500C65 40.5 ${n(64.3 - d)} 41 ${n(64.4 - d)} 42.8` +
    `C${n(65.4 - d / 2)} 46 ${n(68.4 + s)} ${n(48.6 + t)} ${n(70.6 + s)} ${n(51.4 + t)}C${n(71.2 + s)} ${n(53.2 + t)} ${n(69.6 + s)} ${n(54.3 + t)} 67.4 ${n(54.6 + t / 2)}` +
    `C66.6 55 66.4 55.7 66.7 56.600C${n(67.8 + l)} 57 ${n(69 + l)} 58.2 ${n(68.5 + l)} 59.300C68 59.9 67.3 60 66.9 60.2` +
    `C67.7 60.6 ${n(68.6 + l)} 61.4 ${n(68 + l)} 62.700C67.4 63.7 66.1 63.9 65.9 65C66.3 66.4 ${n(67.3 + c)} 67.4 ${n(66.9 + c)} 69.7` +
    `C${n(66.4 + c)} 73 ${n(62.6 + c)} ${n(75 + j)} 59 ${n(74.8 + j)}C55 ${n(74.6 + j)} 53 76 52.2 79C52 83 53 87 56 91L56 100L24 100L26 90C31 84 32.5 78 31 70C26 60 25 40 38 28Z`
}

const MOUTH: Record<CameoMood, string> = {
  calm: 'M67 60.2C65 60.7 63.4 60.5 61.6 60',
  glad: 'M67 60.2C64.6 61.6 61.6 60 60 56.4M58.4 57.6C58.4 56 59.6 55 61 55',
  grim: 'M67 60.2C64.6 59.4 62 61 60.8 64',
}
const BROW: Record<CameoMood, string> = {
  calm: 'M54.5 38.6C57.5 36.4 61 36.2 64 37.6',
  glad: 'M54.5 36.6C57 33.2 61 32.8 64 35.4',
  grim: 'M54.5 35.4C57.5 35.4 61.4 37.6 64.6 40.8',
}
/** The eye narrows when things go badly and lifts when they go well. */
const EYE: Record<CameoMood, string> = {
  calm: 'M57 43.8C58.6 41.7 61.2 41.6 63 42.6C62.6 44.6 59.6 45.2 57 43.8Z',
  glad: 'M56.8 44C58.4 41 61.4 40.8 63.2 42.4C61.4 42.8 59 43 56.8 44Z',
  grim: 'M57 42.6C59 42 61.4 42.6 63 43.8C61.6 45.4 58.6 45 57 42.6Z',
}

/** The archive and its lens speak without a face: an emblem on the same stone. */
const EMBLEMS: Record<string, [ground: Ground, art: string]> = {
  narrator: ['umber', `<path fill="#f3e3bd" d="M30 26H66C73 26 74 37 67 37V70C67 78 62 80 57 80H34C27 80 25 70 32 69H37V37C30 37 24 27 30 26Z"/><path class="cm-l" d="M37 37H67M32 69H55C58 72 58 77 55 80M44 46H60M44 53H60M44 60H56"/>`],
  system: ['pine', `<path fill="#f3e3bd" d="M16 50C30 28 70 28 84 50C70 72 30 72 16 50Z"/><circle cx="50" cy="50" r="15" fill="#3f78ab"/><circle cx="50" cy="50" r="6.5" fill="${INK}"/><path class="cm-l" d="M50 18V26M27 25L31 32M73 25L69 32"/>`],
}

/** Portrait id for a name as the game writes it ("Vega Sorn · …" is `vega`), or null when nobody sat for one. */
export function cameoIdFor(name: string | null | undefined): string | null {
  const id = /^[a-z]+/.exec((name ?? '').trim().toLowerCase())?.[0] ?? ''
  if (id === 'composite') return 'scholar'
  return id in CAST ? id : null
}

const frame = (ground: Ground, art: string) =>
  `<svg class="cameo" viewBox="0 0 100 100" aria-hidden="true" focusable="false" style="--g1:${GROUNDS[ground][0]};--g2:${GROUNDS[ground][1]}">` +
  `<g stroke="${INK}" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">${art}</g></svg>`

/** The portrait as inline SVG (decorative: the name is always written beside it). */
export function cameoSvg(id: string, mood: CameoMood = 'calm'): string {
  const emblem = EMBLEMS[id]
  if (emblem) return frame(emblem[0], emblem[1])
  const who = CAST[id]
  if (!who) return ''
  const [hair, hairLine] = HAIR[who.hair]
  const draw = (parts: readonly Part[] = []) => parts.map((k) => PARTS[k].replaceAll('fill="C"', `fill="${who.cloth}"`)).join('')
  const group = (inner: string) => `<g fill="${hair}" stroke="${hairLine}">${inner}</g>`
  const [cut, folds] = COLLARS[who.collar].split('|')
  return frame(
    who.ground,
    group(draw(who.back)) +
    `<path fill="url(#cm-skin)" d="${profile(who.face)}"/>` +
    `<path class="cm-shade" d="M44 60C48 70 54 74 62 74.500C56 75 53 77 52.2 80C52 84 53 88 56 92L56 100L42 100C46 88 42 74 40 64Z"/>` +
    `<path class="cm-l" d="M44.5 50C42 47 45 44 47.5 46C49.5 48 48 52 46 55C45 56 43.8 55 44.5 53.5"/>` +
    `<path fill="${INK}" stroke="none" d="${EYE[mood]}"/>` +
    `<path class="cm-l" d="${BROW[mood]}" stroke-width="1.7"/><path class="cm-l" d="${MOUTH[mood]}"/><path class="cm-l" d="M66.5 53.600C65.4 52.6 64.2 53 64 54.2"/>` +
    (who.aged ? '<path class="cm-l" opacity=".55" d="M62 55C60.5 57 60 59 60.2 61.500M56 46.500C57.5 47.6 59.5 47.9 61 47.500M59 30C60.5 29.6 62 30 63 30.6"/>' : '') +
    `<path fill="${who.cloth}" d="${cut}"/><path class="cm-l" d="${folds}"/>` +
    group(draw(who.front)),
  )
}
