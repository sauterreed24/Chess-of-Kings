import type { ChessUiPayload } from '../gameFlow'
import type { RewardBundle } from '../../types'
import { cameoIdFor, cameoSvg, type CameoMood } from '../../data/art/cameos'
import { ANNOUNCE_TEMPLATES, STATUS_LABELS, STUDY_LINE_GUIDE } from '../../data/strings'
import { describeMove } from '../a11y/moveSpeech'
import { syncCoachUp, syncPhoneHitTarget } from '../labModal'
import {
  BOSS_PROFILE_RE,
  capturedRow,
  formatMoveLedger,
  getCaptured,
  materialLead,
} from '../mainUiFormatters'
import type { MountRuntime } from '../mountContext'

export type ApplyChessUiCallbacks = {
  showRewardBundles: (bundles: RewardBundle[]) => void
  maybeShowPendingChapterPrompt: () => void
  revealBoardScene: () => void
  /** Another dialog has the floor (a leave-board confirm, the keyboard help). */
  sheetBlocked?: () => boolean
}

/**
 * How long to let a game-ending move land and sit before covering or
 * scrolling the board: the carry still in flight plus a beat, at least
 * 700 ms; 0 when nothing is moving (reduced motion, restored boards).
 */
export function landedBeatMs(board: { settleMs(): number } | null | undefined): number {
  const settle = board?.settleMs() ?? 0
  return settle && Math.max(700, settle + 300)
}

function isDomHidden(el: HTMLElement | null | undefined): boolean {
  return !el || el.classList.contains('hidden')
}

/** Collapse the empty brass header once the turn pill is quiet and no dossier is filed. */
function syncIdleInstrumentHeader(rtDom: MountRuntime['dom']): void {
  const header = rtDom.boardStatus.closest('.instrument-header')
  if (!(header instanceof HTMLElement)) return
  const pillOnly =
    isDomHidden(rtDom.aiPersonaEl) &&
    isDomHidden(rtDom.aiFlavorEl) &&
    isDomHidden(rtDom.tacticalPulseEl) &&
    isDomHidden(rtDom.recoveryControls) &&
    !header.classList.contains('instrument-header--steady')
  header.classList.toggle('hidden', pillOnly && isDomHidden(rtDom.boardStatus))
  /* Nothing but the lesson's spoken pill: no room taken, so the board stays put. */
  const pill = rtDom.boardStatus.parentElement
  header.classList.toggle('instrument-header--bare', pillOnly && !!pill?.classList.contains('sr-only'))
  header.classList.toggle('instrument-header--sealed', pillOnly && !!pill?.classList.contains('status-pill-wrap--sealed'))
}

/** A rival pawn-and-a-half up smiles, one as far down frowns: the eval bar shows as much, so nothing leaks. */
const MOOD_CP = 150

export function rivalMood(p: Pick<ChessUiPayload, 'matchOutcome' | 'evalScore' | 'playerColor'>): CameoMood {
  if (p.matchOutcome) return p.matchOutcome === 'win' ? 'grim' : p.matchOutcome === 'loss' ? 'glad' : 'calm'
  const mine = p.playerColor === 'w' ? p.evalScore : -p.evalScore
  return mine >= MOOD_CP ? 'grim' : mine <= -MOOD_CP ? 'glad' : 'calm'
}

/** The rival sits across the board; redrawn only when the face changes. */
function syncRivalFace(el: HTMLElement, p: ChessUiPayload): void {
  const id = cameoIdFor(p.rivalName)
  const key = id ? `${id} ${rivalMood(p)}` : ''
  if (el.dataset.face === key) return
  el.dataset.face = key
  el.innerHTML = id ? cameoSvg(id, rivalMood(p)) : ''
}

export function applyChessUi(
  p: ChessUiPayload,
  rt: MountRuntime,
  callbacks: ApplyChessUiCallbacks,
): void {
  const { dom, play, getFlow, sfx, announcer } = rt
  const flowRef = getFlow()
  /* Speak each move, yours (what was played, and captured or checked) and the
     rival's: the board itself is silent when a piece moves. */
  let spokenMove = ''
  if (p.sanLog.length > play.prevSanLen) {
    for (let i = play.prevSanLen; i < p.sanLog.length; i++) {
      sfx.playMoveSfx(p.sanLog[i] ?? '', p.sanQuality[i] ?? null)
    }
    const last = p.chess.history({ verbose: true }).at(-1)
    if (last) spokenMove = describeMove(last)
  }
  play.prevSanLen = p.sanLog.length

  /* GameFlow's mode-aware ruling; chess.js alone would end a match at the 50-move rule. */
  const isGameOver = p.boardOver ?? p.chess.isGameOver()
  const sideToMove = p.chess.turn() === 'w' ? 'White' : 'Black'
  const fullMove = Math.max(1, Math.floor(p.sanLog.length / 2) + 1)
  const calibration = p.calibration
  const calibrationComplete = !!calibration && calibration.current >= calibration.target

  const sealedQuiet = !p.puzzleSpent && (Boolean(p.puzzleSolved) || (isGameOver && !p.matchOutcome))
  /* GameFlow's status line names a resignation; say so wherever the win shows. */
  const resigned = p.matchOutcome === 'win' && p.status.startsWith('Resigned')
  /* …and a dead draw, whose board still has legal moves, so the reason must be said. */
  const deadDraw = p.matchOutcome === 'draw' && p.status.startsWith('Dead draw')
  /* A study line's end repeats no result: the game was scored once (one verdict). */
  dom.turnPulseEl.textContent = p.matchOutcome
    ? p.studyLine
      ? 'Study line'
      : p.matchOutcome === 'win'
      ? 'Victory sealed'
      : p.matchOutcome === 'loss'
        ? 'Defeat recorded'
        : 'Draw recorded'
    : p.aiThinking
      ? 'Rival pondering'
      : p.puzzleSpent
        ? 'Proof spent'
      : calibrationComplete || sealedQuiet
        ? 'Sealed'
      : `${sideToMove} turn`
  const doneChip = Boolean(p.matchOutcome) || calibrationComplete || sealedQuiet || p.puzzleSpent
  dom.turnPulseEl.classList.toggle('play-chip--white', !p.aiThinking && !doneChip && p.chess.turn() === 'w')
  dom.turnPulseEl.classList.toggle('play-chip--black', !p.aiThinking && !doneChip && p.chess.turn() === 'b')
  dom.turnPulseEl.classList.toggle('play-chip--thinking', p.aiThinking)
  dom.turnPulseEl.classList.toggle('play-chip--done', doneChip)
  dom.moveCounterEl.textContent = calibration
    ? `${Math.min(calibration.current, calibration.target)}/${calibration.target} White moves`
    : `Move ${fullMove} · ${p.sanLog.length} ply`

  /* Status pill — ordinary "White to move." is already implied by the
     instrument command. Keep Check, thinking, seals, and outcomes. */
  const routineTurn = p.status === '' || /^(White|Black) to move\.$/.test(p.status)
  const hideRoutinePill =
    !p.aiThinking &&
    !p.matchOutcome &&
    !calibrationComplete &&
    !p.inCheck &&
    !p.sessionRecovered &&
    routineTurn
  if (p.aiThinking) {
    dom.boardStatus.textContent = STATUS_LABELS.thinking
    dom.boardStatus.classList.remove(
      'status-pill--check',
      'status-pill--win',
      'status-pill--loss',
      'status-pill--draw',
    )
    dom.boardStatus.classList.add('status-pill--thinking')
  } else if (p.matchOutcome === 'win') {
    dom.boardStatus.textContent = resigned ? 'Rival resigned' : STATUS_LABELS.win
    dom.boardStatus.classList.remove('status-pill--check', 'status-pill--thinking')
    dom.boardStatus.classList.add('status-pill--win')
    dom.boardStatus.classList.remove('status-pill--loss', 'status-pill--draw')
  } else if (p.matchOutcome === 'loss') {
    dom.boardStatus.textContent = STATUS_LABELS.loss
    dom.boardStatus.classList.remove('status-pill--check', 'status-pill--thinking')
    dom.boardStatus.classList.add('status-pill--loss')
    dom.boardStatus.classList.remove('status-pill--win', 'status-pill--draw')
  } else if (p.matchOutcome === 'draw') {
    dom.boardStatus.textContent = deadDraw ? 'Dead draw' : STATUS_LABELS.draw
    dom.boardStatus.classList.remove('status-pill--check', 'status-pill--thinking')
    dom.boardStatus.classList.add('status-pill--draw')
    dom.boardStatus.classList.remove('status-pill--win', 'status-pill--loss')
  } else {
    dom.boardStatus.textContent = calibrationComplete ? 'Proof sealed.' : p.status
    dom.boardStatus.classList.toggle('status-pill--check', p.inCheck)
    dom.boardStatus.classList.remove('status-pill--thinking', 'status-pill--win', 'status-pill--loss', 'status-pill--draw')
  }
  /* Live rival game: the header keeps its rows laid out (hidden ones only go
     invisible), so the board stops jumping ~40px on every move as the
     Thinking pill, dossier and pulse lines come and go (playtest, phone).
     The pill turns screen-reader-only there; it stays a live region. */
  const header = dom.boardStatus.closest('.instrument-header')
  if (header instanceof HTMLElement) {
    const steady = Boolean(p.aiPersona)
    header.classList.toggle('instrument-header--steady', steady)
    /* The result pill takes the reply line's place, row for row. */
    header.classList.toggle('instrument-header--over', steady && Boolean(p.matchOutcome))
    /* A lesson has no dossier: its Thinking and Check pill is spoken only (the
       guide and the board say the same). Its last word ("Checkmate.") shows,
       except where that would push the board down (phones, style.css). */
    const sealed = !steady && doneChip
    dom.boardStatus.parentElement?.classList.toggle('sr-only', !sealed && !p.matchOutcome)
    dom.boardStatus.parentElement?.classList.toggle('status-pill-wrap--sealed', sealed)
  }
  dom.boardStatus.classList.toggle('hidden', hideRoutinePill)
  dom.boardStatus.parentElement?.classList.toggle('hidden', hideRoutinePill)

  /* Board-stage outcome flash */
  dom.boardStage.classList.toggle(
    'board-stage--victory',
    p.matchOutcome === 'win',
  )
  dom.boardStage.classList.toggle('board-stage--loss', p.matchOutcome === 'loss')
  dom.boardStage.classList.toggle('board-stage--finisher', p.matchOutcome === 'win')
  const gameActive = !doneChip && !isGameOver
  dom.boardStage.classList.toggle('board-stage--white-turn', gameActive && p.chess.turn() === 'w')
  dom.boardStage.classList.toggle('board-stage--black-turn', gameActive && p.chess.turn() === 'b')
  const bossProfile = Boolean(p.aiPersona && BOSS_PROFILE_RE.test(p.aiPersona))
  dom.boardStage.classList.toggle('board-stage--boss', bossProfile)
  dom.boardStage.classList.toggle(
    'board-stage--neutral',
    !p.matchOutcome || p.matchOutcome === 'draw',
  )

  if (p.aiPersona && !p.aiThinking) {
    dom.aiPersonaEl.textContent = p.aiPersona
    dom.aiPersonaEl.classList.remove('hidden')
  } else if (p.aiThinking && p.aiPersona) {
    dom.aiPersonaEl.textContent = `Reading the board… — ${p.aiPersona}`
    dom.aiPersonaEl.classList.remove('hidden')
  } else {
    dom.aiPersonaEl.classList.add('hidden')
  }
  syncRivalFace(dom.rivalFaceEl, p)
  /* A relief game gets a fixed second line, so the handicap is never clipped. */
  dom.aiPersonaEl.classList.toggle('ai-persona--relief', /relief/.test(p.aiPersona ?? ''))
  if (p.aiFlavor) {
    dom.aiFlavorEl.textContent = p.aiFlavor
    dom.aiFlavorEl.classList.remove('hidden')
  } else {
    dom.aiFlavorEl.classList.add('hidden')
  }
  if (p.tacticalPulse && !p.aiThinking) {
    dom.tacticalPulseEl.textContent = p.tacticalPulse
    dom.tacticalPulseEl.classList.remove('hidden')
  } else {
    dom.tacticalPulseEl.classList.add('hidden')
  }
  if (p.sessionRecovered && !play.prevSessionRecovered) {
    dom.boardStatus.classList.add('status-pill--recovered')
    sfx.playMoveSfx('O-O', 'good')
    window.setTimeout(() => dom.boardStatus.classList.remove('status-pill--recovered'), 1800)
  }
  play.prevSessionRecovered = p.sessionRecovered
  /* Fold slip announcement into the single live-region say() below so a
     simultaneous rival reply cannot overwrite it. */
  const justSlipped = p.puzzleSlipped && !play.prevPuzzleSlipped
  play.prevPuzzleSlipped = p.puzzleSlipped
  dom.boardGuide.textContent = p.boardGuide
  dom.mobileBoardGuide.textContent = p.boardGuide
  dom.recoveryControls.classList.toggle('hidden', !p.sessionRecovered)
  syncPhoneHitTarget(dom.recoveryControls.querySelector<HTMLElement>('#btn-recovery-dismiss'), p.sessionRecovered)
  syncIdleInstrumentHeader(dom)

  /* While the rival thinks, Take back and Hint keep their slots (disabled) so
     Reset never stretches under a finger reaching for Take back (BI-1). */
  const holdSlot = p.aiThinking && p.sanLog.length > 0 && !p.matchOutcome
  dom.btnUndo.disabled = !p.canUndo
  dom.btnUndo.hidden = !p.canUndo && !(holdSlot && !calibration)
  dom.btnRunBack.hidden = !p.canRetry
  /* Take back / Reset occupy a second phone row before any ply exists.
     Phone puzzles already dock Prove; Reset wraps full-width under Advance
     after a seal. Take back retries the one-move proof — but a spent proof
     (the board ended without it) needs Reset, or a phone player is stuck.
     Phone calibration hides Hint so Prove|Reset stay on one row after the first ply. */
  const tools = dom.btnUndo.closest('.board-tools')
  const nextDocked =
    tools instanceof HTMLElement &&
    tools.contains(dom.btnNext) &&
    !dom.btnNext.classList.contains('hidden')
  const idleTools = p.sanLog.length === 0
  const puzzleDocked = nextDocked && !calibration
  dom.btnHint.disabled = !p.canHint
  dom.btnHint.hidden = !(p.canHint || holdSlot) || (nextDocked && !!calibration)
  dom.btnReset.dataset.puzzleSpent = String(p.puzzleSpent) /* read again on phone resize (labModal) */
  dom.btnReset.hidden = idleTools || (puzzleDocked && !p.puzzleSpent)
  syncPhoneHitTarget(dom.btnHint, !dom.btnHint.hidden)
  syncPhoneHitTarget(dom.btnReset, !dom.btnReset.hidden)
  syncPhoneHitTarget(dom.btnUndo, !dom.btnUndo.hidden)
  syncPhoneHitTarget(dom.btnRunBack, !dom.btnRunBack.hidden)
  if (tools instanceof HTMLElement) {
    tools.classList.toggle(
      'hidden',
      !nextDocked &&
        dom.btnHint.hidden &&
        dom.btnUndo.hidden &&
        dom.btnRunBack.hidden &&
        dom.btnReset.hidden,
    )
  }
  const ledgerKey = `${p.sanLog.length}|${p.ledgerFp}`
  if (ledgerKey !== play.lastLedgerKey) {
    play.lastLedgerKey = ledgerKey
    const ledgerHtml = formatMoveLedger(p.sanLog, p.sanQuality)
    dom.moveLedger.innerHTML = ledgerHtml
    dom.moveLedger.scrollTop = dom.moveLedger.scrollHeight
    const heading = dom.moveLedger.previousElementSibling
    if (heading instanceof HTMLElement) heading.style.fontSize = '0.7rem'
  }

  if (calibration) {
    const calKey = `${calibration.current}\t${calibration.target}`
    if (calKey !== play.lastCalKey) {
      play.lastCalKey = calKey
      const rawTarget = Math.floor(Number(calibration.target))
      const rawCurrent = Math.floor(Number(calibration.current))
      const target = Number.isFinite(rawTarget) ? Math.max(0, Math.min(120, rawTarget)) : 0
      const current = Number.isFinite(rawCurrent) ? Math.max(0, Math.min(target, rawCurrent)) : 0
      if (dom.btnNext.disabled) {
        const left = target - current
        dom.btnNextHint.textContent = left === 1 ? '1 remaining' : `${left} remaining`
      }
      const railLabel = dom.calibrationRail.querySelector('.calibration-rail__label')
      if (railLabel instanceof HTMLElement) {
        railLabel.textContent = `${current} / ${target} inscribed`
        railLabel.style.fontSize = '0.7rem'
      }
      dom.calibrationRail.setAttribute(
        'aria-label',
        `${current} of ${target} White moves inscribed`,
      )
      dom.calibrationTrack.innerHTML = Array.from({ length: target }, (_, i) => {
        const filled = i < current
        return `<span class="cal-dot${filled ? ' cal-dot--on' : ''}" aria-hidden="true" style="width:16px;height:16px"></span>`
      }).join('')
    }
    dom.calibrationRail.classList.remove('hidden')
  } else {
    play.lastCalKey = ''
    dom.calibrationRail.classList.add('hidden')
  }

  /* Check square highlight */
  const b = flowRef?.board
  /* The mated king keeps its crimson ring on the final board, so the player
     can see what ended the game (inCheck is off once the scene is terminal). */
  if (b && ((p.inCheck && !p.aiThinking) || p.chess.isCheckmate())) {
    const k = p.chess.findPiece({ type: 'k', color: p.chess.turn() })
    b.setCheckSquare(k[0] ?? null)
  } else {
    b?.setCheckSquare(null)
  }

  /* Coach tip — your move's feedback stays up while the rival ponders
     (that's your reading window); GameFlow clears it when the rival
     replies, so it never lingers as stale advice. */
  if (p.coachTip || p.mentorInsight) {
    dom.coachTipEl.textContent = p.mentorInsight ?? p.coachTip ?? ''
    dom.coachTipEl.classList.remove('hidden')
  } else {
    dom.coachTipEl.classList.add('hidden')
  }
  /* Trial coach-up: on phones a rival game lifts the tip and Hint/Take back under the board. */
  if (flowRef?.trials.has('coach-up')) syncCoachUp(dom.coachTipEl.ownerDocument, Boolean(p.aiPersona))

  /* Eval bar + captured material (match mode) — skip DOM when score/FEN unchanged (RAF batching). */
  if (play.showEvalBar) {
    if (play.lastEvalScore !== p.evalScore) {
      play.lastEvalScore = p.evalScore
      const clamped = Math.max(-600, Math.min(600, p.evalScore))
      const pct = 50 + clamped / 12
      dom.evalBarFill.style.height = `${Math.max(3, Math.min(97, pct))}%`
      const abs = Math.abs(p.evalScore)
      if (abs < 15) {
        dom.evalBarScore.textContent = '0.0'
      } else {
        const val = (Math.abs(p.evalScore) / 100).toFixed(1)
        dom.evalBarScore.textContent = p.evalScore > 0 ? `+${val}` : `-${val}`
      }
    }
    const skin = flowRef?.getSelectedPieceSkin() ?? 'classic-royal'
    const capturedKey = `${skin}|${p.fen}`
    if (capturedKey !== play.lastCapturedFen) {
      play.lastCapturedFen = capturedKey
      const { byWhite, byBlack } = getCaptured(p.chess)
      const lead = materialLead(p.chess)
      dom.capturedTop.innerHTML = capturedRow(byWhite, 'b', skin, lead)
      dom.capturedBot.innerHTML = capturedRow(byBlack, 'w', skin, -lead)
    }
  }

  /* A study line's end is not a new verdict: the game was scored once. */
  if (p.matchOutcome && !p.studyLine) play.latestResolvedForRecap = p

  /* Announce a terminal outcome at most once per scene. The key
   * combines outcome + ledger fingerprint so a new game on the same
   * scene reannounces. Rival name comes from the AI persona when
   * available, falling back to "the rival" for narrative scenes. */
  if (p.matchOutcome) {
    const key = `${p.matchOutcome}|${p.ledgerFp}`
    if (key !== play.announcedOutcomeKey) {
      play.announcedOutcomeKey = key
      const rival = p.aiPersona?.replace(/\s*\(.*\)/, '').trim() || 'the rival'
      const tmpl =
        p.matchOutcome === 'win'
          ? ANNOUNCE_TEMPLATES.matchWin
          : p.matchOutcome === 'loss'
            ? ANNOUNCE_TEMPLATES.matchLoss
            : ANNOUNCE_TEMPLATES.matchDraw
      /* One message: a second say() in the same render replaces the first. */
      const why = resigned
        ? 'The rival resigns. '
        : deadDraw
          ? 'Dead draw: neither side can force a win. '
          : ''
      if (p.studyLine) {
        announcer.say(`${spokenMove ? `${spokenMove} ` : ''}${STUDY_LINE_GUIDE[p.matchOutcome === 'draw' ? 'draw' : 'loss']}`)
      } else {
        sfx.playEventSfx(p.matchOutcome === 'win' ? 'victory' : p.matchOutcome === 'loss' ? 'defeat' : 'draw')
        announcer.say(`${spokenMove ? `${spokenMove} ` : ''}${why}${tmpl} ${rival}.`)
      }
      spokenMove = ''
    }
  } else if (p.puzzleSpent) {
    const key = `spent|${p.ledgerFp}`
    if (key !== play.announcedOutcomeKey) {
      play.announcedOutcomeKey = key
      announcer.say(`${spokenMove ? `${spokenMove} ` : ''}${p.boardGuide}`)
      spokenMove = ''
    }
  } else if (sealedQuiet || calibrationComplete) {
    const key = `sealed|${p.ledgerFp}`
    if (key !== play.announcedOutcomeKey) {
      play.announcedOutcomeKey = key
      if (sealedQuiet) sfx.playEventSfx('solved')
      announcer.say(`${spokenMove ? `${spokenMove} ` : ''}${ANNOUNCE_TEMPLATES.proofSealed}`)
      spokenMove = ''
    }
  } else {
    if (play.announcedOutcomeKey) play.announcedOutcomeKey = ''
    if (justSlipped) {
      sfx.playEventSfx('slip')
      announcer.say(`${spokenMove ? `${spokenMove} ` : ''}${p.boardGuide}`)
      spokenMove = ''
    }
  }
  if (spokenMove) announcer.say(spokenMove)

  const rewards = flowRef?.consumePendingRewards() ?? []
  let sheet: RewardBundle[] | null = null
  if (rewards.length) {
    const key = p.matchOutcome ? `${p.matchOutcome}|${p.ledgerFp}` : `reward|${p.ledgerFp}`
    play.recapShownForKey = key
    sheet = rewards
  } else if (p.matchOutcome && !p.studyLine && play.latestResolvedForRecap) {
    const key = `${p.matchOutcome}|${p.ledgerFp}`
    if (key !== play.recapShownForKey) {
      play.recapShownForKey = key
      /* Losses and draws still earn a Verdict Recap — rating delta, study line, rematch. */
      sheet = []
    }
  } else {
    if (!p.matchOutcome) play.recapShownForKey = ''
    callbacks.maybeShowPendingChapterPrompt()
  }

  if (sheet) {
    /* Let the final move land and sit a beat before the sheet covers the
       board (playtest: it opened mid-flight, under the flying piece). Under
       reduced motion nothing flies, so it opens at once. Any input that would
       act on the board or leave it opens a waiting sheet at once (mountApp
       revealPendingSheet); another open dialog defers it, so the two never
       stack or fight over focus. It only ever opens over its own final
       position: on any other board it drops itself. */
    const wait = landedBeatMs(flowRef?.board)
    window.clearTimeout(play.sheetTimer)
    play.sheetTimer = 0
    play.pendingSheet = null
    const bundles = sheet
    if (!wait) {
      callbacks.showRewardBundles(bundles)
    } else {
      const key = play.recapShownForKey
      const open = (): boolean => {
        window.clearTimeout(play.sheetTimer)
        play.sheetTimer = 0
        if (play.recapShownForKey !== key || getFlow()?.chess.fen() !== p.fen) {
          play.pendingSheet = null
          return false
        }
        if (callbacks.sheetBlocked?.()) {
          play.sheetTimer = window.setTimeout(open, 150)
          return true
        }
        play.pendingSheet = null
        callbacks.showRewardBundles(bundles)
        return true
      }
      play.pendingSheet = open
      play.sheetTimer = window.setTimeout(open, wait)
    }
  }

  if (play.pendingBoardReveal) {
    play.pendingBoardReveal = false
    callbacks.revealBoardScene()
  }
}
