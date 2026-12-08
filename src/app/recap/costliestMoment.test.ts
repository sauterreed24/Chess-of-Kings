import { describe, expect, it } from 'vitest'
import { costliestLessonLine, costlyCandidates, plyMoveLabel, verifyCostliestMoment } from './costliestMoment'
import { createLessonEngine } from './lessonEngine'

/** The shallow pass alone: the largest candidate, or null. */
const findCostliestMoment = (...args: Parameters<typeof costlyCandidates>) => costlyCandidates(...args)[0] ?? null

describe('costlyCandidates (shallow pass)', () => {
  it('finds the White player\'s worst move (largest own-eval drop)', () => {
    /* White plays plies 0,2,4. White-positive trace: ply 2 drops 30 -> -260
       (a 290cp blunder); ply 4 only slips 10cp. */
    const sanLog = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6']
    const evalTrace = [25, 20, -260, -250, -240, -245]
    const m = findCostliestMoment(sanLog, evalTrace, 'w')
    expect(m).not.toBeNull()
    expect(m!.ply).toBe(2)
    expect(m!.san).toBe('Qh5')
    expect(m!.dropCp).toBe(280) /* before = evalTrace[1]=20, after = -260 */
  })

  it('scores from Black\'s perspective on odd plies', () => {
    const sanLog = ['e4', 'e5', 'Nf3', 'Qf6']
    /* White-positive trace; Black blunders on ply 3 (their eval falls). */
    const evalTrace = [25, 20, 30, 320]
    const m = findCostliestMoment(sanLog, evalTrace, 'b')
    expect(m).not.toBeNull()
    expect(m!.ply).toBe(3) /* Black's move */
    /* before = -evalTrace[2] = -30, after = -320 -> drop 290 */
    expect(m!.dropCp).toBe(290)
  })

  it('ignores the opponent\'s blunders (only grades the player\'s plies)', () => {
    const sanLog = ['e4', 'e5', 'Nf3', 'Nc6']
    /* The big swing is on ply 1 and 2 (opponent White moves for a Black player). */
    const evalTrace = [25, -400, -390, -395]
    const m = findCostliestMoment(sanLog, evalTrace, 'w')
    /* White player; their plies 0 and 2 are near-flat -> no costly move. */
    expect(m).toBeNull()
  })

  it('returns null for a clean game (no drop past the threshold)', () => {
    const sanLog = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']
    const evalTrace = [25, 20, 30, 25, 35, 30]
    expect(findCostliestMoment(sanLog, evalTrace, 'w')).toBeNull()
  })

  it('respects a custom threshold', () => {
    const sanLog = ['e4', 'e5', 'Bc4', 'Nc6']
    const evalTrace = [25, 20, -60, -55] /* ply 2 drops 80cp */
    expect(findCostliestMoment(sanLog, evalTrace, 'w', 120)).toBeNull()
    expect(findCostliestMoment(sanLog, evalTrace, 'w', 70)?.ply).toBe(2)
  })

  it('is defensive against mismatched or empty input', () => {
    expect(findCostliestMoment([], [], 'w')).toBeNull()
    expect(findCostliestMoment(['e4'], [], 'w')).toBeNull()
    expect(findCostliestMoment(['e4', 'e5'], [10], 'w')).toBeNull()
    expect(findCostliestMoment(['e4'], [Number.NaN], 'w')).toBeNull()
  })

  it('never flags White\'s first move (no measurable pre-game baseline)', () => {
    /* A White game from a lopsided start: ply 0 must not be graded, even
       though the post-move eval is far from zero. */
    const sanLog = ['Qxa8', 'e5', 'Nf3', 'Nc6', 'Bc4', 'd6']
    const evalTrace = [900, 880, 890, 885, 895, 890]
    const m = findCostliestMoment(sanLog, evalTrace, 'w')
    expect(m).toBeNull()
  })

  it('formats ply move labels for both colors', () => {
    expect(plyMoveLabel(0)).toBe('1.')
    expect(plyMoveLabel(1)).toBe('1...')
    expect(plyMoveLabel(8)).toBe('5.')
    expect(plyMoveLabel(9)).toBe('5...')
  })
})

describe('verifyCostliestMoment', () => {
  const sanLog = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6']
  /* Stand-in FENs: only the side-to-move field is read here. */
  const fens = sanLog.map((_, i) => `fen${i} ${i % 2 === 0 ? 'w' : 'b'}`).concat('fen8 w')
  /* Shallow trace: ply 2 looks worst (-300), ply 4 a smaller dip, ply 6 flat. */
  const trace = [25, 20, -300, 30, -150, -140, -130, -135]
  const engine = (roots: Record<string, Array<{ san: string; score: number }>>, positions: Record<string, number> = {}) => ({
    scoreRoots: (fen: string) => roots[fen.split(' ')[0]!] ?? null,
    scorePosition: (fen: string) => positions[fen.split(' ')[0]!] ?? null,
  })

  it('drops a trace dip on the archive\'s own best move and teaches the real one', () => {
    const m = verifyCostliestMoment(sanLog, trace, fens, 'w', engine({
      fen2: [{ san: 'Nf3', score: 30 }, { san: 'd4', score: 25 }],
      fen4: [{ san: 'd4', score: 40 }, { san: 'Bb5', score: -210 }],
    }))
    expect(m).not.toBeNull()
    expect(m!.ply).toBe(4)
    expect(m!.preferredSan).toBe('d4')
    expect(m!.dropCp).toBe(250)
    expect(costliestLessonLine(m!)).toBe('3. Bb5 cost about 2.5 pawns — the archive preferred d4.')
  })

  it('counts the fall after the rival\'s actual reply when the spectrum misses it', () => {
    const m = verifyCostliestMoment(sanLog, trace, fens, 'w', engine(
      { fen2: [{ san: 'd4', score: 40 }, { san: 'Nf3', score: 20 }] },
      { fen4: -400 },
    ))
    expect(m?.ply).toBe(2)
    expect(m?.dropCp).toBe(440)
  })

  it('skips positions where the player was not on move', () => {
    const blackToMove = fens.map((f) => f.replace(/ [wb]$/, ' b'))
    expect(verifyCostliestMoment(sanLog, trace, blackToMove, 'w', engine({
      fen2: [{ san: 'd4', score: 40 }, { san: 'Nf3', score: -400 }],
    }))).toBeNull()
  })

  it('a mate that lands after the rival\'s reply reads as an allowed mate', () => {
    const m = verifyCostliestMoment(sanLog, trace, fens, 'w', engine(
      { fen2: [{ san: 'd4', score: 40 }, { san: 'Nf3', score: 0 }] },
      { fen4: -29_995 },
    ))
    expect(m?.allowedMate).toBe(true)
  })

  it('never blames the archive\'s own best move for a fall that was already coming', () => {
    /* "38. Kh2 cost about 9.3 pawns": the only good move, in a lost position. */
    expect(verifyCostliestMoment(sanLog, trace, fens, 'w', engine(
      { fen2: [{ san: 'Nf3', score: -500 }, { san: 'd4', score: -900 }] },
      { fen4: -1200 },
    ))).toBeNull()
  })

  it('stays silent when nothing truly cost a pawn', () => {
    expect(verifyCostliestMoment(sanLog, trace, fens, 'w', engine({
      fen2: [{ san: 'd4', score: 40 }, { san: 'Nf3', score: 0 }],
      fen4: [{ san: 'd4', score: 40 }, { san: 'Bb5', score: -20 }],
    }))).toBeNull()
    expect(verifyCostliestMoment(sanLog, trace, fens, 'w', engine({}))).toBeNull()
  })

  it('names allowed and missed mates instead of a pawn count', () => {
    const allowed = verifyCostliestMoment(sanLog, trace, fens, 'w', engine({
      fen2: [{ san: 'd4', score: 10 }, { san: 'Nf3', score: -29_990 }],
    }))
    expect(allowed?.allowedMate).toBe(true)
    expect(costliestLessonLine(allowed!)).toBe('2. Nf3 allowed a forced mate — the archive preferred d4.')
    const missed = verifyCostliestMoment(sanLog, trace, fens, 'w', engine({
      fen2: [{ san: 'Qxf7#', score: 29_999 }, { san: 'Nf3', score: 50 }],
    }))
    expect(costliestLessonLine(missed!)).toBe('2. Nf3 missed a forced mate — Qxf7# was the finish.')
  })

  it('ranks candidates by the dip after the move or after the reply', () => {
    /* Ply 2 is flat on its own but the reply exposes it. */
    expect(costlyCandidates(['e4', 'e5', 'Nf3', 'Nc6'], [25, 20, 15, -400], 'w')[0]?.ply).toBe(2)
  })

  it('steps back one player move when a trace cliff lands on an already-lost position', () => {
    /* Trace only notices the disaster at ply 4 (Kd2), when the position was
       already lost after ply 2 (c3). Horizon back-step checks ply 2 and names it. */
    const backstepEngine = {
      scoreRoots: () => null,
      scoreBest: (fen: string) => {
        const key = fen.split(' ')[0]
        if (key === 'fen4') return { san: 'Ke2', score: -700 }
        if (key === 'fen2') return { san: 'd4', score: 20 }
        return null
      },
      scorePosition: (fen: string) => {
        const key = fen.split(' ')[0]
        /* Opposite side to move after White's move: +700 for Black = -700 for White. */
        if (key === 'fen5') return 705
        if (key === 'fen6') return -705
        if (key === 'fen3') return 700
        return null
      },
    }
    const delayedTrace = [25, 20, 15, 10, -700, -700, -700, -700]
    const m = verifyCostliestMoment(sanLog, delayedTrace, fens, 'w', backstepEngine)
    expect(m).not.toBeNull()
    expect(m!.ply).toBe(2)
    expect(m!.san).toBe('Nf3')
    expect(m!.preferredSan).toBe('d4')
    expect(m!.dropCp).toBe(720)
  })

  it('verifies an alternative at matched depth when scoreBest initially likes a collapsing move', () => {
    const collapseEngine = {
      scoreRoots: () => null,
      scoreBest: (fen: string) => (fen.startsWith('fen2 ') ? { san: 'Nf3', score: 60 } : null),
      scorePosition: (fen: string) => (fen.startsWith('fen3 ') ? 29_997 : null),
      scoreAlternative: (_fen: string, exclude: string) =>
        exclude === 'Nf3' ? { san: 'd4', score: 80 } : null,
    }
    const m = verifyCostliestMoment(sanLog, trace, fens, 'w', collapseEngine)
    expect(m).not.toBeNull()
    expect(m!.ply).toBe(2)
    expect(m!.preferredSan).toBe('d4')
    expect(m!.allowedMate).toBe(true)

    /* If the best alternative ALSO gets mated at the same depth, stay silent. */
    const alreadyMated = {
      ...collapseEngine,
      scoreAlternative: () => ({ san: 'd4', score: -29_995 }),
    }
    expect(verifyCostliestMoment(sanLog, trace, fens, 'w', alreadyMated)).toBeNull()
  })

  it('back-steps when scoreAlternative confirms the candidate position was already lost', () => {
    const engine = {
      scoreRoots: () => null,
      scoreBest: (fen: string) => {
        const key = fen.split(' ')[0]
        if (key === 'fen4') return { san: 'Bb5', score: 40 }
        if (key === 'fen2') return { san: 'd4', score: 30 }
        return null
      },
      scorePosition: (fen: string) => {
        const key = fen.split(' ')[0]
        if (key === 'fen5') return 29_995 /* White mated after ply 4 */
        if (key === 'fen3') return 800 /* White already lost after ply 2 */
        return null
      },
      scoreAlternative: (fen: string) => (fen.startsWith('fen4 ') ? { san: 'd4', score: -29_995 } : null),
    }
    const delayed = [25, 20, 15, 10, -900, -900, -900, -900]
    const m = verifyCostliestMoment(sanLog, delayed, fens, 'w', engine)
    expect(m?.ply).toBe(2)
    expect(m?.preferredSan).toBe('d4')
  })

  it('createLessonEngine scores checkmate/stalemate honestly and still searches past 50 halfmoves', () => {
    const real = createLessonEngine(1500)
    /* Fool's mate: White is checkmated on turn -> -30000 (not null). */
    expect(real.scorePosition('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toBe(-30_000)
    /* Stalemate -> 0 (not null). */
    expect(real.scorePosition('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBe(0)
    /* Halfmove clock >= 100 ("No move cap" match): scoreBest still returns a move. */
    const bm = real.scoreBest!('4k3/8/8/8/8/8/4Q3/4K3 w - - 102 60')
    expect(bm).not.toBeNull()
  })
})
