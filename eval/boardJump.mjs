#!/usr/bin/env node
/* C14 board stability (feel, phone): how far the board moves up/down while the
   player makes N moves in a live rival match on a 390x844 phone viewport.
   Needs the production build served: `npx vite build && npx vite preview --port 4173
   --base /Chess-of-Kings/`, then `node eval/boardJump.mjs [moves=6] [url]`.
   Uses eval/fixtures/match-in-progress.state.json (a Chapter I save with Amara's
   match in progress). Moves are chosen deterministically from the legal list.
   Target: range 0 px (the board never moves between plies). */
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const { Chess } = require('chess.js')

const N = Number(process.argv[2] ?? 6)
const URL = process.argv[3] ?? 'http://localhost:4173/Chess-of-Kings/'
const NAMES = { Pawn: 'p', Knight: 'n', Bishop: 'b', Rook: 'r', Queen: 'q', King: 'k' }

/* The repo pins its own Playwright; fall back to a preinstalled Chromium
   (PW_CHROMIUM or /opt/pw-browsers/chromium) when its browser is not downloaded. */
const b = await chromium.launch().catch(() =>
  chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium' }),
)
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
  storageState: new globalThis.URL('./fixtures/match-in-progress.state.json', import.meta.url).pathname,
})
const p = await ctx.newPage()
await p.goto(URL)
await p.waitForTimeout(2500)
const dismiss = await p.$('#btn-recovery-dismiss')
if (dismiss && (await dismiss.isVisible())) { await dismiss.click(); await p.waitForTimeout(400) }
await p.evaluate(() => {
  window.__tops = []
  const f = () => {
    const e = document.querySelector('[data-square=a8]')
    if (e) window.__tops.push(e.getBoundingClientRect().top + (document.scrollingElement?.scrollTop ?? 0))
    requestAnimationFrame(f)
  }
  f()
})
let played = 0
for (let i = 0; i < N; i++) {
  const squares = await p.$$eval('[data-square]', (els) => els.map((e) => [e.dataset.square, e.getAttribute('aria-label') ?? '']))
  const c = new Chess()
  c.clear()
  for (const [sq, label] of squares) {
    const m = /(White|Black) (Pawn|Knight|Bishop|Rook|Queen|King)/.exec(label)
    if (m) c.put({ type: NAMES[m[2]], color: m[1] === 'White' ? 'w' : 'b' }, sq)
  }
  const fen = c.fen().split(' ')
  fen[2] = '-'
  const moves = new Chess(fen.join(' ')).moves({ verbose: true }).filter((m) => !m.promotion)
  if (!moves.length) break
  const mv = moves[(i * 7) % moves.length]
  await p.click(`[data-square=${mv.from}]`)
  await p.waitForTimeout(150)
  await p.click(`[data-square=${mv.to}]`)
  await p.waitForTimeout(3500)
  played++
}
const tops = await p.evaluate(() => window.__tops)
const range = Math.round(Math.max(...tops) - Math.min(...tops))
console.log(JSON.stringify({ check: 'C14 board stability', moves: played, boardTop: Math.round(tops[0]), rangePx: range, target: '0 px' }))
await b.close()
process.exit(range <= 2 ? 0 : 1)
