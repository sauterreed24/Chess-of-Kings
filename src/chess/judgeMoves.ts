/**
 * Scores moves for "Practice your mistakes" on fixed node budgets, so a position is judged
 * the same on every device.
 */
import { Chess } from 'chess.js'
import { PERSONA_NODES_PER_MS } from './ai'
import { searchFen } from './engine'

export const JUDGE_NODES = 20_000
const MATE_CP = 30_000

export interface JudgedMove {
  san: string
  /** Centipawns after the move, for the side that made it. */
  cp: number
  /** The rival's best answer, or null when the move ends the game. */
  reply: string | null
}

export interface Judgement {
  /** The engine's own choice (only when asked for). */
  best: JudgedMove | null
  moves: JudgedMove[]
}

function search(fen: string, nodes: number) {
  return searchFen(fen, {
    maxDepth: 64,
    targetNodes: nodes,
    maxTimeMs: Math.ceil((nodes / PERSONA_NODES_PER_MS) * 4),
    freshTable: true,
  })
}

function judgeMove(fen: string, san: string, nodes: number): JudgedMove {
  const chess = new Chess(fen)
  const played = chess.move(san).san
  if (chess.isCheckmate()) return { san: played, cp: MATE_CP, reply: null }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { san: played, cp: 0, reply: null }
  const { move, score } = search(chess.fen(), nodes)
  return { san: played, cp: -score, reply: move ? chess.move(move).san : null }
}

export function judgeMoves(fen: string, sans: readonly string[], withBest = false, nodes = JUDGE_NODES): Judgement {
  let best: JudgedMove | null = null
  if (withBest) {
    const { move } = search(fen, nodes)
    if (move) best = judgeMove(fen, new Chess(fen).move(move).san, nodes)
  }
  return { best, moves: sans.map((san) => (best?.san === san ? best : judgeMove(fen, san, nodes))) }
}
