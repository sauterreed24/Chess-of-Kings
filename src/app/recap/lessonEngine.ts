import { Chess } from 'chess.js'
import { PERSONA_NODES_PER_MS } from '../../chess/ai'
import { searchFen } from '../../chess/engine'
import type { LessonEngine } from './costliestMoment'

/** Fixed node budget per lesson search: the same verdict on every device. */
export const RECAP_VERIFY_NODES = 6000
/** Candidates re-checked per finished game. */
export const RECAP_VERIFY_CANDIDATES = 5
/** Mate score matching the engine's side-to-move convention. */
const CHECKMATE_SCORE = -30_000

/**
 * The recap's engine: fixed node budgets and a fresh table, so the lesson
 * depends only on the game. Wall-clock is a generous safety net (4× the
 * reference phone's time) that only binds on very slow devices.
 */
export function createLessonEngine(nodes = RECAP_VERIFY_NODES): LessonEngine {
  const search = (fen: string, spectrum: boolean) =>
    searchFen(fen, {
      maxDepth: 64,
      targetNodes: nodes,
      maxTimeMs: Math.ceil((nodes / PERSONA_NODES_PER_MS) * 4),
      spectrum,
      freshTable: true,
    })
  const isHardTerminal = (probe: Chess) =>
    probe.isCheckmate() || probe.isStalemate() || probe.isInsufficientMaterial()
  const scorePosition = (fen: string): number | null => {
    try {
      const probe = new Chess(fen)
      if (probe.isCheckmate()) return CHECKMATE_SCORE
      if (probe.isStalemate() || probe.isInsufficientMaterial()) return 0
      return search(fen, false).score
    } catch {
      return null
    }
  }
  return {
    scoreRoots(fen) {
      try {
        const probe = new Chess(fen)
        return search(fen, true).rootMoves.map((r) => {
          const played = probe.move({ from: r.from, to: r.to, promotion: r.promotion })
          probe.undo()
          return { san: played.san, score: r.score }
        })
      } catch {
        return null
      }
    },
    scorePosition,
    scoreBest(fen) {
      try {
        const probe = new Chess(fen)
        if (isHardTerminal(probe)) return null
        const res = search(fen, false)
        if (!res.move) return null
        const played = probe.move({ from: res.move.from, to: res.move.to, promotion: res.move.promotion })
        return played ? { san: played.san, score: res.score } : null
      } catch {
        return null
      }
    },
    scoreAlternative(fen, excludeSan) {
      try {
        const probe = new Chess(fen)
        if (isHardTerminal(probe)) return null
        for (const r of search(fen, true).rootMoves) {
          const played = probe.move({ from: r.from, to: r.to, promotion: r.promotion })
          if (!played) continue
          const afterFen = probe.fen()
          probe.undo()
          if (played.san === excludeSan) continue
          const replyScore = scorePosition(afterFen)
          if (replyScore === null) return null
          return { san: played.san, score: -replyScore }
        }
        return null
      } catch {
        return null
      }
    },
  }
}
