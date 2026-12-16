#!/usr/bin/env node
/* C14 board stability (feel, phone): how far the board moves up/down while the
   player makes N moves in a live rival match on a 390x844 phone viewport.
   Needs the production build served: `npx vite build && npx vite preview --port 4173
   --base /Chess-of-Kings/`, then `node eval/boardJump.mjs [moves=6] [url]`.
   Uses eval/fixtures/match-in-progress.state.json (a Chapter I save with Amara's
   match in progress). Moves are chosen deterministically from the legal list.
   Target: range 0 px (the board never moves between plies), measured in the
   viewport (what the player sees) and in the page, and the run fails unless
   every move it made was really played (the move counter advances 2 plies).
   It also fails if the rival dossier opens scrolled under the lab bar. */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const { Chess } = require('chess.js')

const N = Number(process.argv[2] ?? 6)
const URL = process.argv[3] ?? 'http://localhost:4173/Chess-of-Kings/'
/* C14_VIEWPORT=360x640 (small phone) or 844x390 (landscape) for the other sizes. */
const [vw, vh] = (process.env.C14_VIEWPORT ?? '390x844').split('x').map(Number)
const VIEWPORT = { width: vw, height: vh }
const NAMES = { Pawn: 'p', Knight: 'n', Bishop: 'b', Rook: 'r', Queen: 'q', King: 'k' }

/* The repo pins its own Playwright; fall back to a preinstalled Chromium
   (PW_CHROMIUM or /opt/pw-browsers/chromium) when its browser is not downloaded. */
const FIXTURE = new globalThis.URL('./fixtures/match-in-progress.state.json', import.meta.url).pathname
const save = JSON.parse(JSON.parse(readFileSync(FIXTURE, 'utf8')).origins[0].localStorage.find((kv) => kv.name === 'calculus-of-kings-progress-v3').value)
const playerColor = save.inProgress?.playerColor ?? 'w'
const b = await chromium.launch().catch(() =>
  chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium' }),
)
const ctx = await b.newContext({
  viewport: VIEWPORT, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
  storageState: FIXTURE,
})
const p = await ctx.newPage()
await p.goto(URL)
await p.waitForTimeout(2500)
const dismiss = await p.$('#btn-recovery-dismiss')
if (dismiss && (await dismiss.isVisible())) { await dismiss.click(); await p.waitForTimeout(400) }
/* The rival dossier (where a rematch-relief handicap is surfaced) must open in
   view: its top at or below the top of the scroll band under the lab bar.
   With the coach-up trial's lifted tip, only a relief dossier must (the tip
   comes first otherwise). */
const [dossierBelowBarPx, dossierRequired] = await p.evaluate(() => {
  const d = document.querySelector('#ai-persona')
  const band = Math.max(0, document.querySelector('#screen-play')?.getBoundingClientRect().top ?? 0)
  if (!d || d.classList.contains('hidden')) return [null, false]
  const lifted = document.querySelector('#coach-tip')?.parentElement?.id === 'board-stage'
  return [Math.round(d.getBoundingClientRect().top - band), !lifted || d.classList.contains('ai-persona--relief')]
})
await p.evaluate(() => {
  window.__view = []
  window.__page = []
  const f = () => {
    const e = document.querySelector('[data-square=a8]')
    if (e) {
      const r = e.getBoundingClientRect()
      window.__view.push(r.top)
      window.__page.push(r.top + (document.scrollingElement?.scrollTop ?? 0))
    }
    requestAnimationFrame(f)
  }
  f()
})
const plies = async () => Number(/(\d+) ply/.exec((await p.textContent('#move-counter')) ?? '')?.[1] ?? NaN)
let played = 0
let unverified = 0
for (let i = 0; i < N; i++) {
  const before = await plies()
  const squares = await p.$$eval('[data-square]', (els) => els.map((e) => [e.dataset.square, e.getAttribute('aria-label') ?? '']))
  const c = new Chess()
  c.clear()
  for (const [sq, label] of squares) {
    const m = /(White|Black) (Pawn|Knight|Bishop|Rook|Queen|King)/.exec(label)
    if (m) c.put({ type: NAMES[m[2]], color: m[1] === 'White' ? 'w' : 'b' }, sq)
  }
  const fen = c.fen().split(' ')
  fen[1] = playerColor
  fen[2] = '-'
  const moves = new Chess(fen.join(' ')).moves({ verbose: true }).filter((m) => !m.promotion)
  if (!moves.length) break
  const mv = moves[(i * 7) % moves.length]
  await p.click(`[data-square=${mv.from}]`)
  await p.waitForTimeout(150)
  await p.click(`[data-square=${mv.to}]`)
  /* Wait for the player's move and the rival's reply (bounded). */
  await p.waitForFunction((n) => {
    const m = /(\d+) ply/.exec(document.querySelector('#move-counter')?.textContent ?? '')
    return m && Number(m[1]) >= n && !document.querySelector('.status-pill--thinking')
  }, before + 2, { timeout: 15000 }).catch(() => {})
  await p.waitForTimeout(600)
  if ((await plies()) >= before + 2) played++
  else unverified++
}
const range = (xs) => Math.round(Math.max(...xs) - Math.min(...xs))
const view = await p.evaluate(() => window.__view)
const page = await p.evaluate(() => window.__page)
const out = { check: 'C14 board stability', viewport: `${vw}x${vh}`, moves: played, unverified, boardTop: Math.round(view[0]), viewRangePx: range(view), pageRangePx: range(page), dossierBelowBarPx, dossierRequired, target: '0 px, all moves verified, dossier in view' }
console.log(JSON.stringify(out))
await b.close()
process.exit(out.viewRangePx <= 2 && out.pageRangePx <= 2 && unverified === 0 && played === N && (!dossierRequired || dossierBelowBarPx >= 0) ? 0 : 1)
