import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { Judgement } from '../../chess/judgeMoves'
import { movesToJudge, noteFor, replayMoves, reviewOrder, standingWords, studyPly } from './reviewGame'
import type { ReviewGame } from './reviewGame'

function game(sans: string, over: Partial<ReviewGame> = {}): ReviewGame {
  const chess = new Chess()
  const history = [chess.fen()]
  const sanLog = sans.split(' ')
  for (const san of sanLog) history.push((chess.move(san), chess.fen()))
  return { sanLog, history, evalTrace: sanLog.map(() => 0), playerColor: 'w', rival: 'Amara', result: 'Checkmate.', lesson: null, canStudy: true, won: false, ...over }
}
const judged = (best: [string, number], played: [string, number], reply: string | null = 'Nf6'): Judgement => ({
  best: { san: best[0], cp: best[1], reply: 'Nc6' },
  moves: [{ san: played[0], cp: played[1], reply }],
})
const G = game('e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#')

describe('game review', () => {
  it('looks at the player’s own moves, the likeliest mistakes first', () => {
    expect(reviewOrder({ ...G, evalTrace: [20, 20, 10, 10, -400, -400, 1200] })).toEqual([4, 0, 2, 6])
    expect(reviewOrder({ ...G, playerColor: 'b' })).toEqual([1, 3, 5])
  })

  it('says what a move cost and what was better', () => {
    expect(noteFor(G, 2, undefined)).toBeNull()
    expect(noteFor(G, 2, { best: null, moves: [] })).toBeNull()
    expect(noteFor(G, 2, judged(['Nf3', 40], ['Nf3', 40]))).toMatchObject({ tone: 'best', better: null })
    expect(noteFor(G, 2, judged(['Nf3', 40], ['Qh5', 0]))).toMatchObject({ tone: 'fine', text: 'A good move.' })
    expect(noteFor(G, 2, judged(['Nf3', 40], ['Qh5', -40]))).toMatchObject({ tone: 'fine', better: { san: 'Nf3' }, lesson: null })
    expect(noteFor(G, 2, judged(['Nf3', 40], ['Qh5', -160]))).toEqual({
      tone: 'slip',
      text: 'It cost about 2 pawns. Better was Nf3.',
      better: { san: 'Nf3', reply: 'Nc6' },
      lesson: '2. Qh5 cost about 2 pawns — the archive preferred Nf3.',
    })
    expect(noteFor(G, 2, judged(['Nf3', 40], ['Qh5', -30_000]))).toMatchObject({ tone: 'bad', text: 'It allowed a forced mate, starting with Nf6. Better was Nf3.' })
    expect(noteFor(G, 2, judged(['Nf3', 29_990], ['Qh5', 100]))).toMatchObject({ tone: 'bad', text: 'It missed a forced mate. Better was Nf3.' })
  })

  it('does not scold in a decided game', () => {
    expect(noteFor(G, 2, judged(['Nf3', 1800], ['Qh5', 1000]))!.tone).toBe('fine')
    expect(noteFor(G, 2, judged(['Nf3', 29_990], ['Qh5', 1500]))!.tone).toBe('fine')
    expect(noteFor(G, 2, judged(['Nf3', -1000], ['Qh5', -1800]))!.tone).toBe('fine')
  })

  it('repeats the verdict sheet’s lesson word for word, unless a deeper look finds it wrong', () => {
    const lesson = { ply: 2, line: '2. Qh5 cost about 1.4 pawns — the archive preferred Nf3.', better: 'Nf3' }
    const g = { ...G, lesson }
    const look = (best: [string, number], played: number, taught: number): Judgement => ({
      best: { san: best[0], cp: best[1], reply: 'Nc6' },
      moves: [{ san: 'Qh5', cp: played, reply: 'Nc6' }, { san: 'Nf3', cp: taught, reply: 'd6' }],
    })
    expect(reviewOrder(g)[0]).toBe(2)
    expect(movesToJudge(g, 2)).toEqual(['Qh5', 'Nf3'])
    expect(movesToJudge(g, 4)).toEqual(['Bc4'])
    expect(noteFor(g, 2, undefined)).toBeNull()
    expect(noteFor(g, 2, { best: null, moves: [] }), 'could not be judged').toMatchObject({ text: lesson.line, better: { san: 'Nf3' } })
    expect(noteFor(g, 2, look(['Bc4', 60], -100, 40))).toEqual({ tone: 'bad', text: lesson.line, better: { san: 'Nf3', reply: 'd6' }, lesson: lesson.line })
    /* The taught move is worse than the one played, or no better. */
    expect(noteFor(g, 2, look(['d3', -335], -564, -802))).toMatchObject({ text: 'It cost about 2 pawns. Better was d3.', better: { san: 'd3' } })
    expect(noteFor(g, 2, look(['Nf3', 40], 30, 40))).toMatchObject({ tone: 'fine' })
  })

  it('never scolds the move that won, even where the engine sees a draw', () => {
    const stalemate = judged(['Qh5', 1500], ['Qxf7#', 0], null)
    expect(noteFor({ ...G, won: true }, 6, stalemate)).toMatchObject({ tone: 'best', text: 'The move that won the game.' })
    expect(noteFor(G, 6, stalemate)!.tone).toBe('bad')
  })

  it('plays on from the player’s own turn, never from a win', () => {
    expect([0, 1, 2, 3].map((at) => studyPly(G, at))).toEqual([0, 0, 2, 2])
    expect(studyPly(G, 7)).toBe(6)
    const black = { ...G, playerColor: 'b' as const }
    expect([0, 1, 2, 7].map((at) => studyPly(black, at))).toEqual([null, 1, 1, null])
    expect(studyPly({ ...G, canStudy: false }, 2)).toBeNull()
  })

  it('puts the curve into words from the player’s side', () => {
    const g = { ...G, evalTrace: [20, -150, 500, NaN, 0, 0, 0] }
    expect([0, 1, 2, 3, 4].map((at) => standingWords(g, at))).toEqual(['about level', 'about level', 'you are behind', 'you are far ahead', 'about level'])
    expect(standingWords({ ...g, playerColor: 'b' }, 3)).toBe('you are far behind')
  })

  it('refuses a log that does not fit its positions', () => {
    expect(replayMoves(G)).toHaveLength(7)
    expect(replayMoves({ ...G, sanLog: ['e4', 'Qxh8'] })).toBeNull()
  })
})
