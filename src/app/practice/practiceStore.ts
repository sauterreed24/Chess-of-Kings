/**
 * "Practice your mistakes": the moves that cost the player most, kept as positions to solve.
 * Has its own localStorage key and never touches the campaign save.
 */
import { Chess } from 'chess.js'
import type { MatchHistoryEntry } from '../../types'
import { costlyCandidates } from '../recap/costliestMoment'
import type { JudgeFn } from './judgeHost'

export const PRACTICE_KEY = 'calculus-of-kings-practice-v1'

/** A costly-looking move from a finished game, not yet checked by the engine. */
export interface Suspect {
  fen: string
  /** The move the player made. */
  played: string
  rival: string
  /** Full-move number in that game; absent when only a slice of it was kept. */
  moveNo?: number
  /** The rival's move that led here. */
  before?: { fen: string; san: string }
}

export interface Mistake extends Suspect {
  best: string
  /** Centipawns for the player after the best move, and after the one played. */
  bestCp: number
  playedCp: number
  /** Clean solves in a row, and when to ask again. */
  solved: number
  due: number
}

export interface PracticeState {
  suspects: Suspect[]
  mistakes: Mistake[]
  /** Games finished before this feature existed have been read. */
  readPast?: boolean
}

export interface FinishedGame {
  sanLog: readonly string[]
  evalTrace: readonly number[]
  /** `history[k]` is the position before ply k. */
  history: readonly string[]
  playerColor: 'w' | 'b'
  rival: string
}

const MAX_SUSPECTS = 60
const MAX_MISTAKES = 80
const PER_GAME = 3
const DAY = 86_400_000
/** Days until a position returns after its first, second… clean solve; then it is retired. */
const REST_DAYS = [3, 10]
/** What a move must cost to be worth practicing, and how close to the best is good enough. */
export const COSTLY_CP = 150
export const CLOSE_CP = 60
export const MATE_BOUND = 29_000

/** What a move costs (or cost), in words. */
export function costWords(bestCp: number, cp: number, past = false): string {
  if (cp <= -MATE_BOUND) return past ? 'allowed a forced mate' : 'allows a forced mate'
  if (bestCp >= MATE_BOUND) return past ? 'missed a forced mate' : 'misses a forced mate'
  const pawns = Math.max(1, Math.round((bestCp - cp) / 100))
  return `${past ? 'cost' : 'costs'} about ${pawns >= 9 ? 'a queen' : pawns === 1 ? 'a pawn' : `${pawns} pawns`}`
}

const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 120

function legal(fen: string, san: string): boolean {
  try {
    new Chess(fen).move(san)
    return true
  } catch {
    return false
  }
}

const isSuspect = (s: Suspect) => !!s && text(s.fen) && text(s.played) && text(s.rival)

/** Storage can be damaged. Checked when a position is about to be used: checking all of them would slow the start. */
const playable = (s: Suspect & { best?: string }) =>
  legal(s.fen, s.played) && (!s.before || legal(s.before.fen, s.before.san)) && (s.best === undefined || legal(s.fen, s.best))

export function loadPractice(): PracticeState {
  try {
    const raw = JSON.parse(localStorage.getItem(PRACTICE_KEY) ?? '{}') as Partial<PracticeState>
    const list = <T extends Suspect>(v: T[] | undefined) => (Array.isArray(v) ? v.filter(isSuspect) : [])
    return {
      suspects: list(raw.suspects),
      mistakes: list(raw.mistakes).filter(
        (m) => text(m.best) && [m.bestCp, m.playedCp, m.solved, m.due].every(Number.isFinite),
      ),
      readPast: raw.readPast === true,
    }
  } catch {
    return { suspects: [], mistakes: [] }
  }
}

export function savePractice(state: PracticeState): void {
  try {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(state))
  } catch {
    /* private mode or full: practice still works until the page closes */
  }
}

export function clearPractice(): void {
  try {
    localStorage.removeItem(PRACTICE_KEY)
  } catch {
    /* private mode */
  }
}

function addSuspects(state: PracticeState, found: Suspect[]): void {
  const known = new Set([...state.suspects, ...state.mistakes].map((s) => s.fen))
  for (const s of found) {
    if (known.has(s.fen)) continue
    known.add(s.fen)
    state.suspects.push(s)
  }
  state.suspects.splice(0, state.suspects.length - MAX_SUSPECTS)
}

/** Note the moves of a finished game that look costliest. */
export function noteGame(state: PracticeState, game: FinishedGame): void {
  const { sanLog, history } = game
  addSuspects(
    state,
    costlyCandidates(sanLog, game.evalTrace, game.playerColor, COSTLY_CP)
      .slice(0, PER_GAME)
      .flatMap(({ ply, san }) => {
        const fen = history[ply]
        const prior = history[ply - 1]
        if (!fen) return []
        return {
          fen,
          played: san,
          rival: game.rival,
          moveNo: Math.floor(ply / 2) + 1,
          ...(prior ? { before: { fen: prior, san: sanLog[ply - 1]! } } : {}),
        }
      }),
  )
}

/**
 * Games finished before this feature kept only the few moves around their turning point, and
 * not the player's color. In the campaign the player is always White; duels are left out.
 */
export function notePastGames(state: PracticeState, history: readonly MatchHistoryEntry[], games = 16): void {
  if (state.readPast) return
  state.readPast = true
  const found: Suspect[] = []
  for (const entry of history.filter((h) => h.mode === 'match' && h.replaySans && h.replayStartFen).slice(-games)) {
    try {
      const chess = new Chess(entry.replayStartFen)
      let before: Suspect['before']
      for (const san of entry.replaySans!) {
        const fen = chess.fen()
        if (chess.turn() === 'w' && before) found.push({ fen, played: san, rival: entry.opponentLabel, before })
        before = { fen, san }
        chess.move(san)
      }
    } catch {
      /* an unreadable slice teaches nothing */
    }
  }
  addSuspects(state, found)
}

/** Check the newest suspect with the engine. True when it proved a mistake worth practicing. */
export async function checkNextSuspect(state: PracticeState, judge: JudgeFn, now = Date.now()): Promise<boolean> {
  const s = state.suspects.at(-1)
  if (!s) return false
  if (!playable(s)) {
    state.suspects.pop()
    return false
  }
  const { best, moves } = await judge(s.fen, [s.played], true)
  const at = state.suspects.indexOf(s)
  if (at < 0) return false
  state.suspects.splice(at, 1)
  const played = moves[0]
  if (!best || !played || best.san === played.san) return false
  const missedMate = best.cp >= MATE_BOUND && played.cp < MATE_BOUND
  /* The better move must have changed the game: not one more slip in a lost
     position, nor a slower win in a won one. */
  if (!missedMate && (best.cp - played.cp < COSTLY_CP || best.cp < -250 || played.cp > 250)) return false
  state.mistakes.push({ ...s, best: best.san, bestCp: best.cp, playedCp: played.cp, solved: 0, due: now })
  state.mistakes.splice(0, state.mistakes.length - MAX_MISTAKES)
  return true
}

/** What to practice now: positions that are due, newest first; if none are, those due soonest. */
export function practiceQueue(state: PracticeState, now: number, size: number): Mistake[] {
  const due = state.mistakes.filter((m) => m.due <= now).reverse()
  const later = state.mistakes.filter((m) => m.due > now).sort((a, b) => a.due - b.due)
  const queue: Mistake[] = []
  for (const m of due.length ? due : later) {
    if (queue.length === size) break
    if (playable(m)) queue.push(m)
    else state.mistakes = state.mistakes.filter((x) => x !== m)
  }
  /* Only damaged ones were due. */
  return due.length && !queue.length ? practiceQueue(state, now, size) : queue
}

export const dueCount = (state: PracticeState, now = Date.now()) => state.mistakes.filter((m) => m.due <= now).length

/** Record a try. A clean solve rests the position for longer each time; the third retires it. */
export function recordTry(state: PracticeState, m: Mistake, clean: boolean, now = Date.now()): void {
  /* Practicing ahead of time does not hurry a position into retirement. */
  if (clean && m.due > now) return
  m.solved = clean ? m.solved + 1 : 0
  const rest = clean ? REST_DAYS[m.solved - 1] : 1
  if (rest === undefined) state.mistakes = state.mistakes.filter((x) => x !== m)
  /* A little under whole days, so "tomorrow" does not depend on the hour. */
  else m.due = now + rest * DAY - DAY / 3
}
