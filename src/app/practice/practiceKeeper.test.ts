import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Judgement } from '../../chess/judgeMoves'
import { createPracticeKeeper } from './practiceKeeper'
import { savePractice } from './practiceStore'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const quiet: Judgement = { best: null, moves: [] }

function keeperWith(suspects: number) {
  const played = ['e4', 'd4', 'c4'].slice(0, suspects)
  savePractice({ suspects: played.map((san) => ({ fen: START, played: san, rival: 'Amara' })), mistakes: [], readPast: true })
  const host = { judge: vi.fn(async () => quiet), offThread: true, stop: vi.fn() }
  return { host, keeper: createPracticeKeeper(host) }
}

afterEach(() => localStorage.clear())

describe('the practice worker', () => {
  it('stays while the screen is open and goes when it closes', async () => {
    const { host, keeper } = keeperWith(2)
    await keeper.check(() => true, () => {})
    expect(host.judge).toHaveBeenCalledTimes(2)
    expect(host.stop).not.toHaveBeenCalled()
    keeper.rest()
    expect(host.stop).toHaveBeenCalledTimes(1)
  })

  it('goes after the running check when the screen closes in the middle', async () => {
    const { host, keeper } = keeperWith(3)
    let open = true
    let answer = () => {}
    host.judge.mockImplementationOnce(() => new Promise((resolve) => (answer = () => resolve(quiet))))
    const checking = keeper.check(() => open, () => {})
    await vi.waitFor(() => expect(host.judge).toHaveBeenCalled())
    open = false
    keeper.rest()
    expect(host.stop).not.toHaveBeenCalled()
    answer()
    await checking
    expect(host.stop).toHaveBeenCalledTimes(1)
    expect(keeper.state.suspects.length).toBeGreaterThan(0)
  })
})
