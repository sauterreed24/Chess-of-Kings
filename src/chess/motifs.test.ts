import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { detectTacticalMotifs } from './motifs'

describe('tactical motif detection', () => {
  it('detects forks against king plus major target', () => {
    const c = new Chess('4k3/5q2/8/8/4N3/8/8/4K3 w - - 0 1')
    const mv = c.move({ from: 'e4', to: 'd6' })
    const motifs = detectTacticalMotifs(c, mv, 'w')
    expect(motifs.fork).toBe(true)
  })

  it('detects pins and skewers for line pieces', () => {
    const pinBoard = new Chess('4k3/4n3/8/8/8/8/4R3/4K3 w - - 0 1')
    const pinMove = pinBoard.move({ from: 'e2', to: 'e4' })
    expect(detectTacticalMotifs(pinBoard, pinMove, 'w').pin).toBe(true)

    const skewerBoard = new Chess('4q3/4k3/8/8/8/8/8/4R1K1 w - - 0 1')
    const skewerMove = skewerBoard.move({ from: 'e1', to: 'e6' })
    expect(detectTacticalMotifs(skewerBoard, skewerMove, 'w').skewer).toBe(true)
  })

  it('detects forks, pins, skewers, and checks produced by pawn promotions', () => {
    // Pawn promotes to queen on a8, giving check to king on e8 and attacking rook on a2 (fork + kingHunt).
    const qFork = new Chess('4k3/P7/8/8/8/8/r7/4K3 w - - 0 1')
    const qMove = qFork.move({ from: 'a7', to: 'a8', promotion: 'q' })
    const qMotifs = detectTacticalMotifs(qFork, qMove, 'w')
    expect(qMotifs.givesCheck).toBe(true)
    expect(qMotifs.fork).toBe(true)
    expect(qMotifs.kingHunt).toBe(true)

    // Pawn promotes to queen on a8, skewering king on c8 and rook on f8 along rank 8.
    const qSkewer = new Chess('2k2r2/P7/8/8/8/8/8/4K3 w - - 0 1')
    const sMove = qSkewer.move({ from: 'a7', to: 'a8', promotion: 'q' })
    expect(detectTacticalMotifs(qSkewer, sMove, 'w').skewer).toBe(true)

    // Pawn underpromotes to knight on e8, forking king on g7 and rook on c7.
    const nFork = new Chess('8/2r1P1k1/8/8/8/8/8/4K3 w - - 0 1')
    const nMove = nFork.move({ from: 'e7', to: 'e8', promotion: 'n' })
    const nMotifs = detectTacticalMotifs(nFork, nMove, 'w')
    expect(nMotifs.givesCheck).toBe(true)
    expect(nMotifs.fork).toBe(true)
    expect(nMotifs.kingHunt).toBe(true)
  })
})
