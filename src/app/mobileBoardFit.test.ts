import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import {
  COMPACT_MEDIA_QUERY,
  applyMobileBoardFit,
  boardRevealDelta,
  createMobileBoardFitController,
  isCompactViewport,
} from './mobileBoardFit'

function mockRect(el: HTMLElement, rect: Partial<DOMRect>) {
  const full: DOMRect = {
    x: rect.left ?? 0,
    y: rect.top ?? 0,
    width: rect.width ?? 100,
    height: rect.height ?? 40,
    top: rect.top ?? 0,
    left: rect.left ?? 0,
    right: (rect.left ?? 0) + (rect.width ?? 100),
    bottom: (rect.top ?? 0) + (rect.height ?? 40),
    toJSON: () => ({}),
  }
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(full)
}

describe('mobileBoardFit', () => {
  let originalMatchMedia: PropertyDescriptor | undefined

  beforeEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
    originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => ({
        matches: false,
        media: '',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
        onchange: null,
      })),
    })
  })

  afterEach(() => {
    if (originalMatchMedia) Object.defineProperty(window, 'matchMedia', originalMatchMedia)
  })

  it('treats short landscape windows as compact', () => {
    expect(COMPACT_MEDIA_QUERY).toContain('(max-height: 620px)')
  })

  it('isCompactViewport reflects matchMedia', () => {
    vi.mocked(window.matchMedia).mockReturnValue({
      matches: true,
      media: COMPACT_MEDIA_QUERY,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    } as MediaQueryList)
    expect(isCompactViewport()).toBe(true)
  })

  it('sets --mobile-board-max on compact board scenes', () => {
    vi.mocked(window.matchMedia).mockReturnValue({
      matches: true,
      media: COMPACT_MEDIA_QUERY,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    } as MediaQueryList)

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })

    document.body.innerHTML = `
      <div id="lab-overlay" class="lab-overlay lab-overlay--active"></div>
      <section id="screen-play" class="screen-play--board-scene">
        <div class="instrument-frame">
          <div id="board-stage" class="board-stage">
            <div class="captured-row captured-row--bot"></div>
            <div class="board-wrap"></div>
          </div>
          <div class="move-ledger-wrap"><div class="move-ledger"></div></div>
          <div class="board-tools"></div>
          <div class="instrument-toggles"></div>
        </div>
      </section>
    `

    const playScreen = document.querySelector<HTMLElement>('#screen-play')!
    const boardStage = document.querySelector<HTMLElement>('#board-stage')!
    const labOverlay = document.querySelector<HTMLElement>('#lab-overlay')!
    const boardWrap = boardStage.querySelector<HTMLElement>('.board-wrap')!
    const ledgerWrap = document.querySelector<HTMLElement>('.move-ledger-wrap')!
    const boardTools = document.querySelector<HTMLElement>('.board-tools')!
    const toggles = document.querySelector<HTMLElement>('.instrument-toggles')!
    const capturedBot = boardStage.querySelector<HTMLElement>('.captured-row--bot')!

    mockRect(boardWrap, { top: 180, width: 320, height: 320 })
    mockRect(ledgerWrap, { height: 48 })
    mockRect(boardTools, { height: 36 })
    mockRect(toggles, { height: 28 })
    mockRect(capturedBot, { height: 18 })

    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
      const node = el as HTMLElement
      if (node.id === 'screen-play') {
        return { paddingBottom: '20' } as CSSStyleDeclaration
      }
      if (node.classList.contains('instrument-frame')) {
        return { paddingBottom: '12' } as CSSStyleDeclaration
      }
      return { fontSize: '20', paddingBottom: '0' } as CSSStyleDeclaration
    })

    applyMobileBoardFit({ playScreen, boardStage, labOverlay })

    const boardMax = playScreen.style.getPropertyValue('--mobile-board-max')
    expect(boardMax).toMatch(/px$/)
    expect(parseInt(boardMax, 10)).toBeGreaterThan(100)
  })

  it('clears --mobile-board-max on desktop', () => {
    vi.mocked(window.matchMedia).mockReturnValue({
      matches: false,
      media: COMPACT_MEDIA_QUERY,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    } as MediaQueryList)

    document.body.innerHTML = `
      <div id="lab-overlay" class="lab-overlay lab-overlay--active"></div>
      <section id="screen-play" class="screen-play--board-scene">
        <div id="board-stage"><div class="board-wrap"></div></div>
      </section>
    `

    const playScreen = document.querySelector<HTMLElement>('#screen-play')!
    playScreen.style.setProperty('--mobile-board-max', '320px')
    const boardStage = document.querySelector<HTMLElement>('#board-stage')!
    const labOverlay = document.querySelector<HTMLElement>('#lab-overlay')!

    applyMobileBoardFit({ playScreen, boardStage, labOverlay })
    expect(playScreen.style.getPropertyValue('--mobile-board-max')).toBe('')
  })

  it('remeasures after the compact board stack settles', () => {
    vi.mocked(window.matchMedia).mockReturnValue({
      matches: true,
      media: COMPACT_MEDIA_QUERY,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    } as MediaQueryList)
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })

    document.body.innerHTML = `
      <div id="lab-overlay" class="lab-overlay lab-overlay--active"></div>
      <section id="screen-play" class="screen-play--board-scene">
        <div id="board-stage"><div class="board-wrap"></div></div>
      </section>
    `
    const playScreen = document.querySelector<HTMLElement>('#screen-play')!
    const boardStage = document.querySelector<HTMLElement>('#board-stage')!
    const boardWrap = boardStage.querySelector<HTMLElement>('.board-wrap')!
    const labOverlay = document.querySelector<HTMLElement>('#lab-overlay')!
    let boardTop = 700
    vi.spyOn(boardWrap, 'getBoundingClientRect').mockImplementation(() => ({
      x: 20,
      y: boardTop,
      width: 350,
      height: 350,
      top: boardTop,
      left: 20,
      right: 370,
      bottom: boardTop + 350,
      toJSON: () => ({}),
    }))
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback)
      return frames.length
    })

    const controller = createMobileBoardFitController({ playScreen, boardStage, labOverlay })
    controller.apply()
    frames.shift()?.(0)
    expect(playScreen.style.getPropertyValue('--mobile-board-max')).toBe('')

    boardTop = 180
    frames.shift()?.(16)
    expect(playScreen.style.getPropertyValue('--mobile-board-max')).toBe('376px')
  })

  it('fits the board inside the visible scroll band, wherever it is scrolled', () => {
    vi.mocked(window.matchMedia).mockReturnValue({
      matches: true,
      media: COMPACT_MEDIA_QUERY,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    } as MediaQueryList)
    /* Landscape phone: the play screen scrolls between the lab bar (y=109) and
       the bottom of a 342px viewport. The duel lab had scrolled the board to
       y=0, which used to read as "no chrome above" and sized it 326px. */
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 750 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 342 })
    document.body.innerHTML = `
      <div id="lab-overlay" class="lab-overlay lab-overlay--active"></div>
      <section id="screen-play" class="screen-play--board-scene" style="overflow-y: auto">
        <div id="board-stage"><div class="board-wrap"></div></div>
      </section>
    `
    const playScreen = document.querySelector<HTMLElement>('#screen-play')!
    const boardStage = document.querySelector<HTMLElement>('#board-stage')!
    const boardWrap = boardStage.querySelector<HTMLElement>('.board-wrap')!
    const labOverlay = document.querySelector<HTMLElement>('#lab-overlay')!
    mockRect(playScreen, { top: 109, height: 233, width: 750 })

    for (const top of [0, 116, 300]) {
      mockRect(boardWrap, { top, width: 312, height: 312 })
      applyMobileBoardFit({ playScreen, boardStage, labOverlay })
      /* 342 - 109 - 16 */
      expect(playScreen.style.getPropertyValue('--mobile-board-max')).toBe('217px')
    }
  })

  it('detach removes listeners and clears board max variable', () => {
    const playScreen = document.createElement('section')
    playScreen.id = 'screen-play'
    const boardStage = document.createElement('div')
    boardStage.id = 'board-stage'
    const labOverlay = document.createElement('div')
    labOverlay.id = 'lab-overlay'
    document.body.append(playScreen, boardStage, labOverlay)

    playScreen.style.setProperty('--mobile-board-max', '300px')
    const controller = createMobileBoardFitController({ playScreen, boardStage, labOverlay })
    controller.attach()
    controller.detach()
    expect(playScreen.style.getPropertyValue('--mobile-board-max')).toBe('')
  })
})

/* Rects measured live (Playwright) on the shipped layout; band = #screen-play under the lab bar. */
describe('boardRevealDelta (the rival dossier stays in view while the board fits)', () => {
  it('360x640 after Dismiss: scrolls back up so the dossier sits 6 px under the bar', () => {
    /* Dossier 9 (under the 0-59 bar), marble 293-560, nothing else asked. */
    const d = boardRevealDelta([59, 640], { top: 293, bottom: 560 }, 9)
    expect(d).toBe(-56)
    expect(9 - d).toBe(65)
    expect(560 - d).toBeLessThanOrEqual(640)
  })

  it('390x844: an in-view board and dossier do not move', () => {
    expect(boardRevealDelta([59, 844], { top: 418, bottom: 715 }, 177)).toBe(0)
  })

  it('when both cannot fit, the marble wins (bottom on the band, dossier as close as it gets)', () => {
    /* 360x640 with the restored-game strip: the dossier would need the marble 8 px past the fold. */
    const d = boardRevealDelta([59, 640], { top: 420, bottom: 698 }, 115)
    expect(d).toBe(58)
    expect(698 - d).toBe(640)
  })

  it('desktop 1280x800: the ledger-end reveal is limited so the dossier is not scrolled under the header', () => {
    /* From scrollTop 0 the ledger end asked for 278 px, which put the dossier at 19 (bar ends 124). */
    const d = boardRevealDelta([124, 800], { top: 545, bottom: 943 }, 297, 278)
    expect(d).toBe(167)
    expect(297 - d).toBe(130)
    expect(943 - d).toBeLessThanOrEqual(800)
  })

  it('without a dossier (puzzles, lessons) the layout reveal is unchanged', () => {
    expect(boardRevealDelta([124, 800], { top: 545, bottom: 943 }, undefined, 278)).toBe(278)
    expect(boardRevealDelta([59, 640], { top: 380, bottom: 700 })).toBe(60)
    expect(boardRevealDelta([59, 640], { top: 20, bottom: 300 })).toBe(-39)
  })

  it('a marble taller than the band keeps its top ranks in view rather than its bottom', () => {
    expect(boardRevealDelta([59, 400], { top: 100, bottom: 500 }, 20)).toBe(41)
    expect(boardRevealDelta([59, 400], { top: 100, bottom: 500 })).toBe(41)
  })
})
