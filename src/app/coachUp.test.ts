/**
 * Trial `coach-up`: on a phone rival game the coach line (#coach-tip) and the
 * Hint / Take back row sit directly under the board, above the captured tray
 * and the move ledger, so a 390x844 player sees them without scrolling.
 * With the trial off the shell keeps its authored order.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PHONE_LAB_NAV_QUERY, syncCoachUp, syncPhonePuzzleLesson } from './labModal'
import { getShellMarkup } from './shellMarkup'

function stubPhone(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query === PHONE_LAB_NAV_QUERY,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
  }))
}

function mountShell(): HTMLElement {
  document.body.innerHTML = `<div id="app">${getShellMarkup()}</div>`
  return document.getElementById('app')!
}

const q = (sel: string) => document.querySelector<HTMLElement>(sel)!

/** The authored phone order: tray, ledger, tools, toggles, note, tip. */
function expectAuthoredOrder() {
  expect(q('#board-stage').lastElementChild).toBe(q('#captured-bot'))
  expect(q('.move-ledger-wrap').nextElementSibling).toBe(q('.board-tools'))
  expect(q('.board-tools').nextElementSibling).toBe(q('.instrument-toggles'))
  expect(q('#lesson-note').nextElementSibling).toBe(q('#coach-tip'))
}

function expectLifted() {
  const inner = q('#board-stage .board-stage__inner')
  expect(inner.nextElementSibling).toBe(q('.board-tools'))
  expect(q('.board-tools').nextElementSibling).toBe(q('#coach-tip'))
  expect(q('#coach-tip').nextElementSibling).toBe(q('#captured-bot'))
  /* …and still above the move ledger in reading order. */
  expect(q('#coach-tip').compareDocumentPosition(q('.move-ledger-wrap')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
}

describe('syncCoachUp (trial coach-up)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('lifts Hint/Take back and the coach line under the board in a phone rival game', () => {
    stubPhone(true)
    const app = mountShell()
    syncCoachUp(app, true)
    expectLifted()
    expect(q('#btn-hint').closest('#board-stage')).toBe(q('#board-stage'))
    expect(q('#btn-undo').closest('#board-stage')).toBe(q('#board-stage'))
  })

  it('leaves desktop in the authored order even with the trial on', () => {
    stubPhone(false)
    const app = mountShell()
    syncCoachUp(app, true)
    expectAuthoredOrder()
  })

  it('puts them back when the scene is no longer a rival game', () => {
    stubPhone(true)
    const app = mountShell()
    syncCoachUp(app, true)
    expectLifted()
    syncCoachUp(app, false)
    expectAuthoredOrder()
    expect(q('#coach-tip').hasAttribute('data-coach-up')).toBe(false)
  })

  it('resize twin: syncPhonePuzzleLesson restores on a wide screen and lifts again on a phone', () => {
    stubPhone(true)
    const app = mountShell()
    const body = q('#narrative-body')
    syncCoachUp(app, true)
    stubPhone(false)
    syncPhonePuzzleLesson(body)
    expectAuthoredOrder()
    stubPhone(true)
    syncPhonePuzzleLesson(body)
    expectLifted()
  })

  it('keeps keyboard focus on Hint when a resize moves the row', () => {
    stubPhone(true)
    const app = mountShell()
    const hint = q('#btn-hint') as HTMLButtonElement
    hint.hidden = false
    hint.focus()
    expect(document.activeElement).toBe(hint)
    syncCoachUp(app, true)
    expect(document.activeElement).toBe(hint)
    stubPhone(false)
    syncPhonePuzzleLesson(q('#narrative-body'))
    expect(document.activeElement).toBe(hint)
  })

  it('trial off: with no mark, a phone sync leaves the shell byte-identical', () => {
    stubPhone(true)
    const app = mountShell()
    const before = app.innerHTML
    syncCoachUp(app)
    expect(app.innerHTML).toBe(before)
    expectAuthoredOrder()
  })
})
