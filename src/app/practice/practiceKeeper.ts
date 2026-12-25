/** Holds the practice positions for the session, and checks new suspects off the main thread. */
import type { MatchHistoryEntry } from '../../types'
import { createJudgeHost } from './judgeHost'
import type { JudgeHost } from './judgeHost'
import {
  checkNextSuspect,
  clearPractice,
  dueCount,
  loadPractice,
  noteGame,
  notePastGames,
  recordTry,
  savePractice,
} from './practiceStore'
import type { FinishedGame, Mistake, PracticeState } from './practiceStore'

export interface PracticeKeeper {
  readonly state: PracticeState
  readonly judge: JudgeHost['judge']
  /** False when judging would block the page. */
  readonly offThread: boolean
  noteGame(game: FinishedGame): void
  notePast(history: readonly MatchHistoryEntry[]): void
  /** Check suspects one by one until none are left or `wanted` turns false. With `found`, the worker stays until `rest`. */
  check(wanted: () => boolean, found?: () => void): Promise<void>
  record(m: Mistake, clean: boolean): void
  due(): number
  /** Something to practice, or to look through for practice. */
  hasAny(): boolean
  clear(): void
  /** Let the worker go (its search memory with it). */
  rest(): void
}

export function createPracticeKeeper(host: JudgeHost = createJudgeHost()): PracticeKeeper {
  let state = loadPractice()
  let checking: Promise<void> = Promise.resolve()
  let checks = 0
  /* The screen is open and judges with the same worker: a finished check must not stop it. */
  let inUse = false

  const keeper: PracticeKeeper = {
    get state() {
      return state
    },
    get offThread() {
      return host.offThread
    },
    judge: (...args) => {
      inUse = true
      return host.judge(...args)
    },
    noteGame(game) {
      noteGame(state, game)
      savePractice(state)
      /* Without a worker this would stall the verdict: the practice screen does it instead. */
      if (state.suspects.length && host.offThread) {
        void keeper.check(() => true)
      }
    },
    notePast(history) {
      if (state.readPast) return
      notePastGames(state, history)
      savePractice(state)
    },
    check(wanted, found) {
      checks++
      if (found) inUse = true
      checking = checking
        .then(async () => {
          while (state.suspects.length && wanted()) {
            const mine = state
            const proved = await checkNextSuspect(mine, host.judge)
            if (mine !== state) return
            savePractice(state)
            if (proved) found?.()
            /* Let the page breathe when there is no worker. */
            await new Promise((r) => setTimeout(r, host.offThread ? 0 : 40))
          }
        })
        .finally(() => {
          checks--
          if (!checks && !inUse) host.stop()
        })
      return checking
    },
    record(m, clean) {
      recordTry(state, m, clean)
      savePractice(state)
    },
    due: () => dueCount(state),
    hasAny: () => state.mistakes.length + state.suspects.length > 0,
    clear() {
      state = { suspects: [], mistakes: [], readPast: true }
      clearPractice()
      host.stop()
    },
    rest() {
      inUse = false
      if (!checks) host.stop()
    },
  }
  return keeper
}
