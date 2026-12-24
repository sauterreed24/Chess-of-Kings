import { describe, expect, it } from 'vitest'
import { moveInsightFor, type MoveInsightMove } from './moveInsight'

function insight(move: MoveInsightMove, halfMoveCount = 1, materialAfterCp = 0) {
  return moveInsightFor({
    move,
    halfMoveCount,
    materialAfterCp,
    playerColor: 'w',
    mode: 'match',
  })
}

describe('move insight', () => {
  it('coaches center pawn claims', () => {
    expect(insight({ san: 'e4', from: 'e2', to: 'e4', piece: 'p' })).toMatch(/Center claimed/)
  })

  it('coaches minor-piece development', () => {
    expect(insight({ san: 'Nf3', from: 'g1', to: 'f3', piece: 'n' })).toMatch(/Minor piece developed/)
  })

  it('warns on early queen moves', () => {
    expect(insight({ san: 'Qh5', from: 'd1', to: 'h5', piece: 'q' }, 3)).toMatch(/Queen too early/)
  })

  it('warns on opening wing pawn drift', () => {
    expect(insight({ san: 'a4', from: 'a2', to: 'a4', piece: 'p' }, 3)).toMatch(/Edge pawn early/)
  })

  it('coaches castling as king safety', () => {
    expect(insight({ san: 'O-O', from: 'e1', to: 'g1', piece: 'k' }, 9)).toMatch(/King housed/)
  })

  it('threads active rival doctrine into compact move feedback', () => {
    expect(moveInsightFor({
      move: { san: 'e4', from: 'e2', to: 'e4', piece: 'p' },
      halfMoveCount: 1,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
      opponentKey: 'c1-match-amara',
    })).toMatch(/Amara's symmetry/)

    expect(moveInsightFor({
      move: { san: 'Nf3', from: 'g1', to: 'f3', piece: 'n' },
      halfMoveCount: 3,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
      opponentKey: 'c1-match-lukas',
    })).toMatch(/Lukas's theory/)

    expect(moveInsightFor({
      move: { san: 'Nf3', from: 'g1', to: 'f3', piece: 'n' },
      halfMoveCount: 3,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
      opponentKey: 'c1-match-edred',
    })).toMatch(/Edred's attack/)

    expect(moveInsightFor({
      move: { san: 'O-O', from: 'e1', to: 'g1', piece: 'k' },
      halfMoveCount: 9,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
      opponentKey: 'c1-match-marius',
    })).toMatch(/Marius's structure/)

    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 16,
      materialAfterCp: 20,
      playerColor: 'w',
      mode: 'match',
      quality: 'ok',
      opponentKey: 'c1-match-demetrios',
    })).toMatch(/Demetrios's office/)

    expect(moveInsightFor({
      move: { san: 'e4', from: 'e2', to: 'e4', piece: 'p' },
      halfMoveCount: 1,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
      opponentKey: 'c1-boss',
    })).toMatch(/court's synthesis/)

    expect(moveInsightFor({
      move: { san: 'e4', from: 'e2', to: 'e4', piece: 'p' },
      halfMoveCount: 1,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'duel',
      opponentKey: 'rowan-gambit',
    })).toMatch(/Rowan's fire/)

    expect(moveInsightFor({
      move: { san: 'Nf3', from: 'g1', to: 'f3', piece: 'n' },
      halfMoveCount: 3,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'duel',
      opponentKey: 'vega-italian',
    })).toMatch(/Vega's pressure/)

    expect(moveInsightFor({
      move: { san: 'O-O', from: 'e1', to: 'g1', piece: 'k' },
      halfMoveCount: 9,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'duel',
      opponentKey: 'alexion-mentor',
    })).toMatch(/Alexion's law/)

    expect(moveInsightFor({
      move: { san: 'Be7', from: 'f8', to: 'e7', piece: 'b' },
      halfMoveCount: 8,
      materialAfterCp: 0,
      playerColor: 'b',
      mode: 'duel',
      opponentKey: 'kallistos-law',
    })).toMatch(/Kallistos's prophylaxis/)

    expect(moveInsightFor({
      move: { san: 'e4', from: 'e2', to: 'e4', piece: 'p' },
      halfMoveCount: 1,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
      opponentKey: 'c4-match-nysa',
    })).toMatch(/Nysa's frontier/)

    expect(moveInsightFor({
      move: { san: 'Nf3', from: 'g1', to: 'f3', piece: 'n' },
      halfMoveCount: 3,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'duel',
      opponentKey: 'cassian-paradox',
    })).toMatch(/Cassian's paradox/)
  })

  it('names fianchetto development as delayed ownership', () => {
    expect(insight({ san: 'Bg2', from: 'f1', to: 'g2', piece: 'b' }, 3)).toMatch(/Fianchetto set/)
    expect(moveInsightFor({
      move: { san: 'Bg2', from: 'f1', to: 'g2', piece: 'b' },
      halfMoveCount: 3,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
      opponentKey: 'c4-match-nysa',
    })).toMatch(/Nysa's frontier/)
  })

  it('adds duel-mode doctrine nudges when heuristics are quiet', () => {
    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 14,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'duel',
      opponentKey: 'kallistos-law',
    })).toMatch(/Duel midgame.*Kallistos's prophylaxis/)

    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 5,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'duel',
      opponentKey: 'alexion-mentor',
    })).toMatch(/Duel clock.*Alexion's law/)
  })

  it('keeps graded ok/good duel tips above generic doctrine nudges', () => {
    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 10,
      materialAfterCp: 20,
      playerColor: 'w',
      mode: 'duel',
      quality: 'ok',
      opponentKey: 'alexion-mentor',
    })).toMatch(/Held against Alexion's law/)

    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 10,
      materialAfterCp: 40,
      playerColor: 'w',
      mode: 'duel',
      quality: 'good',
      opponentKey: 'kallistos-law',
    })).toMatch(/Sound\. Convert/)
  })

  it('distinguishes sound and unsafe captures', () => {
    expect(insight({ san: 'Bxd5', from: 'c4', to: 'd5', piece: 'b', captured: 'p' }, 9, 120)).toMatch(/Material won/)
    expect(insight({ san: 'Bxd5', from: 'c4', to: 'd5', piece: 'b', captured: 'p' }, 9, -120)).toMatch(/Position worsened/)
  })

  it('warns on speculative checks', () => {
    expect(insight({ san: 'Qh5+', from: 'd1', to: 'h5', piece: 'q' }, 7, 0)).toMatch(/concrete follow-up/)
  })

  it('surfaces quality verdicts for quiet brilliant moves and blunders', () => {
    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 18,
      materialAfterCp: 240,
      playerColor: 'w',
      mode: 'match',
      quality: 'brilliant',
    })).toMatch(/Brilliant\. Keep/)

    expect(moveInsightFor({
      move: { san: 'Kh2', from: 'g1', to: 'h2', piece: 'k' },
      halfMoveCount: 18,
      materialAfterCp: -260,
      playerColor: 'w',
      mode: 'match',
      quality: 'blunder',
    })).toMatch(/line broke/)
  })

  it('keeps ordinary sound moves alive with a next-question prompt', () => {
    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 16,
      materialAfterCp: 20,
      playerColor: 'w',
      mode: 'duel',
      quality: 'ok',
    })).toMatch(/Improve worst piece/)
  })

  it('lets strong quality verdicts override capture material heuristics', () => {
    expect(moveInsightFor({
      move: { san: 'Bxd5', from: 'c4', to: 'd5', piece: 'b', captured: 'p' },
      halfMoveCount: 9,
      materialAfterCp: -120,
      playerColor: 'w',
      mode: 'match',
      quality: 'brilliant',
    })).toMatch(/Brilliant\. Keep/)

    expect(moveInsightFor({
      move: { san: 'Qxg7', from: 'd4', to: 'g7', piece: 'q', captured: 'p' },
      halfMoveCount: 11,
      materialAfterCp: 140,
      playerColor: 'w',
      mode: 'match',
      quality: 'blunder',
    })).toMatch(/line broke/)
  })

  it('keeps decisive late-game verdicts while quieting ordinary late moves', () => {
    expect(moveInsightFor({
      move: { san: 'Qh7#', from: 'h5', to: 'h7', piece: 'q' },
      halfMoveCount: 42,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
    })).toMatch(/Mate sealed/)

    expect(moveInsightFor({
      move: { san: 'Re1', from: 'a1', to: 'e1', piece: 'r' },
      halfMoveCount: 42,
      materialAfterCp: 240,
      playerColor: 'w',
      mode: 'match',
      quality: 'brilliant',
    })).toMatch(/Brilliant\. Keep/)

    expect(moveInsightFor({
      move: { san: 'e4', from: 'e2', to: 'e4', piece: 'p' },
      halfMoveCount: 42,
      materialAfterCp: 0,
      playerColor: 'w',
      mode: 'match',
    })).toBeNull()
  })
})
