import { describe, expect, it, beforeEach, vi } from 'vitest'
import { clearSave, loadSave, writeSave } from './storage'

describe('storage v3 migration and defaults', () => {
  beforeEach(() => {
    clearSave()
    localStorage.clear()
  })

  it('backfills Lukas and Marius duel unlocks from completed Chapter I scenes', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        version: 3,
        chapterIndex: 1,
        sceneIndex: 0,
        highestUnlockedChapter: 1,
        completedSceneIds: ['c1-match-lukas', 'c1-match-marius', 'c1-match-amara'],
        duelUnlockedOpponentIds: ['amara'],
      }),
    )
    const s = loadSave()
    expect(s?.duelUnlockedOpponentIds).toEqual(expect.arrayContaining(['amara', 'lukas', 'marius']))
  })

  it('sanitizes invalid skin selections', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        cosmetics: { unlockedPieceSkins: ['invalid-skin'], selectedPieceSkin: 'bad' },
      }),
    )
    const s = loadSave()
    expect(s?.cosmetics.selectedPieceSkin).toBe('classic-royal')
    expect(s?.cosmetics.unlockedPieceSkins[0]).toBe('classic-royal')
  })

  it('round-trips v3 save payload', () => {
    const save = loadSave() ?? {
      version: 3 as const,
      chapterIndex: 0,
      sceneIndex: 0,
      highestUnlockedChapter: 0,
      lastScreen: 'title' as const,
      chapter1Complete: false,
      chapter2Complete: false,
      completedSceneIds: [],
      completedPuzzleIds: [],
      stratarchiaUnlocked: false,
      duelUnlockedOpponentIds: ['amara'],
      unlockedDuelVariantIds: ['alexion-mentor'],
      codexUnlocks: [],
      titleUnlocks: [],
      chronicleEchoes: [],
      rankPoints: 42,
      cosmetics: { unlockedPieceSkins: ['classic-royal'], selectedPieceSkin: 'classic-royal' as const },
      tendencies: { flankPawnPushes: 1, earlyQueenMoves: 2, repeatedChecksWithoutGain: 0 },
      matchHistory: [],
      rivalMemory: {},
      ladder: { rating: 800, peak: 800, rated: 0 },
      inProgress: null,
    }
    writeSave(save)
    const loaded = loadSave()
    expect(loaded?.rankPoints).toBe(save.rankPoints)
  })

  it('accepts match history replay snippets when valid', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        matchHistory: [
          {
            id: 'h1',
            timestamp: Date.now(),
            mode: 'duel',
            sourceId: 'alexion-mentor',
            opponentId: 'alexion',
            opponentLabel: 'Alexion',
            outcome: 'win',
            moves: 42,
            styleGrade: 'A',
            turningPointSan: 'Qh7+',
            replaySans: ['Qh7+', 'Kxh7', 'Rh1+'],
            replayStartFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          },
        ],
      }),
    )
    const s = loadSave()
    expect(s?.matchHistory[0]?.replaySans?.length).toBe(3)
    expect(s?.matchHistory[0]?.replayStartFen?.includes(' w ')).toBe(true)
  })

  it('deduplicates and sanitizes string arrays', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        codexUnlocks: [' codex-a ', 'codex-a', 42, '', 'codex-b'],
        cosmetics: {
          unlockedPieceSkins: ['high-contrast'],
          selectedPieceSkin: 'obsidian-neon',
        },
      }),
    )
    const s = loadSave()
    expect(s?.codexUnlocks).toEqual(['codex-a', 'codex-b'])
    expect(s?.cosmetics.unlockedPieceSkins).toContain('obsidian-neon')
  })

  it('loads in-progress snapshot for dev-server restarts', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        inProgress: {
          mode: 'match',
          chapterIndex: 0,
          sceneIndex: 0,
          fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
          history: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
          sanLog: ['e4'],
          sanQuality: ['good'],
          playerColor: 'w',
          calibrationMoves: 0,
          scriptedMoveIndex: 0,
          sceneTendencies: { flankPawnPushes: 0, earlyQueenMoves: 1, repeatedChecksWithoutGain: 0 },
        },
      }),
    )
    const s = loadSave()
    expect(s?.inProgress?.mode).toBe('match')
    expect(s?.inProgress?.sanLog[0]).toBe('e4')
  })

  it('preserves duplicate SAN entries and pads in-progress move quality slots', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        inProgress: {
          mode: 'calibration',
          chapterIndex: 0,
          sceneIndex: 0,
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          history: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
          sanLog: [' Nf3 ', 'Nf6', 'Nf3'],
          sanQuality: ['good'],
          playerColor: 'w',
          calibrationMoves: 0,
          scriptedMoveIndex: 0,
          sceneTendencies: { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 },
        },
      }),
    )
    const s = loadSave()
    expect(s?.inProgress?.sanLog).toEqual(['Nf3', 'Nf6', 'Nf3'])
    expect(s?.inProgress?.sanQuality).toEqual(['good', null, null])
  })

  it('defaults the ladder rating for legacy saves and sanitizes bad values', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({ chapterIndex: 0, sceneIndex: 0 }),
    )
    const legacy = loadSave()
    expect(legacy?.ladder).toEqual({ rating: 800, peak: 800, rated: 0 })

    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        ladder: { rating: 99999, peak: -5, rated: -3.7 },
      }),
    )
    const sanitized = loadSave()
    expect(sanitized?.ladder.rating).toBe(3000)
    expect(sanitized?.ladder.peak).toBeGreaterThanOrEqual(sanitized!.ladder.rating)
    expect(sanitized?.ladder.rated).toBe(0)
  })

  it('round-trips a persisted ladder rating', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        ladder: { rating: 912, peak: 940, rated: 14 },
      }),
    )
    const s = loadSave()
    expect(s?.ladder).toEqual({ rating: 912, peak: 940, rated: 14 })
  })

  it('writeSave does not throw when storage setItem fails', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    expect(() =>
      writeSave({
        version: 3,
        chapterIndex: 0,
        sceneIndex: 0,
        highestUnlockedChapter: 0,
        lastScreen: 'title',
        chapter1Complete: false,
        chapter2Complete: false,
        completedSceneIds: [],
        completedPuzzleIds: [],
        stratarchiaUnlocked: false,
        duelUnlockedOpponentIds: [],
        unlockedDuelVariantIds: ['alexion-mentor'],
        codexUnlocks: [],
        titleUnlocks: [],
        chronicleEchoes: [],
        rankPoints: 0,
        cosmetics: { unlockedPieceSkins: ['classic-royal'], selectedPieceSkin: 'classic-royal' },
        tendencies: { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 },
        matchHistory: [],
        rivalMemory: {},
        ladder: { rating: 800, peak: 800, rated: 0 },
        inProgress: null,
      }),
    ).not.toThrow()
    spy.mockRestore()
  })

  it('hydrates rival memory calibration rating with safe defaults', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        rivalMemory: {
          amara: {
            games: 3,
            wins: 1,
            losses: 2,
            draws: 0,
            avgMoves: 40,
            punishedFlankPushes: 0,
            punishedEarlyQueen: 0,
            punishedCheckSpam: 0,
          },
          edred: {
            games: 2,
            wins: 0,
            losses: 2,
            draws: 0,
            avgMoves: 35,
            punishedFlankPushes: 1,
            punishedEarlyQueen: 0,
            punishedCheckSpam: 0,
            calibrationRating: 1780,
          },
        },
      }),
    )
    const s = loadSave()
    expect(s?.rivalMemory.amara?.calibrationRating).toBe(1500)
    expect(s?.rivalMemory.edred?.calibrationRating).toBe(1780)
  })

  it('clearSave does not throw when storage removeItem fails', () => {
    const spy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('privacy mode block')
    })
    expect(() => clearSave()).not.toThrow()
    spy.mockRestore()
  })
})

describe('matchHistory precision (accuracy) forward-compat', () => {
  beforeEach(() => {
    clearSave()
    localStorage.clear()
  })

  const entry = (extra: Record<string, unknown>) => ({
    id: 'e1',
    timestamp: 1,
    mode: 'duel',
    sourceId: 'alexion-mentor',
    opponentId: 'alexion',
    opponentLabel: 'Alexion',
    outcome: 'win',
    moves: 30,
    styleGrade: 'B',
    turningPointSan: 'e4',
    ...extra,
  })

  it('loads pre-precision entries without the field and keeps them', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({ chapterIndex: 0, sceneIndex: 0, matchHistory: [entry({})] }),
    )
    const s = loadSave()
    expect(s?.matchHistory).toHaveLength(1)
    expect('accuracy' in (s!.matchHistory[0]! as object)).toBe(false)
  })

  it('clamps out-of-range precision and drops corrupt values, never crashing', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        matchHistory: [
          entry({ id: 'a', accuracy: 350.7 }),
          entry({ id: 'b', accuracy: -12 }),
          entry({ id: 'c', accuracy: 'ninety' }),
          entry({ id: 'd', accuracy: 76.4 }),
        ],
      }),
    )
    const s = loadSave()
    expect(s?.matchHistory.map((m) => m.accuracy)).toEqual([100, 0, undefined, 76])
  })

  it('sanitises the optional rating change and turning-point ply', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        matchHistory: [
          entry({ id: 'a', ratingDelta: -14, turningPly: 6 }),
          entry({ id: 'b', ratingDelta: 1e9, turningPly: -3 }),
          entry({ id: 'c', ratingDelta: '12', turningPly: null }),
          entry({ id: 'd' }),
        ],
      }),
    )
    const h = loadSave()!.matchHistory
    expect(h.map((m) => m.ratingDelta)).toEqual([-14, 400, undefined, undefined])
    expect(h.map((m) => m.turningPly)).toEqual([6, 0, undefined, undefined])
    expect('ratingDelta' in h[3]! || 'turningPly' in h[2]!).toBe(false)
  })

  it('clamps negative and fractional chapterIndex/sceneIndex/highestUnlockedChapter safely', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: -3.7,
        sceneIndex: 2.9,
        highestUnlockedChapter: -1,
      }),
    )
    const s = loadSave()
    expect(s?.chapterIndex).toBe(0)
    expect(s?.sceneIndex).toBe(2)
    expect(s?.highestUnlockedChapter).toBe(0)
  })
})

describe('inProgress.scored / study (optional, v0.5.151)', () => {
  const load = (mode: string, extra: Record<string, unknown>) => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        inProgress: { mode, chapterIndex: 0, sceneIndex: 0, fen, history: [fen], sanLog: [], sanQuality: [], ...extra },
      }),
    )
    const s = loadSave()!.inProgress! as unknown as Record<string, unknown>
    return { ...('scored' in s ? { scored: s.scored } : {}), ...('study' in s ? { study: s.study } : {}) }
  }

  it('an older save stays free of both fields', () => {
    expect(load('match', {})).toEqual({})
  })

  it('keeps valid values for matches and duels only', () => {
    expect(load('match', { scored: 'loss', study: true })).toEqual({ scored: 'loss', study: true })
    expect(load('duel', { scored: 'draw' })).toEqual({ scored: 'draw' })
    expect(load('puzzle', { scored: 'loss', study: true })).toEqual({})
  })

  it('drops corrupt values, and a study line without a loss or draw', () => {
    expect(load('match', { scored: 'victory', study: true })).toEqual({})
    expect(load('match', { scored: 1 })).toEqual({})
    expect(load('match', { scored: 'loss', study: 'yes' })).toEqual({ scored: 'loss' })
    expect(load('match', { scored: 'win', study: true })).toEqual({ scored: 'win' })
    expect(load('match', { study: true })).toEqual({})
  })
})
