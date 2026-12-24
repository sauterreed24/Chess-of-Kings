import { afterEach, describe, expect, it, vi } from 'vitest'
import { Chess } from 'chess.js'
import type { MatchHistoryEntry } from '../../types'
import { judgeMoves } from '../../chess/judgeMoves'
import type { Judgement } from '../../chess/judgeMoves'
import {
  checkNextSuspect, clearPractice, dueCount, loadPractice, noteGame, notePastGames, practiceQueue, PRACTICE_KEY,
  recordTry, savePractice,
} from './practiceStore'
import type { Mistake, PracticeState } from './practiceStore'

const DAY = 86_400_000
const empty = (): PracticeState => ({ suspects: [], mistakes: [] })
function game(sans: string[]) {
  const chess = new Chess()
  const history = [chess.fen()]
  for (const san of sans) {
    chess.move(san)
    history.push(chess.fen())
  }
  return { sanLog: sans, history }
}
const FOOL = game(['f3', 'e5', 'g4', 'Qh4#'])
const mistake = (over: Partial<Mistake> = {}): Mistake => ({
  fen: FOOL.history[2]!, played: 'g4', rival: 'Edred', best: 'Nc3', bestCp: -60, playedCp: -30_000, solved: 0, due: 0, ...over,
})

afterEach(() => localStorage.clear())

describe('noteGame', () => {
  it('keeps the costliest moves with the rival move that led to them', () => {
    const state = empty()
    noteGame(state, { ...FOOL, evalTrace: [-40, -30, -1200, -1200], playerColor: 'w', rival: 'Edred' })
    expect(state.suspects).toEqual([
      { fen: FOOL.history[2], played: 'g4', rival: 'Edred', moveNo: 2, before: { fen: FOOL.history[1], san: 'e5' } },
    ])
  })
  it('asks about a position only once', () => {
    const state = empty()
    const played = { ...FOOL, evalTrace: [-40, -30, -1200, -1200], playerColor: 'w' as const, rival: 'Edred' }
    noteGame(state, played)
    noteGame(state, played)
    expect(state.suspects).toHaveLength(1)
  })
})

describe('notePastGames', () => {
  const entry = (over: Partial<MatchHistoryEntry> = {}): MatchHistoryEntry => ({
    id: 'x', timestamp: 1, mode: 'match', sourceId: 's', opponentId: 's', opponentLabel: 'Edred', outcome: 'loss', moves: 4,
    styleGrade: 'D', turningPointSan: 'g4', replaySans: FOOL.sanLog, replayStartFen: FOOL.history[0], ...over,
  })
  it('reads campaign games once, as White, and leaves duels alone', () => {
    const state = empty()
    notePastGames(state, [entry(), entry({ mode: 'duel', replayStartFen: FOOL.history[1], replaySans: ['e5', 'g4'] })])
    expect(state.suspects.map((s) => s.played)).toEqual(['g4'])
    state.suspects = []
    notePastGames(state, [entry()])
    expect(state.suspects).toEqual([])
  })
  it('skips a slice that does not replay', () => {
    const state = empty()
    notePastGames(state, [entry({ replaySans: ['Qh9'] }), entry({ replayStartFen: 'nonsense' })])
    expect(state.suspects).toEqual([])
  })
})

describe('checkNextSuspect', () => {
  const suspect = { fen: FOOL.history[2]!, played: 'g4', rival: 'Edred' }
  const verdict = (bestCp: number, playedCp: number, best = 'Nc3'): Judgement => ({
    best: { san: best, cp: bestCp, reply: null }, moves: [{ san: 'g4', cp: playedCp, reply: null }],
  })
  const check = async (v: Judgement) => {
    const state: PracticeState = { suspects: [suspect], mistakes: [] }
    const proved = await checkNextSuspect(state, async () => v, 5)
    expect(state.suspects).toEqual([])
    return proved ? state.mistakes[0] : null
  }
  it('keeps a move that changed the game, due at once', async () => {
    expect(await check(verdict(20, -300))).toMatchObject({ best: 'Nc3', bestCp: 20, playedCp: -300, solved: 0, due: 5 })
    expect(await check(verdict(30_000, 900))).toBeTruthy()
  })
  it('drops cheap slips, lost positions, wins that stayed won, and the best move itself', async () => {
    expect(await check(verdict(20, -80))).toBeNull()
    expect(await check(verdict(-500, -900))).toBeNull()
    expect(await check(verdict(900, 400))).toBeNull()
    expect(await check(verdict(20, -300, 'g4'))).toBeNull()
  })
  it('the real engine sees that g4 loses to a mate', async () => {
    const state: PracticeState = { suspects: [suspect], mistakes: [] }
    expect(await checkNextSuspect(state, async (fen, sans, best) => judgeMoves(fen, sans, best, 3000))).toBe(true)
    expect(state.mistakes[0]!.playedCp).toBeLessThan(-29_000)
  })
})

describe('coming back', () => {
  it('rests a clean solve longer each time, then retires it', () => {
    const m = mistake()
    const state = { suspects: [], mistakes: [m] }
    recordTry(state, m, true, 0)
    expect(m.due).toBeGreaterThan(2 * DAY)
    expect(dueCount(state, 0)).toBe(0)
    recordTry(state, m, true, m.due)
    expect(m.solved).toBe(2)
    recordTry(state, m, true, m.due)
    expect(state.mistakes).toEqual([])
  })
  it('brings a miss back tomorrow and starts its count again', () => {
    const m = mistake({ solved: 2 })
    recordTry({ suspects: [], mistakes: [m] }, m, false, 0)
    expect(m).toMatchObject({ solved: 0 })
    expect(m.due).toBeLessThan(DAY)
    expect(m.due).toBeGreaterThan(0)
  })
  it('practicing ahead does not hurry a position along', () => {
    const m = mistake({ solved: 1, due: DAY })
    recordTry({ suspects: [], mistakes: [m] }, m, true, 0)
    expect(m).toMatchObject({ solved: 1, due: DAY })
  })
  it('asks what is due first, else what is due soonest', () => {
    const [a, b, c] = [mistake({ due: 9 }), mistake({ due: 1 }), mistake({ due: 5 })]
    expect(practiceQueue({ suspects: [], mistakes: [a, b, c] }, 5, 8)).toEqual([c, b])
    expect(practiceQueue({ suspects: [], mistakes: [a, b, c] }, 0, 2)).toEqual([b, c])
  })
})

describe('storage', () => {
  it('survives a reload and drops what it cannot trust', () => {
    savePractice({ suspects: [], mistakes: [mistake()], readPast: true })
    expect(loadPractice()).toEqual({ suspects: [], mistakes: [mistake()], readPast: true })
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ suspects: 4, mistakes: [null, mistake({ best: '' }), mistake()] }))
    expect(loadPractice().mistakes).toHaveLength(1)
    localStorage.setItem(PRACTICE_KEY, '{oops')
    expect(loadPractice()).toEqual(empty())
    clearPractice()
    expect(localStorage.getItem(PRACTICE_KEY)).toBeNull()
  })
  it('does not throw when storage is refused', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
    expect(() => savePractice(empty())).not.toThrow()
  })
})

describe('damaged storage', () => {
  it('drops only the records that cannot be played', () => {
    const good = mistake({ before: { fen: FOOL.history[1]!, san: 'e5' } })
    savePractice({
      suspects: [],
      mistakes: [
        mistake({ best: 'Qxh8' }), mistake({ played: 'Kd8' }), good, mistake({ before: { fen: 'nonsense', san: 'e5' } }),
        mistake({ before: { fen: FOOL.history[1]!, san: 'Ke4' } }),
      ],
    })
    const state = loadPractice()
    expect(practiceQueue(state, 1, 8)).toEqual([good])
    expect(state.mistakes).toEqual([good])
  })
  it('passes over a suspect that cannot be played', async () => {
    const state = { ...empty(), suspects: [{ fen: 'nonsense', played: 'e4', rival: 'Edred' }] }
    expect(await checkNextSuspect(state, vi.fn())).toBe(false)
    expect(state.suspects).toEqual([])
  })
})
