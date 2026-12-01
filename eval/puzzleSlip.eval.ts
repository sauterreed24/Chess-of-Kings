/* Readability check (C12): after a puzzle move that throws the proof away,
   does the board tell the player? Every teaching puzzle is a one-move proof
   (chapters.validation.test.ts), so for each puzzle play up to eight seeded
   non-solving first moves, let the archive reply, and compare the board
   guide with a reference rule written here, apart from the game's code:
   the proof is lost when no legal move is a sound proof any more.

   told = the guide says the proof slipped / to take back.
   Writes one JSON file; eval/run.mjs scores it. Env: EVAL_OUT, EVAL_SEEDSET. */
import { describe, it, vi } from 'vitest'
import { writeFileSync, mkdirSync } from 'node:fs'
import { Chess } from 'chess.js'
import type { Move, Square, PieceSymbol } from 'chess.js'

vi.mock('../src/app/storage', () => ({
  loadSave: () => null,
  writeSave: vi.fn(() => true),
  clearSave: vi.fn(),
  hasSave: () => false,
}))

import { GameFlow } from '../src/app/gameFlow'
import type { ChessUiPayload } from '../src/app/gameFlow'
import { PLAYABLE_CHAPTERS } from '../src/data/chapters'
import type { PuzzleScene } from '../src/types'
import { materialAdvantage } from '../src/chess/ai'
import { installVirtualClock, seedRandom } from './determinism'

const OUT = process.env.EVAL_OUT ?? 'eval/out'
const SEEDSET = process.env.EVAL_SEEDSET ?? 'tune'
const SLIPS_PER_PUZZLE = 8

/** A guide line that tells the player the proof slipped. */
export const SLIP_TOLD = /slip|take back to try/i

/* Reference rule, written here apart from GameFlow: a *sound* one-move proof
   is what chapters.validation.test.ts demands of every puzzle's opening —
   mate; a material win (the game's own materialAdvantage) that survives
   every reply; a piece placed where no reply takes it; a king goal reached by
   castling. The proof is lost when no legal move is a sound proof. */
function reached(c: Chess, puzzle: PuzzleScene): boolean {
  const g = puzzle.goal
  if (g.kind === 'mate') return c.isCheckmate()
  if (g.kind === 'pieceOn') {
    const p = c.get(g.square)
    return Boolean(p && p.color === g.color && p.type === g.pieceType)
  }
  return materialAdvantage(c, puzzle.playerColor) >= g.minCp
}

function sound(after: Chess, move: Move, puzzle: PuzzleScene): boolean {
  const g = puzzle.goal
  if (g.kind === 'mate') return true
  if (g.kind === 'pieceOn') {
    if (g.pieceType === 'k') return move.san.startsWith('O-O')
    return !after.moves({ verbose: true }).some((r) => r.to === g.square && r.captured)
  }
  return after.moves({ verbose: true }).every((r) => {
    after.move(r)
    const kept = materialAdvantage(after, puzzle.playerColor) >= g.minCp
    after.undo()
    return kept
  })
}

function soundProofExists(fen: string, puzzle: PuzzleScene): boolean {
  const c = new Chess(fen)
  if (c.turn() !== puzzle.playerColor) return false
  return c.moves({ verbose: true }).some((m) => {
    c.move(m)
    const ok = reached(c, puzzle) && sound(c, m, puzzle)
    c.undo()
    return ok
  })
}

describe('puzzle slip feedback', () => {
  it(`all puzzles (${SEEDSET})`, async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    const rows: unknown[] = []
    for (const [ch, chapter] of PLAYABLE_CHAPTERS.entries()) {
      for (const [sc, scene] of chapter.scenes.entries()) {
        if (scene.type !== 'puzzle') continue
        const puzzle = scene as PuzzleScene
        const rng = seedRandom(`${SEEDSET}:slip:${puzzle.id}`)
        installVirtualClock()
        const start = new Chess(puzzle.fen)
        const wrong = start.moves({ verbose: true }).filter((m) => {
          start.move(m)
          const ok = reached(start, puzzle)
          start.undo()
          return !ok
        })
        for (let i = wrong.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1))
          ;[wrong[i], wrong[j]] = [wrong[j]!, wrong[i]!]
        }
        for (const t of wrong.slice(0, SLIPS_PER_PUZZLE)) {
          let latest: ChessUiPayload | null = null
          const flow = new GameFlow(PLAYABLE_CHAPTERS, {
            onSceneChange: () => {},
            onChessUpdate: (p) => {
              latest = p
            },
            onChapterComplete: () => {},
            onCampaignFinished: () => {},
          })
          ;(flow as unknown as { board: unknown }).board = {
            draw() {}, setInteraction() {}, setOrientation() {}, setCheckSquare() {}, setSkin() {}, showLegalFrom() {}, clearSelection() {}, setSelection() {},
          }
          flow.highestUnlockedChapter = ch
          flow.jumpToScene(ch, sc)
          flow.tryPlayerMove(t.from as Square, t.to as Square, t.promotion as PieceSymbol | undefined)
          const internals = flow as unknown as { aiThinking: boolean }
          for (let k = 0; k < 40; k++) {
            if (flow.chess.turn() === puzzle.playerColor && !internals.aiThinking) break
            if (flow.chess.isGameOver()) break
            await vi.advanceTimersByTimeAsync(700)
          }
          await vi.advanceTimersByTimeAsync(700)
          /* The turn's last emit fires while aiThinking is still set; the screen
             settles on the next emit, so read the settled state. */
          ;(flow as unknown as { emitChess(): void }).emitChess()
          const guide = (latest as ChessUiPayload | null)?.boardGuide ?? ''
          rows.push({
            id: puzzle.id,
            move: t.san,
            lost: !flow.chess.isGameOver() && !soundProofExists(flow.chess.fen(), puzzle),
            solved: flow.canAdvance(),
            gameOver: flow.chess.isGameOver(),
            told: SLIP_TOLD.test(guide),
            guide,
          })
        }
      }
    }
    mkdirSync(OUT, { recursive: true })
    writeFileSync(`${OUT}/slip.json`, JSON.stringify(rows))
    vi.useRealTimers()
  })
})
