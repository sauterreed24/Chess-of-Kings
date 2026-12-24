/**
 * Runs `judgeMoves` in a worker of its own: the rival's worker keeps its search memory, and
 * the board never waits. Falls back to this thread when there is no worker.
 */
import { judgeMoves } from '../../chess/judgeMoves'
import type { Judgement } from '../../chess/judgeMoves'

export type JudgeFn = (fen: string, sans: readonly string[], withBest?: boolean) => Promise<Judgement>

export interface JudgeHost {
  judge: JudgeFn
  /** False when there is no worker: judging then blocks the page for a moment. */
  readonly offThread: boolean
  stop(): void
}

export function createJudgeHost(): JudgeHost {
  let worker: Worker | null = null
  let broken = typeof Worker === 'undefined'
  let seq = 0
  const waiting = new Map<number, (result: Judgement | null) => void>()

  const drop = (answer: Judgement | null = null) => {
    worker?.terminate()
    worker = null
    for (const settle of [...waiting.values()]) settle(answer)
    waiting.clear()
  }
  const ensure = (): Worker | null => {
    if (broken || worker) return worker
    try {
      worker = new Worker(new URL('../../chess/workers/aiSearch.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      broken = true
      return null
    }
    worker.onmessage = (e: MessageEvent<{ id: number; judged?: Judgement }>) => {
      const settle = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      settle?.(e.data.judged ?? null)
    }
    worker.onerror = () => {
      broken = true
      drop()
    }
    return worker
  }

  return {
    get offThread() {
      return ensure() !== null
    },
    async judge(fen, sans, withBest = false) {
      const w = ensure()
      if (w) {
        const id = ++seq
        const judged = await new Promise<Judgement | null>((resolve) => {
          /* A worker the platform has killed never answers. */
          const watchdog = setTimeout(() => {
            if (waiting.has(id)) drop()
          }, 15_000)
          waiting.set(id, (result) => {
            clearTimeout(watchdog)
            resolve(result)
          })
          w.postMessage({ id, kind: 'judge', fen, sans, withBest })
        })
        if (judged) return judged
      }
      /* Let the move just played reach the screen first. */
      await new Promise((r) => setTimeout(r, 30))
      return judgeMoves(fen, sans, withBest)
    },
    /* Nobody is waiting for these any more: do not judge them here instead. */
    stop: () => drop({ best: null, moves: [] }),
  }
}
