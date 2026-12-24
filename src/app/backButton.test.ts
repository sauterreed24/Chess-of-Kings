import { describe, expect, it, vi } from 'vitest'
import { attachBackButton } from './backButton'

function setup(state: unknown = null) {
  vi.useFakeTimers()
  const win = new EventTarget() as unknown as Window
  const history = { state, pushState: vi.fn((s: unknown) => void (history.state = s)), back: vi.fn() }
  Object.assign(win, { history, setTimeout: globalThis.setTimeout })
  const open: string[] = []
  const dismiss = vi.fn(() => void open.pop())
  attachBackButton(win, { isOpen: () => open.length > 0, dismiss })
  const press = () => {
    win.dispatchEvent(new Event('click'))
    vi.runAllTimers()
  }
  const back = () => {
    win.dispatchEvent(new Event('popstate'))
    vi.runAllTimers()
  }
  return { open, history, dismiss, press, back, win }
}

describe('Back button', () => {
  it('adds nothing to the history while nothing is open', () => {
    const { press, history } = setup()
    press()
    expect(history.pushState).not.toHaveBeenCalled()
  })

  it('steps out of one open thing per press, then leaves', () => {
    const { open, press, back, history, dismiss } = setup()
    open.push('passage')
    press()
    open.push('sheet')
    press()
    expect(history.pushState).toHaveBeenCalledTimes(1)
    back()
    expect(open).toEqual(['passage'])
    back()
    expect(open).toEqual([])
    expect(dismiss).toHaveBeenCalledTimes(2)
    expect(history.back).not.toHaveBeenCalled()
  })

  it('goes on to the previous page when everything was closed another way', () => {
    const { open, press, back, history, dismiss } = setup()
    open.push('sheet')
    press()
    open.pop()
    press()
    back()
    expect(dismiss).not.toHaveBeenCalled()
    expect(history.back).toHaveBeenCalledTimes(1)
  })

  it('knows its own entry again after a reload', () => {
    const { open, press, back, history, dismiss } = setup({ cok: 1 })
    open.push('passage')
    press()
    expect(history.pushState).not.toHaveBeenCalled()
    back()
    expect(dismiss).toHaveBeenCalledTimes(1)
  })

  it('is ready for a board that opened by itself, and after a drag, which has no click', () => {
    const { open, back, history, dismiss, win } = setup()
    open.push('board')
    vi.runAllTimers()
    expect(history.pushState).toHaveBeenCalledTimes(1)
    back()
    expect(dismiss).toHaveBeenCalledTimes(1)
    open.push('board')
    win.dispatchEvent(new Event('pointerup'))
    vi.runAllTimers()
    expect(history.pushState).toHaveBeenCalledTimes(2)
  })
})
