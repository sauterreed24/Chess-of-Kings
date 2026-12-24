import { describe, expect, it, beforeEach, vi } from 'vitest'
import { Chess } from 'chess.js'
import { mountApp } from './mountApp'
import { hasSave, clearSave, loadSave } from './storage'
import { CONFIRM_COPY, KEYBOARD_HELP_HEADING } from '../data/strings'
import { PLAYABLE_CHAPTERS } from '../data/chapters'
import { pickDailyCalculus } from './session/dailyCalculus'

describe('mounted app play smoke (maximum-effort flows)', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    document.documentElement.classList.remove('force-reduced-motion')
    vi.restoreAllMocks()
  })

  /* Advance ignores a press within 400 ms of the last (double-tap guard, BI-2):
     step its monotonic clock past it before each scripted press. */
  const realNow = performance.now.bind(performance)
  let skew = 0
  function press(next: HTMLButtonElement) {
    skew += 500
    vi.spyOn(performance, 'now').mockImplementation(() => realNow() + skew)
    next.click()
  }

  function boot() {
    const app = document.createElement('div')
    document.body.appendChild(app)
    mountApp(app)
    return app
  }

  it('paints a carved honor guard on the title plate', () => {
    const app = boot()
    const honor = app.querySelector('#title-honor')!
    expect(honor.querySelectorAll('.title-honor__piece')).toHaveLength(10)
    expect(honor.querySelector('.piece-carve')).toBeTruthy()
  })

  it('inerts shell chrome while lab is open except the lab overlay', { timeout: 10000 }, () => {
    const app = boot()
    const topBar = app.querySelector<HTMLElement>('.top-bar')!
    const title = app.querySelector<HTMLElement>('#screen-title')!

    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()

    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    expect(topBar.inert).toBe(false)
    expect(title.inert).toBe(true)
    expect(app.querySelector('#lab-overlay')?.hasAttribute('inert')).toBe(false)
    expect(app.querySelector('#btn-title')?.closest('.top-bar')?.hasAttribute('inert')).toBe(false)
  })

  it('keeps top nav usable while lab is open and still restores it on exit', () => {
    const app = boot()
    const topBar = app.querySelector<HTMLElement>('.top-bar')!

    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()

    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    expect(topBar.inert).toBe(false)
    expect(topBar.getAttribute('aria-hidden')).toBe('false')
    expect(topBar.classList.contains('top-bar--over-lab')).toBe(true)

    app.querySelector<HTMLButtonElement>('#btn-vestibule')?.click()
    expect(topBar.inert).toBe(false)
    expect(topBar.getAttribute('aria-hidden')).toBe('false')
    expect(topBar.classList.contains('top-bar--over-lab')).toBe(false)
  })

  it('shows chapter progress on the chronicle index', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()

    const progress = app.querySelector('#chapter-progress')
    expect(progress?.textContent).toMatch(/\d+ of \d+ ages inscribed/)
  })

  it('opens keyboard help from title screen and lab bar', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-title-kbdhelp')?.click()
    expect(app.querySelector('#reward-overlay')?.textContent).toContain(KEYBOARD_HELP_HEADING)
    expect(app.querySelector('#reward-overlay .reward-hero')).not.toBeNull()
    app.querySelector<HTMLButtonElement>('#btn-kbdhelp-close')?.click()
    expect(app.querySelector('#reward-overlay')?.classList.contains('hidden')).toBe(true)

    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()
    app.querySelector<HTMLButtonElement>('#btn-lab-kbdhelp')?.click()
    expect(app.querySelector('#reward-overlay')?.classList.contains('hidden')).toBe(false)
  })

  it('gates New chronicle behind confirm when a save exists', async () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    expect(hasSave()).toBe(true)

    app.querySelector<HTMLButtonElement>('#btn-title')?.click()
    app.querySelector<HTMLButtonElement>('#btn-new')?.click()

    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(false)
    expect(app.querySelector('#confirm-overlay')?.textContent).toContain('Begin a new chronicle')

    app.querySelector<HTMLButtonElement>('#btn-confirm-cancel')?.click()
    await Promise.resolve()
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
    expect(hasSave()).toBe(true)

    app.querySelector<HTMLButtonElement>('#btn-new')?.click()
    app.querySelector<HTMLButtonElement>('#btn-confirm-ok')?.click()
    await Promise.resolve()
    const fresh = loadSave()
    expect(fresh?.chapterIndex).toBe(0)
    expect(fresh?.rankPoints).toBe(0)
    expect(fresh?.completedSceneIds).toEqual([])
  })

  it('keeps title and lab preference toggles in sync', () => {
    const app = boot()
    expect(app.querySelector('#btn-title-sfx')?.textContent).toBe('Sound: On')

    app.querySelector<HTMLButtonElement>('#btn-title-sfx')?.click()
    expect(app.querySelector('#btn-title-sfx')?.textContent).toBe('Sound: Off')

    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()
    expect(app.querySelector('#btn-sfx')?.textContent).toBe('Sound: Off')
  })

  it('ignores untrusted programmatic clicks for the ambient sound unlock', () => {
    let constructed = 0
    let resumed = 0
    const original = Object.getOwnPropertyDescriptor(window, 'AudioContext')
    class FakeAudioContext {
      currentTime = 0
      state: 'suspended' | 'running' = 'suspended'
      destination = {}

      constructor() {
        constructed += 1
      }

      resume() {
        resumed += 1
        this.state = 'running'
        return Promise.resolve()
      }

      createOscillator() {
        return {
          type: 'sine' as OscillatorType,
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        }
      }

      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        }
      }
    }

    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: FakeAudioContext,
    })
    try {
      const app = boot()
      expect(constructed).toBe(0)
      app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
      expect(constructed).toBe(0)
      expect(resumed).toBe(0)
    } finally {
      if (original) Object.defineProperty(window, 'AudioContext', original)
      else delete (window as typeof window & { AudioContext?: unknown }).AudioContext
    }
  })

  it('mirrors board guide into the mobile tips drawer during play', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()

    const guide = app.querySelector<HTMLParagraphElement>('#board-guide')!
    const mobile = app.querySelector<HTMLParagraphElement>('#mobile-board-guide')!
    expect(guide.textContent?.length).toBeGreaterThan(0)
    expect(mobile.textContent).toBe(guide.textContent)
  })

  it('pages an unread passage before it advances, and never one already read', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()
    document.documentElement.classList.add('force-reduced-motion')
    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const label = () => app.querySelector('.btn-advance-label')?.textContent
    const progress = () => app.querySelector('#scene-progress')?.textContent
    const body = app.querySelector<HTMLElement>('#narrative-body')!
    /* The text takes focus on entry, not <body> and not the "Chapters" button Enter would press. */
    expect(document.activeElement).toBe(body)

    /* jsdom has no layout: a 700 px passage in a 300 px panel. */
    let height = 700
    Object.defineProperty(body, 'scrollHeight', { configurable: true, get: () => height })
    Object.defineProperty(body, 'clientHeight', { configurable: true, get: () => 300 })
    const scrollBy = vi.fn((o: ScrollToOptions) => {
      body.scrollTop = Math.min(height - 300, body.scrollTop + (o.top ?? 0))
      body.dispatchEvent(new Event('scroll'))
    })
    body.scrollBy = scrollBy as unknown as typeof body.scrollBy
    if (label() === 'Reveal') press(next)
    body.dispatchEvent(new Event('scroll'))
    expect(label()).toBe('Read on')
    expect(next.getAttribute('aria-label')).toBe('Read on: more text below')

    const first = progress()
    press(next)
    expect(scrollBy).toHaveBeenCalledWith({ top: 244, behavior: 'auto' })
    expect(progress()).toBe(first)
    expect(label()).toBe('Read on')
    press(next)
    expect(label()).toBe('Advance')
    expect(progress()).toBe(first)
    height = 300
    press(next)
    expect(progress()).not.toBe(first)
    expect(scrollBy).toHaveBeenCalledTimes(2)

    document.documentElement.classList.remove('force-reduced-motion')

    /* The same passage in a chronicle that has read it: one press goes on. */
    const save = loadSave()!
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({ ...save, sceneIndex: 0, lastScreen: 'play', inProgress: undefined }),
    )
    expect(save.completedSceneIds).toContain(PLAYABLE_CHAPTERS[0]!.scenes[0]!.id)
    document.body.innerHTML = ''
    const again = boot()
    if (!again.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')) {
      again.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
      again.querySelector<HTMLButtonElement>('.chapter-btn')?.click()
    }
    const readBody = again.querySelector<HTMLElement>('#narrative-body')!
    Object.defineProperty(readBody, 'scrollHeight', { configurable: true, get: () => 700 })
    Object.defineProperty(readBody, 'clientHeight', { configurable: true, get: () => 300 })
    const againNext = again.querySelector<HTMLButtonElement>('#btn-next')!
    const againLabel = () => again.querySelector('.btn-advance-label')?.textContent
    expect(again.querySelector('#scene-progress')?.textContent).toBe(first)
    if (againLabel() === 'Reveal') press(againNext)
    readBody.dispatchEvent(new Event('scroll'))
    expect(againLabel()).toBe('Advance')
    press(againNext)
    expect(again.querySelector('#scene-progress')?.textContent).not.toBe(first)
  })

  it('keeps the blocked Advance hint visible on board objectives', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()

    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const tag = app.querySelector<HTMLElement>('#scene-tag')!
    for (let i = 0; i < 8 && !tag.textContent?.startsWith('Calibration'); i += 1) {
      expect(next.disabled).toBe(false)
      press(next)
    }

    expect(tag.textContent).toContain('Calibration')
    expect(tag.style.fontSize).toBe('0.7rem')
    expect(next.disabled).toBe(true)
    expect(app.querySelector('.btn-advance-label')?.textContent).toBe('Prove')
    /* Named by its own text, so the reason it is disabled is read out. */
    expect(next.hasAttribute('aria-label')).toBe(false)
    expect(next.textContent).toMatch(/Prove\s+4 remaining/)
    expect(app.querySelector('#btn-next-hint')?.textContent).toContain('4 remaining')

    app.querySelector<HTMLButtonElement>('[data-square="e2"]')?.click()
    app.querySelector<HTMLButtonElement>('[data-square="e4"]')?.click()
    expect(app.querySelector('#btn-next-hint')?.textContent).toContain('3 remaining')
  })

  it('opens a destination-named confirm when Duel is used from a live board', async () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()
    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const tag = app.querySelector<HTMLElement>('#scene-tag')!
    for (let i = 0; i < 8 && !tag.textContent?.startsWith('Calibration'); i += 1) {
      press(next)
    }
    app.querySelector<HTMLButtonElement>('[data-square="e2"]')?.click()
    app.querySelector<HTMLButtonElement>('[data-square="e4"]')?.click()

    app.querySelector<HTMLButtonElement>('#btn-duel')?.click()
    await vi.waitFor(() => {
      expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(false)
    })
    expect(app.querySelector('#confirm-overlay')?.textContent).toContain(CONFIRM_COPY.leaveLabToDuel.title)
    app.querySelector<HTMLButtonElement>('#btn-confirm-ok')?.click()
    await vi.waitFor(() => {
      expect(app.querySelector('#screen-duel')?.classList.contains('hidden')).toBe(false)
    })
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(false)
  })

  it('reveals active dialogue before advancing to the next passage', async () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()

    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    const label = app.querySelector<HTMLSpanElement>('.btn-advance-label')!
    const progress = app.querySelector<HTMLSpanElement>('#scene-progress')!

    expect(label.textContent).toBe('Reveal')
    expect(progress.textContent).toContain('Passage 1')
    expect(progress.style.fontSize).toBe('0.7rem')
    expect(app.querySelector<HTMLElement>('#play-chapter-label')?.style.fontSize).toBe('0.7rem')

    press(next)
    expect(label.textContent).toBe('Advance')
    expect(progress.textContent).toContain('Passage 1')
    expect(app.querySelector('.narrative-body--revealed')).not.toBeNull()
    expect(app.querySelector<HTMLElement>('.spoken-char')?.style.animation).toBe('none')
    await Promise.resolve()
    expect(app.querySelector('#live-announcer')?.textContent).toContain('Passage fully revealed')

    press(next)
    expect(progress.textContent).toContain('Passage 2')
  })

  it('lets dialogue finish naturally without announcing an explicit reveal', () => {
    vi.useFakeTimers()
    try {
      const app = boot()
      app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
      app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()

      const label = app.querySelector<HTMLSpanElement>('.btn-advance-label')!
      expect(label.textContent).toBe('Reveal')

      vi.advanceTimersByTime(7000)

      expect(label.textContent).toBe('Advance')
      expect(app.querySelector('.narrative-body--revealed')).not.toBeNull()
      expect(app.querySelector('#live-announcer')?.textContent).not.toContain('Passage fully revealed')
    } finally {
      vi.useRealTimers()
    }
  })

  /* Rects at the reveal's measuring moment, per element (jsdom lays nothing out). */
  function stubLayout(compact: boolean, rects: Map<Element, [number, number]>) {
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia')
    const originalH = Object.getOwnPropertyDescriptor(window, 'innerHeight')
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: compact ? 640 : 800 })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: compact && query.includes('700px'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
        onchange: null,
      })),
    })
    /* Rects are given at scrollTop 0 and follow #screen-play's scroll, so a
       reveal that runs twice (scene render + first board paint) lands once. */
    const scroller = document.querySelector<HTMLElement>('#screen-play')!
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const dy = this === scroller ? 0 : scroller.scrollTop
      const [top, bottom] = (rects.get(this) ?? [0, 0]).map((v) => v - dy) as [number, number]
      return { x: 0, y: top, top, bottom, left: 0, right: 100, width: 100, height: bottom - top, toJSON: () => ({}) }
    })
    return () => {
      if (originalMatchMedia) Object.defineProperty(window, 'matchMedia', originalMatchMedia)
      else delete (window as typeof window & { matchMedia?: unknown }).matchMedia
      if (originalH) Object.defineProperty(window, 'innerHeight', originalH)
    }
  }
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) await new Promise((resolve) => window.requestAnimationFrame(resolve))
  }

  function openBoardScene(app: HTMLElement) {
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('.chapter-btn')?.click()
    const next = app.querySelector<HTMLButtonElement>('#btn-next')!
    for (let i = 0; i < 5; i++) press(next)
    return () => press(next)
  }

  it('anchors the board reveal on desktop so the ledger stays in view', async () => {
    const app = boot()
    const q = (s: string) => app.querySelector<HTMLElement>(s)!
    const restore = stubLayout(
      false,
      new Map([
        [q('#screen-play'), [124, 800]],
        [q('#board-stage .board-brass'), [545, 943]],
        [q('#move-ledger'), [1040, 1078]],
      ]),
    )
    try {
      const enter = openBoardScene(app)
      q('#screen-play').scrollTop = 321
      enter()
      await frames(1)
      /* From the top, the ledger's bottom meets the band's bottom (no dossier shown). */
      expect(q('#ai-persona').classList.contains('hidden')).toBe(true)
      expect(q('#screen-play').scrollTop).toBe(1078 - 800)
    } finally {
      restore()
    }
  })

  it('a desktop relief game keeps the dossier just under the lab bar while the board fits (handicap seen)', async () => {
    const app = boot()
    const q = (s: string) => app.querySelector<HTMLElement>(s)!
    /* 1280x800 at scrollTop 0: the ledger-end reveal alone scrolled the dossier to -42. */
    const restore = stubLayout(
      false,
      new Map([
        [q('#screen-play'), [124, 800]],
        [q('#ai-persona'), [297, 327]],
        [q('#board-stage .board-brass'), [545, 943]],
        [q('#move-ledger'), [1040, 1078]],
      ]),
    )
    try {
      const enter = openBoardScene(app)
      enter()
      q('#ai-persona').classList.remove('hidden')
      q('#ai-persona').classList.add('ai-persona--relief')
      await frames(1)
      /* Dossier top lands 6 px under the band (124); the marble's bottom (943 - 167 = 776) still fits in 800. */
      expect(q('#screen-play').scrollTop).toBe(297 - 124 - 6)
    } finally {
      restore()
    }
  })

  it('a desktop rival game without relief keeps the ledger-end reveal (the ledger end meets the fold)', async () => {
    const app = boot()
    const q = (s: string) => app.querySelector<HTMLElement>(s)!
    /* 1280x800 at scrollTop 0: the ledger-end reveal alone scrolled the dossier to -42. */
    const restore = stubLayout(
      false,
      new Map([
        [q('#screen-play'), [124, 800]],
        [q('#ai-persona'), [297, 327]],
        [q('#board-stage .board-brass'), [545, 943]],
        [q('#move-ledger'), [1040, 1078]],
      ]),
    )
    try {
      const enter = openBoardScene(app)
      enter()
      q('#ai-persona').classList.remove('hidden')
      await frames(1)
      /* No handicap to surface: the ledger end meets the band's bottom, as before
         (the Hint row sits just below it, at or past the fold, as on main). */
      expect(q('#screen-play').scrollTop).toBe(1078 - 800)
    } finally {
      restore()
    }
  })

  it('sizes the compact board, then reveals the marble rather than the whole stage', async () => {
    const app = boot()
    const q = (s: string) => app.querySelector<HTMLElement>(s)!
    /* The stage (captured rows) overflows the band; only the marble must fit. */
    const restore = stubLayout(
      true,
      new Map([
        [q('#screen-play'), [59, 640]],
        [q('#board-stage'), [300, 760]],
        [q('#board-stage .board-brass'), [380, 700]],
      ]),
    )
    try {
      const enter = openBoardScene(app)
      q('#screen-play').scrollTop = 40
      enter()
      await frames(3)
      /* 'nearest' for the marble only: its bottom meets the band's (700 - 640). */
      expect(q('#screen-play').scrollTop).toBe(700 - 640)
    } finally {
      restore()
    }
  })

  it('on a phone, Dismiss on the restored-game strip brings the dossier back under the lab bar', async () => {
    const app = boot()
    const q = (s: string) => app.querySelector<HTMLElement>(s)!
    /* 360x640 after the strip collapsed: at scrollTop 116 the dossier sat at 9, under the bar (0-59). */
    const restore = stubLayout(
      true,
      new Map([
        [q('#screen-play'), [59, 640]],
        [q('#ai-persona'), [125, 150]],
        [q('#board-stage .board-brass'), [409, 676]],
      ]),
    )
    try {
      const enter = openBoardScene(app)
      enter()
      q('#ai-persona').classList.remove('hidden')
      await frames(3)
      q('#screen-play').scrollTop = 116
      q('#btn-recovery-dismiss').click()
      q('#ai-persona').classList.remove('hidden')
      await frames(3)
      /* Dossier back at 59 + 6 = 65; the marble's bottom (676 - 60 = 616) still fits in 640. */
      expect(q('#screen-play').scrollTop).toBe(125 - 65)
    } finally {
      restore()
    }
  })

  /* Trial coach-up lifts Hint/Take back and the coach tip under the board (applyChessUi on
     phone rival games); here they are lifted by hand, as syncCoachUp would. */
  function liftCoachUp(app: HTMLElement) {
    const tip = app.querySelector<HTMLElement>('#coach-tip')!
    tip.setAttribute('data-coach-up', '')
    app.querySelector('#captured-bot')!.before(app.querySelector('.board-tools')!, tip)
  }
  const liftedRects = (q: (s: string) => HTMLElement) =>
    new Map<Element, [number, number]>([
      [q('#screen-play'), [59, 640]],
      [q('#ai-persona'), [125, 150]],
      [q('#board-stage .board-brass'), [380, 650]],
      [q('.board-tools'), [656, 700]],
      [q('#coach-tip'), [706, 745]],
    ])

  it('coach-up trial: the reveal fits the lifted Hint row and coach tip, not only the marble', async () => {
    const app = boot()
    const q = (s: string) => app.querySelector<HTMLElement>(s)!
    const restore = stubLayout(true, liftedRects(q))
    try {
      const enter = openBoardScene(app)
      enter()
      liftCoachUp(app)
      q('#ai-persona').classList.remove('hidden')
      await frames(3)
      /* The tip's bottom meets the fold (745 - 105 = 640); the marble alone asked for 10. */
      expect(q('#coach-tip').parentElement).toBe(q('#board-stage'))
      expect(q('#screen-play').scrollTop).toBe(745 - 640)
    } finally {
      restore()
    }
  })

  it('coach-up trial in a relief game: the dossier outranks the tip, the Hint row still fits', async () => {
    const app = boot()
    const q = (s: string) => app.querySelector<HTMLElement>(s)!
    const restore = stubLayout(true, liftedRects(q))
    try {
      const enter = openBoardScene(app)
      enter()
      liftCoachUp(app)
      q('#ai-persona').classList.remove('hidden')
      q('#ai-persona').classList.add('ai-persona--relief')
      await frames(3)
      /* Dossier at 125 - 60 = 65 (6 px under the bar), Hint row bottom 700 - 60 = 640. */
      expect(q('#screen-play').scrollTop).toBe(60)
    } finally {
      restore()
    }
  })

  it('shows storage failure banner when streak persist fails at boot', () => {
    const original = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === 'cok-streak') throw new DOMException('blocked', 'QuotaExceededError')
      return original.call(this, key, value)
    })

    const app = boot()
    expect(app.querySelector('#storage-failure-banner')?.classList.contains('hidden')).toBe(false)
  })

  it('applies reduce-motion override from title settings', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-title-motion')?.click()
    expect(document.documentElement.classList.contains('force-reduced-motion')).toBe(true)
    expect(localStorage.getItem('cok-reduce-motion')).toBe('1')

    app.querySelector<HTMLButtonElement>('#btn-title-motion')?.click()
    expect(document.documentElement.classList.contains('force-reduced-motion')).toBe(false)
  })

  it('Escape dismisses confirm via global shortcut', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('#btn-title')?.click()
    app.querySelector<HTMLButtonElement>('#btn-new')?.click()

    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(false)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(true)
  })

  it('surfaces the Stratarch Rating on the title once rated games exist', () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        chapterIndex: 0,
        sceneIndex: 0,
        lastScreen: 'title',
        ladder: { rating: 845, peak: 870, rated: 6 },
      }),
    )
    const app = boot()
    const rating = app.querySelector<HTMLParagraphElement>('#title-rating')!
    expect(rating.classList.contains('hidden')).toBe(false)
    expect(rating.textContent).toContain('845')
    expect(rating.textContent).toContain('peak 870')
  })

  it('hides the Stratarch Rating until the first rated game', () => {
    clearSave()
    const app = boot()
    const rating = app.querySelector<HTMLParagraphElement>('#title-rating')!
    expect(rating.classList.contains('hidden')).toBe(true)
    expect(rating.textContent).toBe('')
  })

  it('resets chronicle state on confirmed new game', async () => {
    clearSave()
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('#btn-title')?.click()

    app.querySelector<HTMLButtonElement>('#btn-new')?.click()
    app.querySelector<HTMLButtonElement>('#btn-confirm-ok')?.click()
    await Promise.resolve()

    const fresh = loadSave()
    expect(fresh?.chapterIndex).toBe(0)
    expect(fresh?.rankPoints).toBe(0)
    expect(app.querySelector('#screen-chapters')?.classList.contains('hidden')).toBe(false)
    expect(app.querySelector('#chapter-progress')?.textContent).toMatch(/1 of/)
  })

  it('hides title and duel from assistive tech while the chronicle index is active', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()

    const title = app.querySelector<HTMLElement>('#screen-title')!
    const chapters = app.querySelector<HTMLElement>('#screen-chapters')!
    const duel = app.querySelector<HTMLElement>('#screen-duel')!
    expect(title.classList.contains('hidden')).toBe(true)
    expect(title.getAttribute('aria-hidden')).toBe('true')
    expect((title as HTMLElement & { inert?: boolean }).inert).toBe(true)
    expect(duel.classList.contains('hidden')).toBe(true)
    expect(duel.getAttribute('aria-hidden')).toBe('true')
    expect((duel as HTMLElement & { inert?: boolean }).inert).toBe(true)
    expect(chapters.classList.contains('hidden')).toBe(false)
    expect(chapters.getAttribute('aria-hidden')).toBe('false')
    expect((chapters as HTMLElement & { inert?: boolean }).inert).toBe(false)
  })

  it('hides title and chapters from assistive tech while the duel screen is active', () => {
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-enter-archive')?.click()
    app.querySelector<HTMLButtonElement>('#btn-duel')?.click()

    const title = app.querySelector<HTMLElement>('#screen-title')!
    const chapters = app.querySelector<HTMLElement>('#screen-chapters')!
    const duel = app.querySelector<HTMLElement>('#screen-duel')!
    expect(title.classList.contains('hidden')).toBe(true)
    expect(title.getAttribute('aria-hidden')).toBe('true')
    expect((title as HTMLElement & { inert?: boolean }).inert).toBe(true)
    expect(chapters.classList.contains('hidden')).toBe(true)
    expect(chapters.getAttribute('aria-hidden')).toBe('true')
    expect((chapters as HTMLElement & { inert?: boolean }).inert).toBe(true)
    expect(duel.classList.contains('hidden')).toBe(false)
    expect(duel.getAttribute('aria-hidden')).toBe('false')
    expect((duel as HTMLElement & { inert?: boolean }).inert).toBe(false)
  })

  it('gates Daily Calculus behind confirm when a recoverable session exists', async () => {
    const daily = pickDailyCalculus(PLAYABLE_CHAPTERS)
    expect(daily).not.toBeNull()
    const calIdx = PLAYABLE_CHAPTERS[0]!.scenes.findIndex((s) => s.type === 'calibration')
    expect(calIdx).toBeGreaterThanOrEqual(0)
    const chess = new Chess()
    const startFen = chess.fen()
    chess.move('e4')
    const fen = chess.fen()

    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        version: 3,
        chapterIndex: 0,
        sceneIndex: calIdx,
        highestUnlockedChapter: Math.max(daily!.chapterIndex, 0),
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
        cosmetics: {
          unlockedPieceSkins: ['classic-royal'],
          selectedPieceSkin: 'classic-royal',
        },
        tendencies: { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 },
        matchHistory: [],
        rivalMemory: {},
        ladder: { rating: 800, peak: 800, rated: 0 },
        inProgress: {
          mode: 'calibration',
          chapterIndex: 0,
          sceneIndex: calIdx,
          fen,
          history: [startFen, fen],
          sanLog: ['e4'],
          sanQuality: ['good'],
          playerColor: 'w',
          calibrationMoves: 1,
          scriptedMoveIndex: 0,
          sceneTendencies: { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 },
        },
      }),
    )

    const app = boot()
    const dailyBtn = app.querySelector<HTMLButtonElement>('#btn-daily-calculus')
    expect(dailyBtn).not.toBeNull()

    dailyBtn!.click()
    expect(app.querySelector('#confirm-overlay')?.classList.contains('hidden')).toBe(false)
    expect(app.querySelector('#confirm-overlay')?.textContent).toContain(CONFIRM_COPY.dailyCalculus.title)

    app.querySelector<HTMLButtonElement>('#btn-confirm-cancel')?.click()
    await Promise.resolve()
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(false)

    dailyBtn!.click()
    app.querySelector<HTMLButtonElement>('#btn-confirm-ok')?.click()
    await Promise.resolve()
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    const afterOk = JSON.parse(localStorage.getItem('calculus-of-kings-progress-v3') || '{}')
    // Daily Calculus replaces the old recovery with the new daily puzzle session.
    expect(afterOk.inProgress).toMatchObject({
      mode: 'puzzle',
      chapterIndex: daily!.chapterIndex,
      sceneIndex: daily!.sceneIndex,
    })
    expect(afterOk.inProgress).not.toMatchObject({
      mode: 'calibration',
      chapterIndex: 0,
      sceneIndex: calIdx,
    })
  })

  it('resets Stratarch Rating on confirmed new chronicle', async () => {
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        version: 3,
        chapterIndex: 1,
        sceneIndex: 0,
        highestUnlockedChapter: 1,
        lastScreen: 'title',
        ladder: { rating: 845, peak: 870, rated: 6 },
      }),
    )
    const app = boot()
    expect(app.querySelector('#title-rating')?.textContent).toContain('845')

    app.querySelector<HTMLButtonElement>('#btn-new')?.click()
    app.querySelector<HTMLButtonElement>('#btn-confirm-ok')?.click()
    await Promise.resolve()

    expect(loadSave()?.ladder).toEqual({ rating: 800, peak: 800, rated: 0 })
    expect(app.querySelector('#title-rating')?.classList.contains('hidden')).toBe(true)
  })

  it('resumes the current chapter instead of restarting the age', () => {
    const ch5 = PLAYABLE_CHAPTERS.findIndex((c) => c.id === 'ch5')
    const beforeHelia = PLAYABLE_CHAPTERS[ch5]!.scenes.findIndex((s) => s.id === 'c5-before-helia')
    expect(beforeHelia).toBeGreaterThan(0)
    localStorage.setItem(
      'calculus-of-kings-progress-v3',
      JSON.stringify({
        version: 3,
        chapterIndex: ch5,
        sceneIndex: beforeHelia,
        highestUnlockedChapter: ch5,
        lastScreen: 'title',
        chapter1Complete: true,
        chapter2Complete: true,
        completedSceneIds: ['c4-reflection', 'c4-freeplay', 'c5-match-gage', 'c5-after-gage'],
        completedPuzzleIds: [],
        stratarchiaUnlocked: false,
        duelUnlockedOpponentIds: ['alexion', 'gage'],
        unlockedDuelVariantIds: ['alexion-mentor', 'gage-discipline'],
        codexUnlocks: [],
        titleUnlocks: [],
        chronicleEchoes: [],
        rankPoints: 150,
        cosmetics: {
          unlockedPieceSkins: ['classic-royal'],
          selectedPieceSkin: 'classic-royal',
        },
        tendencies: { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 },
        matchHistory: [],
        rivalMemory: {},
        ladder: { rating: 1260, peak: 1260, rated: 4 },
        inProgress: null,
      }),
    )
    const app = boot()
    app.querySelector<HTMLButtonElement>('#btn-chapters')?.click()
    const current = app.querySelector<HTMLButtonElement>('.chapter-btn[data-idx="5"]')
    expect(current).toBeTruthy()
    expect(current?.querySelector('.chapter-btn__state')?.textContent).toBe('Resume')
    expect((current?.querySelector('.chapter-btn__state') as HTMLElement | null)?.style.fontSize).toBe('0.7rem')
    expect(current?.getAttribute('aria-label')).toMatch(/^Resume Chapter V/)
    current!.click()
    expect(app.querySelector('#lab-overlay')?.classList.contains('lab-overlay--active')).toBe(true)
    expect(app.querySelector('#play-chapter-label')?.textContent).toMatch(/Chapter V/)
    expect(app.querySelector('#narrative-body')?.textContent).toMatch(
      /Advantage that is not converted|ugly facts|Begin/i,
    )
    expect(loadSave()?.sceneIndex).toBe(beforeHelia)
  })
})
