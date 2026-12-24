import { Chess } from 'chess.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAnnouncer } from '../a11y/announcer'
import { createSfxController } from '../audio/sfx'
import type { ChessUiPayload, GameFlow } from '../gameFlow'
import { PHONE_LAB_NAV_QUERY } from '../labModal'
import { createMountPlayState, type MountDomRefs } from '../mountContext'
import { getShellMarkup } from '../shellMarkup'
import { STUDY_LINE_GUIDE } from '../../data/strings'
import { applyChessUi, rivalMood } from './applyChessUi'

function node<T extends HTMLElement>(tag: keyof HTMLElementTagNameMap = 'div'): T {
  return document.createElement(tag) as T
}

function refs(): MountDomRefs {
  const app = node<HTMLDivElement>()
  const calibrationRail = node<HTMLDivElement>()
  calibrationRail.classList.add('hidden')
  const calibrationLabel = document.createElement('span')
  calibrationLabel.className = 'calibration-rail__label'
  calibrationLabel.textContent = 'White moves inscribed'
  calibrationRail.appendChild(calibrationLabel)
  const boardStatus = node<HTMLSpanElement>('span')
  const wrap = document.createElement('div')
  wrap.className = 'status-pill-wrap'
  wrap.appendChild(boardStatus)
  const rivalFaceEl = node<HTMLDivElement>('div')
  const aiPersonaEl = node<HTMLParagraphElement>('p')
  const aiFlavorEl = node<HTMLParagraphElement>('p')
  const tacticalPulseEl = node<HTMLParagraphElement>('p')
  const recoveryControls = node()
  const header = document.createElement('div')
  header.className = 'instrument-header'
  header.append(wrap, rivalFaceEl, aiPersonaEl, aiFlavorEl, tacticalPulseEl, recoveryControls)
  return {
    app,
    playScreen: node(),
    boardPanel: node(),
    manuscriptPanel: node(),
    boardStage: node(),
    narrativeBody: node(),
    sceneTag: node<HTMLParagraphElement>('p'),
    chapterRail: node(),
    sceneProgress: node<HTMLSpanElement>('span'),
    lessonNote: node<HTMLParagraphElement>('p'),
    coachTipEl: node<HTMLParagraphElement>('p'),
    btnReset: node<HTMLButtonElement>('button'),
    btnNext: node<HTMLButtonElement>('button'),
    btnNextHint: node<HTMLSpanElement>('span'),
    boardStatus,
    turnPulseEl: node<HTMLSpanElement>('span'),
    moveCounterEl: node<HTMLSpanElement>('span'),
    rivalFaceEl,
    aiPersonaEl,
    aiFlavorEl,
    tacticalPulseEl,
    boardGuide: node<HTMLParagraphElement>('p'),
    mobileBoardGuide: node<HTMLParagraphElement>('p'),
    recoveryControls,
    btnUndo: node<HTMLButtonElement>('button'),
    btnRunBack: node<HTMLButtonElement>('button'),
    btnHint: node<HTMLButtonElement>('button'),
    moveLedger: (() => {
      const wrap = document.createElement('div')
      const heading = document.createElement('span')
      heading.className = 'ledger-heading'
      heading.id = 'move-ledger-label'
      heading.textContent = 'Move ledger'
      const ledger = node()
      wrap.append(heading, ledger)
      return ledger
    })(),
    calibrationRail,
    calibrationTrack: node(),
    evalBarWrap: node(),
    evalBarFill: node(),
    evalBarScore: node<HTMLSpanElement>('span'),
    capturedTop: node(),
    capturedBot: node(),
    duelList: node(),
    duelPanel: node(),
    labEraLabel: node<HTMLSpanElement>('span'),
  }
}

function payload(chess: Chess): ChessUiPayload {
  return {
    chess,
    fen: chess.fen(),
    status: 'Black to move.',
    canUndo: false,
    sanLog: ['e4'],
    sanQuality: [null],
    ledgerFp: 1,
    calibration: { current: 4, target: 4 },
    inCheck: false,
    aiThinking: false,
    coachTip: null,
    matchOutcome: null,
    evalScore: 0,
    canRetry: false,
    canHint: false,
    puzzleSpent: false,
    puzzleSlipped: false,
    mentorInsight: null,
    aiPersona: null,
    rivalName: null,
    aiFlavor: null,
    tacticalPulse: null,
    sessionRecovered: false,
    boardGuide: 'Calibration complete.',
  }
}

describe('rivalMood', () => {
  const mood = (over: Partial<Parameters<typeof rivalMood>[0]>) => rivalMood({ matchOutcome: null, evalScore: 0, playerColor: 'w', ...over })
  it('follows the game from the rival side of the board', () => {
    expect(mood({})).toBe('calm')
    expect(mood({ evalScore: 300 })).toBe('grim')
    expect(mood({ evalScore: -300 })).toBe('glad')
    expect(mood({ evalScore: 300, playerColor: 'b' })).toBe('glad')
    expect(mood({ evalScore: 300, matchOutcome: 'loss' })).toBe('glad')
    expect(mood({ evalScore: -300, matchOutcome: 'win' })).toBe('grim')
    expect(mood({ evalScore: 900, matchOutcome: 'draw' })).toBe('calm')
  })
})

describe('applyChessUi', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps Take back and Hint in the row, disabled, while the rival thinks (BI-1)', () => {
    const chess = new Chess()
    chess.move('e4')
    const dom = refs()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    const thinking = { ...payload(chess), calibration: undefined, aiThinking: true, canUndo: false, canHint: false }
    applyChessUi(thinking, rt, cbs)
    expect([dom.btnUndo.hidden, dom.btnUndo.disabled]).toEqual([false, true])
    expect([dom.btnHint.hidden, dom.btnHint.disabled]).toEqual([false, true])
    expect(dom.btnReset.hidden).toBe(false)

    /* Nothing to hold before the first ply, after the game ends, or for calibration's Take back. */
    applyChessUi({ ...thinking, sanLog: [], sanQuality: [], ledgerFp: 2 }, rt, cbs)
    expect([dom.btnUndo.hidden, dom.btnHint.hidden]).toEqual([true, true])
    applyChessUi({ ...thinking, matchOutcome: 'loss', ledgerFp: 3 }, rt, cbs)
    expect([dom.btnUndo.hidden, dom.btnHint.hidden]).toEqual([true, true])
    applyChessUi({ ...thinking, calibration: { current: 1, target: 4 }, ledgerFp: 4 }, rt, cbs)
    expect(dom.btnUndo.hidden).toBe(true)
  })

  it('prioritizes a sealed calibration proof over the raw side to move', () => {
    const chess = new Chess()
    chess.move('e4')
    const dom = refs()

    applyChessUi(
      payload(chess),
      {
        dom,
        play: createMountPlayState(),
        getFlow: () => null,
        sfx: createSfxController({ enabled: false }),
        announcer: createAnnouncer(node()),
      },
      {
        showRewardBundles: vi.fn(),
        maybeShowPendingChapterPrompt: vi.fn(),
        revealBoardScene: vi.fn(),
      },
    )

    expect(dom.turnPulseEl.textContent).toBe('Sealed')
    expect(dom.turnPulseEl.classList.contains('play-chip--done')).toBe(true)
    expect(dom.turnPulseEl.classList.contains('play-chip--black')).toBe(false)
    expect(dom.boardStatus.textContent).toBe('Proof sealed.')
    expect(dom.boardStage.classList.contains('board-stage--black-turn')).toBe(false)
    expect(dom.moveCounterEl.textContent).toBe('4/4 White moves')
    expect((dom.moveLedger.previousElementSibling as HTMLElement | null)?.style.fontSize).toBe('0.7rem')
    expect(dom.calibrationRail.classList.contains('hidden')).toBe(false)
    const railLabel = dom.calibrationRail.querySelector('.calibration-rail__label') as HTMLElement | null
    expect(railLabel?.textContent).toBe('4 / 4 inscribed')
    expect(railLabel?.style.fontSize).toBe('0.7rem')
    expect(dom.calibrationTrack.querySelectorAll('.cal-dot--on')).toHaveLength(4)
    expect((dom.calibrationTrack.querySelector('.cal-dot') as HTMLElement | null)?.style.width).toBe('16px')
    expect(dom.boardStatus.classList.contains('hidden')).toBe(false)
    expect(dom.boardStatus.closest('.instrument-header')?.classList.contains('hidden')).toBe(false)
  })

  it('hides the ordinary side-to-move pill so the instrument command leads', () => {
    const chess = new Chess()
    const dom = refs()
    applyChessUi(
      { ...payload(chess), calibration: undefined, status: 'White to move.', boardGuide: 'Open the center' },
      {
        dom,
        play: createMountPlayState(),
        getFlow: () => null,
        sfx: createSfxController({ enabled: false }),
        announcer: createAnnouncer(node()),
      },
      {
        showRewardBundles: vi.fn(),
        maybeShowPendingChapterPrompt: vi.fn(),
        revealBoardScene: vi.fn(),
      },
    )
    expect(dom.boardStatus.textContent).toBe('White to move.')
    expect(dom.boardStatus.classList.contains('hidden')).toBe(true)
    expect(dom.boardStatus.parentElement?.classList.contains('hidden')).toBe(true)
    expect(dom.boardStatus.closest('.instrument-header')?.classList.contains('hidden')).toBe(true)
  })

  it('announces a quiet teaching seal without showing Draw', () => {
    const chess = new Chess('8/8/8/4k3/3B4/8/8/3K4 b - - 0 1')
    const dom = refs()
    const announcer = { say: vi.fn(), clear: vi.fn() }
    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: '',
        sanLog: ['Bxd4'],
        canUndo: true,
        boardGuide: 'Proof sealed. Continue when Advance appears.',
      },
      {
        dom,
        play: createMountPlayState(),
        getFlow: () => null,
        sfx: createSfxController({ enabled: false }),
        announcer,
      },
      {
        showRewardBundles: vi.fn(),
        maybeShowPendingChapterPrompt: vi.fn(),
        revealBoardScene: vi.fn(),
      },
    )
    expect(chess.isGameOver()).toBe(true)
    expect(dom.boardStatus.classList.contains('hidden')).toBe(true)
    expect(dom.boardStatus.closest('.instrument-header')?.classList.contains('hidden')).toBe(true)
    expect(dom.turnPulseEl.textContent).toBe('Sealed')
    expect(dom.turnPulseEl.classList.contains('play-chip--black')).toBe(false)
    expect(announcer.say).toHaveBeenCalledWith('Proof sealed. Advance when ready.')
  })

  it("speaks both sides' moves for screen-reader players, each once", () => {
    const chess = new Chess()
    chess.move('e4')
    const dom = refs()
    const announcer = { say: vi.fn(), clear: vi.fn() }
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer,
    }
    const cb = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    applyChessUi({ ...payload(chess), playerColor: 'w', calibration: undefined, sanLog: ['e4'] }, rt, cb)
    expect(announcer.say).toHaveBeenCalledExactlyOnceWith('White pawn e2 to e4.')

    chess.move('d5')
    applyChessUi({ ...payload(chess), playerColor: 'w', calibration: undefined, sanLog: ['e4', 'd5'] }, rt, cb)
    expect(announcer.say).toHaveBeenCalledWith('Black pawn d7 to d5.')

    /* A re-render without a new move does not repeat it. */
    announcer.say.mockClear()
    applyChessUi({ ...payload(chess), playerColor: 'w', calibration: undefined, sanLog: ['e4', 'd5'] }, rt, cb)
    expect(announcer.say).not.toHaveBeenCalled()
  })

  it('says when the calibration board has its last move: Advance is open', () => {
    const chess = new Chess()
    chess.move('g3')
    const announcer = { say: vi.fn(), clear: vi.fn() }
    const rt = { dom: refs(), play: createMountPlayState(), getFlow: () => null, sfx: createSfxController({ enabled: false }), announcer }
    const cb = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    applyChessUi({ ...payload(chess), playerColor: 'w', calibration: { current: 4, target: 4 }, sanLog: ['g3'] }, rt, cb)
    expect(announcer.say).toHaveBeenCalledExactlyOnceWith('White pawn g2 to g3. Proof sealed. Advance when ready.')
  })

  it('folds a mating reply into the single outcome announcement', () => {
    const chess = new Chess()
    for (const san of ['f3', 'e5', 'g4']) chess.move(san)
    const dom = refs()
    const announcer = { say: vi.fn(), clear: vi.fn() }
    const play = createMountPlayState()
    play.prevSanLen = 3
    chess.move('Qh4#')
    applyChessUi(
      { ...payload(chess), playerColor: 'w', calibration: undefined, sanLog: ['f3', 'e5', 'g4', 'Qh4#'], matchOutcome: 'loss', aiPersona: 'Amara' },
      { dom, play, getFlow: () => null, sfx: createSfxController({ enabled: false }), announcer },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    expect(announcer.say).toHaveBeenCalledTimes(1)
    expect(announcer.say.mock.calls[0]![0]).toMatch(/^Black queen d8 to h4, checkmate\. .*Amara\.$/)
  })

  it('a study line that ends again does not reopen the verdict (one game, one verdict)', () => {
    const chess = new Chess()
    for (const san of ['f3', 'e5', 'g4', 'Qh4#']) chess.move(san)
    const dom = refs()
    const play = createMountPlayState()
    const ctx = { dom, play, getFlow: () => null, sfx: createSfxController({ enabled: false }), announcer: { say: vi.fn(), clear: vi.fn() } }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    const lost = { ...payload(chess), playerColor: 'w' as const, calibration: undefined, sanLog: ['f3', 'e5', 'g4', 'Qh4#'], matchOutcome: 'loss' as const }
    applyChessUi(lost, ctx, cbs)
    expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
    /* Taken back, then mated again on a study line: a new ledger, same recorded game. */
    applyChessUi({ ...lost, ledgerFp: 2, studyLine: true }, ctx, cbs)
    expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
    expect(play.latestResolvedForRecap?.ledgerFp).toBe(1)
  })

  it('a study line that ends is not announced as a fresh result (no sting, neutral chip)', () => {
    /* Taken back from a recorded loss, then the player mates the rival: the game
       stays scored as the loss, so nothing may say "Defeat recorded" / "Match lost". */
    const chess = new Chess('7k/8/6K1/8/8/8/8/Q7 w - - 0 1')
    chess.move('Qa8#')
    const dom = refs()
    const play = createMountPlayState()
    play.prevSanLen = 1
    const sfx = createSfxController({ enabled: false })
    const sting = vi.spyOn(sfx, 'playEventSfx')
    const announcer = { say: vi.fn(), clear: vi.fn() }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    applyChessUi(
      {
        ...payload(chess),
        playerColor: 'w',
        calibration: undefined,
        sanLog: ['Qa8#'],
        matchOutcome: 'loss',
        studyLine: true,
        boardGuide: STUDY_LINE_GUIDE.loss,
        aiPersona: 'Amara',
      },
      { dom, play, getFlow: () => null, sfx, announcer },
      cbs,
    )
    expect(dom.turnPulseEl.textContent).toBe('Study line')
    expect(sting).not.toHaveBeenCalledWith('defeat')
    expect(sting).not.toHaveBeenCalledWith('victory')
    expect(announcer.say).toHaveBeenCalledTimes(1)
    const said = announcer.say.mock.calls[0]![0] as string
    expect(said).toContain(STUDY_LINE_GUIDE.loss)
    expect(said).not.toMatch(/Match (lost|won|drawn)/)
    expect(cbs.showRewardBundles).not.toHaveBeenCalled()
  })

  it('names a resignation on the status pill and in the outcome announcement', () => {
    const chess = new Chess('7k/8/8/8/4K3/8/8/R2Q4 b - - 5 42')
    const dom = refs()
    const announcer = { say: vi.fn(), clear: vi.fn() }
    const play = createMountPlayState()
    play.prevSanLen = 1
    applyChessUi(
      {
        ...payload(chess),
        playerColor: 'w',
        calibration: undefined,
        sanLog: ['Ke4'],
        status: 'Resigned — the rival concedes a lost position.',
        matchOutcome: 'win',
        aiPersona: 'Amara (rematch relief I: plays looser) · Novice Court · open school',
      },
      { dom, play, getFlow: () => null, sfx: createSfxController({ enabled: false }), announcer },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    expect(dom.boardStatus.textContent).toBe('Rival resigned')
    expect(announcer.say).toHaveBeenCalledTimes(1)
    expect(announcer.say.mock.calls[0]![0]).toMatch(/The rival resigns\. .*Amara · Novice Court · open school\.$/)
  })

  it('names a dead draw on the status pill and in the announcement (legal moves remain)', () => {
    const chess = new Chess('8/k2b4/8/4K3/8/1R6/8/8 w - - 20 122')
    const dom = refs()
    const announcer = { say: vi.fn(), clear: vi.fn() }
    const play = createMountPlayState()
    play.prevSanLen = 1
    applyChessUi(
      {
        ...payload(chess),
        playerColor: 'w',
        calibration: undefined,
        sanLog: ['Bd7'],
        status: 'Dead draw — ten quiet moves, and neither side has the force to win.',
        matchOutcome: 'draw',
        aiPersona: 'Iota',
      },
      { dom, play, getFlow: () => null, sfx: createSfxController({ enabled: false }), announcer },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    expect(dom.boardStatus.textContent).toBe('Dead draw')
    expect(announcer.say).toHaveBeenCalledTimes(1)
    expect(announcer.say.mock.calls[0]![0]).toMatch(/Dead draw: neither side can force a win\. .*Iota\.$/)
  })

  it('a live match past 100 quiet plies is not "sealed" (GameFlow rules, not the 50-move rule)', () => {
    const chess = new Chess('8/1k6/8/8/8/8/1K6/3Q4 w - - 100 120')
    expect(chess.isGameOver()).toBe(true)
    const dom = refs()
    const announcer = { say: vi.fn(), clear: vi.fn() }
    applyChessUi(
      { ...payload(chess), playerColor: 'w', calibration: undefined, matchOutcome: null, boardOver: false, aiPersona: 'Amara' },
      { dom, play: createMountPlayState(), getFlow: () => null, sfx: createSfxController({ enabled: false }), announcer },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    expect(dom.turnPulseEl.textContent).not.toMatch(/Sealed/)
    expect(announcer.say.mock.calls.flat().join(' ')).not.toMatch(/sealed/i)
  })

  it('keeps check and thinking on the status pill', () => {
    const chess = new Chess()
    const dom = refs()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = {
      showRewardBundles: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      revealBoardScene: vi.fn(),
    }

    applyChessUi({ ...payload(chess), calibration: undefined, status: 'Check.', inCheck: true }, rt, cbs)
    expect(dom.boardStatus.textContent).toBe('Check.')
    expect(dom.boardStatus.classList.contains('hidden')).toBe(false)
    expect(dom.boardStatus.closest('.instrument-header')?.classList.contains('hidden')).toBe(false)

    applyChessUi({ ...payload(chess), calibration: undefined, aiThinking: true, status: 'White to move.' }, rt, cbs)
    expect(dom.boardStatus.textContent).toBe('Thinking…')
    expect(dom.boardStatus.classList.contains('hidden')).toBe(false)
  })

  it('holds the header steady during a live rival game (board must not jump between plies)', () => {
    const chess = new Chess()
    const dom = refs()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    const header = dom.boardStatus.closest('.instrument-header')!
    applyChessUi({ ...payload(chess), calibration: undefined, aiPersona: 'Amara', status: 'White to move.' }, rt, cbs)
    expect(header.classList.contains('instrument-header--steady')).toBe(true)
    expect(header.classList.contains('hidden')).toBe(false)
    applyChessUi({ ...payload(chess), calibration: undefined, aiPersona: 'Amara', aiThinking: true }, rt, cbs)
    expect(header.classList.contains('instrument-header--steady')).toBe(true)
    applyChessUi({ ...payload(chess), calibration: undefined, aiPersona: 'Amara', matchOutcome: 'win' }, rt, cbs)
    expect(header.classList.contains('instrument-header--steady')).toBe(true)
    expect(header.classList.contains('instrument-header--over')).toBe(true)
    expect(dom.boardStatus.closest('.sr-only')).toBeNull()
  })

  it('a lesson speaks its Thinking and Check pill without giving it a row', () => {
    const chess = new Chess()
    const dom = refs()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    applyChessUi({ ...payload(chess), calibration: undefined, aiThinking: true }, rt, cbs)
    expect(dom.boardStatus.classList.contains('hidden')).toBe(false)
    expect(dom.boardStatus.closest('.sr-only')).not.toBeNull()
  })

  it('seats the rival across the board and redraws them only when their face changes', () => {
    const chess = new Chess()
    const dom = refs()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const show = (over: Partial<ChessUiPayload>) => applyChessUi({ ...payload(chess), calibration: undefined, ...over }, rt, { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() })
    show({ rivalName: 'Alexion Demaratos-Serapis' })
    const calm = dom.rivalFaceEl.firstElementChild
    expect(calm?.matches('svg.cameo')).toBe(true)
    show({ rivalName: 'Alexion Demaratos-Serapis', evalScore: 40 })
    expect(dom.rivalFaceEl.firstElementChild).toBe(calm)
    show({ rivalName: 'Alexion Demaratos-Serapis', evalScore: 400 })
    expect(dom.rivalFaceEl.firstElementChild).not.toBe(calm)
    show({ rivalName: null })
    expect(dom.rivalFaceEl.innerHTML).toBe('')
  })

  it('a relief game keeps the handicap in view: a fixed two-line dossier, relief before the school (NP4)', () => {
    const chess = new Chess()
    const dom = refs()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    const eased = 'Amara (rematch relief III: plays looser) · Novice Court · open school'
    applyChessUi({ ...payload(chess), calibration: undefined, aiPersona: eased }, rt, cbs)
    expect(dom.aiPersonaEl.textContent).toBe(eased)
    expect(dom.aiPersonaEl.classList.contains('ai-persona--relief')).toBe(true)
    applyChessUi({ ...payload(chess), calibration: undefined, aiPersona: eased, aiThinking: true }, rt, cbs)
    expect(dom.aiPersonaEl.classList.contains('ai-persona--relief')).toBe(true)
    applyChessUi({ ...payload(chess), calibration: undefined, aiPersona: 'Amara · Novice Court · open school' }, rt, cbs)
    expect(dom.aiPersonaEl.classList.contains('ai-persona--relief')).toBe(false)
  })

  it('keeps the mated king ringed on the final board', () => {
    const chess = new Chess()
    for (const m of ['f3', 'e5', 'g4', 'Qh4#']) chess.move(m)
    const dom = refs()
    const setCheckSquare = vi.fn()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => ({ trials: new Set(), board: { setCheckSquare }, getSelectedPieceSkin: () => 'classic-royal', consumePendingRewards: () => [] }) as never,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    applyChessUi({ ...payload(chess), calibration: undefined, inCheck: false }, rt, cbs)
    expect(setCheckSquare).toHaveBeenLastCalledWith('e1')
  })

  describe('verdict sheet waits for the final move to land', () => {
    function mated() {
      const chess = new Chess()
      for (const m of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']) chess.move(m)
      return chess
    }
    function rig(settle: number, rewards: unknown[] = [{ sourceId: 'ch1-amara', sourceLabel: 'Amara', rewards: [] }]) {
      const chess = mated()
      const flow = {
        board: { setCheckSquare: vi.fn(), settleMs: () => settle },
        chess,
        getSelectedPieceSkin: () => 'classic-royal',
        consumePendingRewards: vi.fn(() => rewards.splice(0)),
        /* GameFlow always carries its (possibly empty) playtest trial set. */
        trials: new Set<string>(),
      }
      const announcer = { say: vi.fn(), clear: vi.fn() }
      const play = createMountPlayState()
      play.prevSanLen = 6
      const rt = { dom: refs(), play, getFlow: () => flow as never, sfx: createSfxController({ enabled: false }), announcer }
      const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
      const p: ChessUiPayload = {
        ...payload(chess),
        calibration: undefined,
        playerColor: 'w',
        sanLog: chess.history(),
        sanQuality: chess.history().map(() => null),
        matchOutcome: 'win',
        aiPersona: 'Amara',
        ledgerFp: 7,
      }
      return { chess, flow, rt, cbs, p, announcer, play }
    }
    afterEach(() => {
      vi.useRealTimers()
    })

    it('opens the sheet only after the mating move has landed plus a beat, once', () => {
      vi.useFakeTimers()
      const { rt, cbs, p, announcer } = rig(444)
      applyChessUi(p, rt, cbs)
      /* The result is spoken at once, exactly once; the sheet waits. */
      expect(announcer.say).toHaveBeenCalledTimes(1)
      expect(announcer.say.mock.calls[0]![0]).toMatch(/Amara\.$/)
      expect(cbs.showRewardBundles).not.toHaveBeenCalled()
      applyChessUi(p, rt, cbs)
      vi.advanceTimersByTime(600)
      expect(cbs.showRewardBundles).not.toHaveBeenCalled()
      vi.advanceTimersByTime(300)
      expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
      expect(cbs.showRewardBundles.mock.calls[0]![0]).toHaveLength(1)
      vi.advanceTimersByTime(5000)
      applyChessUi(p, rt, cbs)
      expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
      expect(announcer.say).toHaveBeenCalledTimes(1)
    })

    it('holds a loss recap the same way', () => {
      vi.useFakeTimers()
      const { rt, cbs, p, play } = rig(444, [])
      play.latestResolvedForRecap = null
      applyChessUi({ ...p, matchOutcome: 'loss' }, rt, cbs)
      expect(cbs.showRewardBundles).not.toHaveBeenCalled()
      vi.advanceTimersByTime(800)
      expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
      expect(cbs.showRewardBundles).toHaveBeenLastCalledWith([])
    })

    it('opens at once when nothing is moving (reduced motion)', () => {
      const { rt, cbs, p } = rig(0)
      applyChessUi(p, rt, cbs)
      expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
    })

    it('drops a waiting recap when the board is reset before it opens (no stale sheet)', () => {
      vi.useFakeTimers()
      const { rt, cbs, p, flow } = rig(444, [])
      applyChessUi({ ...p, matchOutcome: 'loss' }, rt, cbs)
      /* Reset tapped: the position changes before the batched repaint lands. */
      flow.chess.reset()
      vi.advanceTimersByTime(2000)
      expect(cbs.showRewardBundles).not.toHaveBeenCalled()
      applyChessUi({ ...payload(flow.chess), calibration: undefined, sanLog: [], ledgerFp: 8 }, rt, cbs)
      vi.advanceTimersByTime(2000)
      expect(cbs.showRewardBundles).not.toHaveBeenCalled()
    })

    it('a sheet kept off its timer opens once over its own board, with its rewards (defensive)', () => {
      vi.useFakeTimers()
      const { rt, cbs, p, play } = rig(444)
      applyChessUi(p, rt, cbs)
      /* A route that skipped the reveal (unload, say) stops the timer but keeps the sheet. */
      window.clearTimeout(play.sheetTimer)
      vi.advanceTimersByTime(2000)
      expect(cbs.showRewardBundles).not.toHaveBeenCalled()
      expect(play.pendingSheet!()).toBe(true)
      expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
      expect(cbs.showRewardBundles.mock.calls[0]![0]).toEqual([{ sourceId: 'ch1-amara', sourceLabel: 'Amara', rewards: [] }])
      expect(play.pendingSheet).toBeNull()
      applyChessUi(p, rt, cbs)
      vi.advanceTimersByTime(2000)
      expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
    })

    it('a kept sheet never opens over a different game, then or on any later render (review: Amara over a duel)', () => {
      vi.useFakeTimers()
      const { rt, cbs, p, flow, play } = rig(444)
      applyChessUi(p, rt, cbs)
      window.clearTimeout(play.sheetTimer)
      /* A fresh game takes the board. */
      flow.chess.reset()
      const fresh = { ...payload(flow.chess), calibration: undefined, sanLog: [], ledgerFp: 8 }
      applyChessUi(fresh, rt, cbs)
      expect(play.pendingSheet?.() ?? false).toBe(false)
      expect(play.pendingSheet).toBeNull()
      flow.chess.move('e4')
      applyChessUi({ ...payload(flow.chess), calibration: undefined, sanLog: flow.chess.history(), ledgerFp: 9 }, rt, cbs)
      vi.advanceTimersByTime(3000)
      expect(cbs.showRewardBundles).not.toHaveBeenCalled()
    })

    it('a render while the sheet waits keeps its rewards and its beat', () => {
      vi.useFakeTimers()
      const { rt, cbs, p } = rig(444)
      applyChessUi(p, rt, cbs)
      vi.advanceTimersByTime(500)
      applyChessUi(p, rt, cbs)
      vi.advanceTimersByTime(300)
      expect(cbs.showRewardBundles).toHaveBeenCalledTimes(1)
      expect(cbs.showRewardBundles.mock.calls[0]![0]).toHaveLength(1)
    })
  })

  it('files a court dossier for living rivals, not teaching puzzles', () => {
    const chess = new Chess()
    const dom = refs()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = {
      showRewardBundles: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      revealBoardScene: vi.fn(),
    }

    applyChessUi({ ...payload(chess), aiPersona: 'Lukas · Phalanx · ledger school' }, rt, cbs)
    expect(dom.aiPersonaEl.classList.contains('hidden')).toBe(false)
    expect(dom.aiPersonaEl.textContent).toBe('Lukas · Phalanx · ledger school')
    expect(dom.boardStatus.closest('.instrument-header')?.classList.contains('hidden')).toBe(false)

    applyChessUi({ ...payload(chess), aiPersona: null }, rt, cbs)
    expect(dom.aiPersonaEl.classList.contains('hidden')).toBe(true)
  })

  it('hides Take back and Reset until a ply exists', () => {
    const chess = new Chess()
    const tools = document.createElement('div')
    tools.className = 'board-tools'
    const dom = refs()
    tools.append(dom.btnHint, dom.btnUndo, dom.btnRunBack, dom.btnReset)
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = {
      showRewardBundles: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      revealBoardScene: vi.fn(),
    }

    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: 'White to move.',
        canUndo: false,
        sanLog: [],
        sanQuality: [],
        canHint: true,
      },
      rt,
      cbs,
    )
    expect(dom.btnUndo.hidden).toBe(true)
    expect(dom.btnReset.hidden).toBe(true)
    expect(dom.btnHint.hidden).toBe(false)
    expect(dom.btnHint.disabled).toBe(false)
    expect(tools.classList.contains('hidden')).toBe(false)

    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: 'White to move.',
        canUndo: true,
        sanLog: ['Bxd4'],
        sanQuality: [null],
        canHint: true,
      },
      rt,
      cbs,
    )
    expect(dom.btnUndo.hidden).toBe(false)
    expect(dom.btnUndo.disabled).toBe(false)
    expect(dom.btnReset.hidden).toBe(false)
  })

  it('keeps the tool row when Prove is docked even if Hint is idle', () => {
    const chess = new Chess()
    const tools = document.createElement('div')
    tools.className = 'board-tools'
    const dom = refs()
    tools.append(dom.btnHint, dom.btnNext, dom.btnUndo, dom.btnRunBack, dom.btnReset)
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = {
      showRewardBundles: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      revealBoardScene: vi.fn(),
    }

    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: 'White to move.',
        canUndo: false,
        sanLog: [],
        sanQuality: [],
        canHint: false,
      },
      rt,
      cbs,
    )
    expect(dom.btnHint.hidden).toBe(true)
    expect(dom.btnHint.disabled).toBe(true)
    expect(tools.classList.contains('hidden')).toBe(false)
  })

  it('speaks a slipped proof once (the guide is not a live region)', () => {
    const chess = new Chess('8/4k3/8/8/3n4/8/3B4/3K4 w - - 2 2')
    const dom = refs()
    const say = vi.fn()
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: { ...createAnnouncer(node()), say },
    }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    const slipped = {
      ...payload(chess),
      calibration: undefined,
      status: 'White to move.',
      sanLog: ['Bd2', 'Ke7'],
      sanQuality: [null, null],
      puzzleSlipped: true,
      boardGuide: 'That move let the proof slip — Take back to try again.',
    }
    applyChessUi(slipped, rt, cbs)
    applyChessUi(slipped, rt, cbs)
    expect(say.mock.calls.filter((c) => /proof slip/.test(String(c[0])))).toHaveLength(1)
  })

  it('shows Reset on a docked puzzle once the proof is spent (no dead end)', () => {
    const chess = new Chess('8/8/8/8/5n2/5k2/3K4/8 w - - 0 40')
    const tools = document.createElement('div')
    tools.className = 'board-tools'
    const dom = refs()
    tools.append(dom.btnHint, dom.btnNext, dom.btnUndo, dom.btnRunBack, dom.btnReset)
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = {
      showRewardBundles: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      revealBoardScene: vi.fn(),
    }
    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: '',
        canUndo: true,
        sanLog: ['Kd2'],
        sanQuality: [null],
        canHint: false,
        puzzleSpent: true,
      },
      rt,
      cbs,
    )
    expect(dom.btnReset.hidden).toBe(false)
    expect(dom.btnReset.dataset.puzzleSpent).toBe('true')
  })

  it('hides Reset on a docked puzzle so Advance and Take back share one row', () => {
    const chess = new Chess()
    const tools = document.createElement('div')
    tools.className = 'board-tools'
    const dom = refs()
    tools.append(dom.btnHint, dom.btnNext, dom.btnUndo, dom.btnRunBack, dom.btnReset)
    const rt = {
      dom,
      play: createMountPlayState(),
      getFlow: () => null,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = {
      showRewardBundles: vi.fn(),
      maybeShowPendingChapterPrompt: vi.fn(),
      revealBoardScene: vi.fn(),
    }

    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: '',
        canUndo: true,
        sanLog: ['Bxd4'],
        sanQuality: [null],
        canHint: false,
      },
      rt,
      cbs,
    )
    expect(dom.btnReset.hidden).toBe(true)
    expect(dom.btnUndo.hidden).toBe(false)

    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === PHONE_LAB_NAV_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    }))
    applyChessUi(
      {
        ...payload(chess),
        calibration: { current: 1, target: 4 },
        status: 'White to move.',
        canUndo: true,
        sanLog: ['e4'],
        sanQuality: [null],
        canHint: true,
      },
      rt,
      cbs,
    )
    expect(dom.btnReset.hidden).toBe(false)
    expect(dom.btnHint.hidden).toBe(true)
    expect(dom.btnHint.disabled).toBe(false)
    expect(dom.btnReset.style.minHeight).toBe('44px')
    expect(dom.btnReset.style.minWidth).toBe('44px')

    const dismiss = node<HTMLButtonElement>('button')
    dismiss.id = 'btn-recovery-dismiss'
    dom.recoveryControls.append(dismiss)
    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: 'Checkmate.',
        canUndo: false,
        canRetry: true,
        sessionRecovered: true,
        sanLog: ['f3', 'e5', 'g4', 'Qh4'],
        sanQuality: [null, null, null, null],
        canHint: false,
      },
      rt,
      cbs,
    )
    expect(dom.btnRunBack.hidden).toBe(false)
    expect(dom.btnRunBack.style.minHeight).toBe('44px')
    expect(dismiss.style.minHeight).toBe('44px')
    expect(dom.recoveryControls.classList.contains('hidden')).toBe(false)
  })

  it('marks solved non-mate puzzles (like castling) as Sealed and announces Proof sealed', () => {
    const chess = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 1 1')
    const dom = refs()
    const say = vi.fn()
    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: '',
        sanLog: ['O-O'],
        sanQuality: [null],
        puzzleSolved: true,
        puzzleSpent: false,
        boardGuide: 'Proof sealed. Continue when Advance appears.',
      },
      {
        dom,
        play: createMountPlayState(),
        getFlow: () => null,
        sfx: createSfxController({ enabled: false }),
        announcer: { ...createAnnouncer(node()), say },
      },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    expect(dom.turnPulseEl.textContent).toBe('Sealed')
    expect(dom.turnPulseEl.classList.contains('play-chip--done')).toBe(true)
    expect(say).toHaveBeenCalledWith('Proof sealed. Advance when ready.')
  })

  it('marks spent puzzles as Proof spent and never announces Proof sealed', () => {
    const chess = new Chess('8/8/8/8/5n2/5k2/3K4/8 w - - 0 40')
    const dom = refs()
    const say = vi.fn()
    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: '',
        sanLog: ['Kd2'],
        sanQuality: [null],
        puzzleSolved: false,
        puzzleSpent: true,
        boardGuide: 'Proof spent — no proof from this position. Reset to try again.',
      },
      {
        dom,
        play: createMountPlayState(),
        getFlow: () => null,
        sfx: createSfxController({ enabled: false }),
        announcer: { ...createAnnouncer(node()), say },
      },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    expect(dom.turnPulseEl.textContent).toBe('Proof spent')
    expect(say).toHaveBeenCalledTimes(1)
    expect(say.mock.calls[0]![0]).toMatch(/Proof spent/)
    expect(say.mock.calls[0]![0]).not.toMatch(/Proof sealed/)
  })

  it('folds a puzzle slip with the rival reply into one announcement so the reply cannot clobber it', () => {
    const chess = new Chess('8/8/5k2/8/3n4/2B5/8/3K4 w - - 0 1')
    chess.move('Bd2')
    chess.move('Ke7')
    const dom = refs()
    const say = vi.fn()
    const play = createMountPlayState()
    play.prevSanLen = 1
    applyChessUi(
      {
        ...payload(chess),
        playerColor: 'w',
        calibration: undefined,
        status: 'White to move.',
        sanLog: ['Bd2', 'Ke7'],
        sanQuality: [null, null],
        puzzleSlipped: true,
        boardGuide: 'That move let the proof slip — Take back to try again.',
      },
      {
        dom,
        play,
        getFlow: () => null,
        sfx: createSfxController({ enabled: false }),
        announcer: { ...createAnnouncer(node()), say },
      },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    expect(say).toHaveBeenCalledTimes(1)
    expect(say.mock.calls[0]![0]).toMatch(/Black king.*let the proof slip/)
  })

  it('refreshes captured piece rows when the active piece skin changes on the same FEN', () => {
    const chess = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1')
    const dom = refs()
    const play = createMountPlayState()
    play.showEvalBar = true
    let skin: 'classic-royal' | 'alexandrine-ornate' = 'classic-royal'
    const rt = {
      dom,
      play,
      getFlow: () =>
        ({
          trials: new Set(),
          getSelectedPieceSkin: () => skin,
          consumePendingRewards: () => [],
        }) as unknown as import('../gameFlow').GameFlow,
      sfx: createSfxController({ enabled: false }),
      announcer: createAnnouncer(node()),
    }
    const cbs = { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() }
    applyChessUi({ ...payload(chess), calibration: undefined }, rt, cbs)
    expect(dom.capturedBot.innerHTML).not.toContain('url(#pc-aw-b)')

    skin = 'alexandrine-ornate'
    applyChessUi({ ...payload(chess), calibration: undefined }, rt, cbs)
    expect(dom.capturedBot.innerHTML).toContain('url(#pc-aw-b)')
  })
})

describe('applyChessUi — trial coach-up', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  function phoneRivalTurn(trials: string[], aiPersona: string | null) {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === PHONE_LAB_NAV_QUERY, media: query }))
    document.body.innerHTML = `<div id="app">${getShellMarkup()}</div>`
    const chess = new Chess()
    chess.move('e4')
    chess.move('e5')
    const dom = refs()
    dom.coachTipEl = document.querySelector<HTMLParagraphElement>('#coach-tip')!
    const flow = {
      trials: new Set(trials),
      board: null,
      getSelectedPieceSkin: () => 'classic-royal',
      consumePendingRewards: () => [],
    } as unknown as GameFlow
    applyChessUi(
      {
        ...payload(chess),
        calibration: undefined,
        status: 'White to move.',
        sanLog: ['e4', 'e5'],
        sanQuality: [null, null],
        canUndo: true,
        canHint: true,
        coachTip: 'Developed — Amara\'s symmetry punishes a half-built army.',
        aiPersona,
        boardGuide: 'Open the center',
      },
      {
        dom,
        play: createMountPlayState(),
        getFlow: () => flow,
        sfx: createSfxController({ enabled: false }),
        announcer: createAnnouncer(node()),
      },
      { showRewardBundles: vi.fn(), maybeShowPendingChapterPrompt: vi.fn(), revealBoardScene: vi.fn() },
    )
    return dom
  }

  it('lifts the coach line and Hint/Take back under the board in a phone rival game', () => {
    const dom = phoneRivalTurn(['coach-up'], 'Amara (Novice Court)')
    const tray = document.querySelector('#captured-bot')!
    expect(tray.previousElementSibling).toBe(dom.coachTipEl)
    expect(dom.coachTipEl.previousElementSibling?.classList.contains('board-tools')).toBe(true)
    expect(dom.coachTipEl.textContent).toContain('Developed')
    expect(dom.coachTipEl.classList.contains('hidden')).toBe(false)
  })

  it('trial off: the same rival game keeps the authored shell order', () => {
    const dom = phoneRivalTurn([], 'Amara (Novice Court)')
    expect(document.querySelector('#lesson-note')?.nextElementSibling).toBe(dom.coachTipEl)
    expect(document.querySelector('.board-tools')?.nextElementSibling?.classList.contains('instrument-toggles')).toBe(true)
    expect(dom.coachTipEl.hasAttribute('data-coach-up')).toBe(false)
  })

  it('trial on but no rival (puzzle or lesson board): nothing moves', () => {
    const dom = phoneRivalTurn(['coach-up'], null)
    expect(document.querySelector('#lesson-note')?.nextElementSibling).toBe(dom.coachTipEl)
    expect(document.querySelector('#captured-bot')?.previousElementSibling?.classList.contains('board-stage__inner')).toBe(true)
  })
})
