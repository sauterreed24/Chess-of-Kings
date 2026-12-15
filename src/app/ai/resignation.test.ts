import { describe, expect, it } from 'vitest'
import { loneKingFacingMajor, materialBalanceFromFen, piecesFromFen, rivalShouldResign } from './resignation'

const lost = [-1400, -1400, -1400]

describe('rival resignation rule', () => {
  it('resigns only after three straight turns a queen or more down, confirmed lost', () => {
    expect(rivalShouldResign({ rivalToMoveMaterial: [-1400, -1400], piecesExcludingKings: 3, confirmEvalCp: -1500 })).toBe(false)
    expect(rivalShouldResign({ rivalToMoveMaterial: lost, piecesExcludingKings: 3, confirmEvalCp: -1500 })).toBe(true)
    expect(rivalShouldResign({ rivalToMoveMaterial: [-1400, -1400, -1400, -400], piecesExcludingKings: 3, confirmEvalCp: -1500 })).toBe(false)
    expect(rivalShouldResign({ rivalToMoveMaterial: [-1400, -800, -1400], piecesExcludingKings: 3, confirmEvalCp: -1500 })).toBe(false)
  })

  it('fights on when the confirming search sees counterplay', () => {
    expect(rivalShouldResign({ rivalToMoveMaterial: lost, piecesExcludingKings: 3, confirmEvalCp: -300 })).toBe(false)
    expect(rivalShouldResign({ rivalToMoveMaterial: lost, piecesExcludingKings: 3, confirmEvalCp: 29_000 })).toBe(false)
  })

  it('fights on in the middlegame, even a queen down', () => {
    expect(rivalShouldResign({ rivalToMoveMaterial: lost, piecesExcludingKings: 9, confirmEvalCp: -1500 })).toBe(false)
    expect(rivalShouldResign({ rivalToMoveMaterial: lost, piecesExcludingKings: 8, confirmEvalCp: -1500 })).toBe(true)
  })

  it('reads material and pieces from FEN', () => {
    const fen = '7k/8/8/8/8/8/8/R2QK3 w - - 0 40'
    expect(materialBalanceFromFen(fen, 'b')).toBe(-1400)
    expect(materialBalanceFromFen(fen, 'w')).toBe(1400)
    expect(piecesFromFen(fen)).toBe(2)
    expect(materialBalanceFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w')).toBe(0)
  })
})

describe('a lone king facing a rook resigns', () => {
  const rookUp = [-500, -500, -500]
  const lone = [true, true, true]

  it('after three turns with only its king against a rook, when the search agrees', () => {
    expect(rivalShouldResign({ rivalToMoveMaterial: rookUp, rivalLoneKingVsMajor: lone, piecesExcludingKings: 1, confirmEvalCp: -576 })).toBe(true)
    expect(rivalShouldResign({ rivalToMoveMaterial: rookUp, rivalLoneKingVsMajor: [false, true, true], piecesExcludingKings: 1, confirmEvalCp: -576 })).toBe(false)
    expect(rivalShouldResign({ rivalToMoveMaterial: rookUp, piecesExcludingKings: 1, confirmEvalCp: -576 })).toBe(false)
  })

  it('fights on when the rook is about to fall', () => {
    expect(rivalShouldResign({ rivalToMoveMaterial: rookUp, rivalLoneKingVsMajor: lone, piecesExcludingKings: 1, confirmEvalCp: 15 })).toBe(false)
  })

  it('reads a lone king and the opposing queen or rook from FEN', () => {
    expect(loneKingFacingMajor('8/8/2k5/8/8/2K5/2R5/8 b - - 0 1', 'b')).toBe(true)
    expect(loneKingFacingMajor('8/8/2k5/8/8/2K5/2Q5/8 b - - 0 1', 'b')).toBe(true)
    expect(loneKingFacingMajor('8/8/2k5/8/8/2K5/2R5/8 w - - 0 1', 'w')).toBe(false) /* White is not alone */
    expect(loneKingFacingMajor('8/8/2k5/8/6P1/2K2B2/8/8 b - - 0 1', 'b')).toBe(false) /* bishop and pawn: play on */
    expect(loneKingFacingMajor('8/8/2k5/2p5/8/2K5/2R5/8 b - - 0 1', 'b')).toBe(false) /* a pawn left */
  })
})
