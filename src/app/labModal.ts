/**
 * Top nav stays the way out of a live simulation on wide screens.
 * Phone labs already have ← Chapters on the overlay bar; stacking
 * Title / Chapters / Duel above it was duplicate chrome. Hide with
 * `.hidden` (display:none), not inert — inert left the buttons looking
 * enabled while swallowing clicks.
 */
export const PHONE_LAB_NAV_QUERY = '(max-width: 700px)'

export function isPhoneLabNav(): boolean {
  return window.matchMedia?.(PHONE_LAB_NAV_QUERY)?.matches ?? false
}

/** Phone overlay bars are too narrow for `Chapter I · Early chess — scholarly court`. */
export function applyLabOverlayCaption(el: HTMLElement, full: string, short: string): void {
  el.dataset.labFull = full
  el.dataset.labShort = short
  el.setAttribute('title', full)
  syncLabOverlayCaption(el)
}

export function syncLabOverlayCaption(el: HTMLElement | null | undefined): void {
  if (!el) return
  const full = el.dataset.labFull
  const short = el.dataset.labShort
  if (!full) return
  const phone = isPhoneLabNav()
  const text = phone && short ? short : full
  el.textContent = text
  el.style.fontSize = '0.7rem'
  if (phone && short && short !== full) {
    el.setAttribute('aria-label', full)
  } else {
    el.removeAttribute('aria-label')
  }
}

const PHONE_PUZZLE_DEPTH = '.story-beat, .teaching, .teaching-more, .hint-block, .lesson-lead'

/** Duel (and other non-chronicle lab modes) reuse `#narrative-body` without
 *  `renderScene`. Leftover puzzle/calibration markers would keep hiding the
 *  dossier, ledger, and sound row on phones. */
export function clearPhoneLessonMarkers(narrativeBody: HTMLElement | null | undefined): void {
  if (!narrativeBody) return
  narrativeBody.removeAttribute('data-puzzle-lesson')
  narrativeBody.removeAttribute('data-calibration-lesson')
}

const PHONE_HIT_PX = '44px'

/** Phone tool-row buttons keep a 44px hit target without a stylesheet bump. */
function stylePhoneHitTarget(el: HTMLElement | null | undefined, on: boolean): void {
  if (!el) return
  if (on) {
    el.style.boxSizing = 'border-box'
    el.style.minHeight = PHONE_HIT_PX
    el.style.minWidth = PHONE_HIT_PX
  } else {
    el.style.boxSizing = ''
    el.style.minHeight = ''
    el.style.minWidth = ''
  }
}

/** applyChessUi unhides Reset after the first ply; restyle without waiting for a resize. */
export function syncPhoneHitTarget(el: HTMLElement | null | undefined, visible: boolean): void {
  stylePhoneHitTarget(el, isPhoneLabNav() && visible)
}

/** Lore / dossier summaries are flex but CSS floors them at 2.4rem (~41px). */
export function syncPhoneDossierFolds(root: ParentNode | null | undefined): void {
  if (!root) return
  for (const el of root.querySelectorAll<HTMLElement>('.dossier-fold__summary')) {
    syncPhoneHitTarget(el, true)
  }
}

/** Title privacy anchors are `display:inline`; min-height only grows an inline-block box. */
export function syncPhoneInlineHitTarget(el: HTMLElement | null | undefined, visible: boolean): void {
  if (!el) return
  const on = isPhoneLabNav() && visible
  if (on) {
    el.style.display = 'inline-block'
    el.style.verticalAlign = 'middle'
  } else {
    el.style.display = ''
    el.style.verticalAlign = ''
  }
  stylePhoneHitTarget(el, on)
}

/** `.primary--advance` is width:100% / column so it can sit under the manuscript.
 *  Inline overrides keep CSS gzip untouched while Prove shares the Hint row. */
function styleDockedProve(next: HTMLButtonElement, docked: boolean): void {
  const sub = next.querySelector('#btn-next-hint')
  if (docked) {
    next.style.width = 'auto'
    next.style.flex = '1 1 auto'
    next.style.minWidth = '7rem'
    next.style.flexDirection = 'row'
    next.style.padding = '0.65rem 0.7rem'
    next.style.boxSizing = 'border-box'
    next.style.minHeight = PHONE_HIT_PX
    sub?.classList.add('hidden')
  } else {
    next.style.width = ''
    next.style.flex = ''
    next.style.minWidth = ''
    next.style.flexDirection = ''
    next.style.padding = ''
    next.style.boxSizing = ''
    next.style.minHeight = ''
    sub?.classList.remove('hidden')
  }
}

/** Phone puzzles and the opening calibration already put the command on the
 *  marble; hiding the whole body also collapses the duplicate teaching card
 *  and docks Prove next to Hint so it stays on screen. */
export function syncPhonePuzzleLesson(narrativeBody: HTMLElement | null | undefined): void {
  if (!narrativeBody) return
  const phone = isPhoneLabNav()
  const puzzle = narrativeBody.hasAttribute('data-puzzle-lesson')
  const calibration = narrativeBody.hasAttribute('data-calibration-lesson')
  const hide = phone && (puzzle || calibration)
  narrativeBody.classList.toggle('hidden', hide)
  narrativeBody.querySelectorAll(PHONE_PUZZLE_DEPTH).forEach((node) => {
    node.classList.toggle('hidden', hide)
  })
  const scope: ParentNode = narrativeBody.closest('#app') ?? narrativeBody.ownerDocument ?? narrativeBody
  syncCoachUp(scope) /* twin of applyChessUi's coach-up placement */
  const next = scope.querySelector<HTMLButtonElement>('#btn-next')
  const tools = scope.querySelector('.board-tools')
  const actions = scope.querySelector('.narrative-actions')
  const manuscript = scope.querySelector('#manuscript-panel')
  const hideMatchChrome = puzzle || (phone && calibration)
  scope.querySelector('.move-ledger-wrap')?.classList.toggle('hidden', hideMatchChrome)
  scope.querySelector('.instrument-toggles')?.classList.toggle('hidden', hideMatchChrome)
  const lessonNote = scope.querySelector('#lesson-note')
  if (lessonNote) lessonNote.classList.toggle('hidden', hideMatchChrome)
  /* Resize docks Prove without a chess update; keep Reset in lockstep.
     Phone calibration also hides Hint so Prove|Reset share one row.
     A spent Hint (Archive reply / sealed) stays hidden when the lab widens. */
  const reset = scope.querySelector<HTMLButtonElement>('#btn-reset')
  const hintBtn = scope.querySelector<HTMLButtonElement>('#btn-hint')
  const undo = scope.querySelector<HTMLButtonElement>('#btn-undo')
  const sfx = scope.querySelector<HTMLButtonElement>('#btn-sfx')
  const moveGuard = scope.querySelector<HTMLButtonElement>('#btn-move-guard')
  const idleTools = !scope.querySelector('#move-ledger .ledger-row')
  /* A spent proof (board over without it) keeps Reset: it is the only way on. */
  if (reset) reset.hidden = idleTools || (phone && puzzle && reset.dataset.puzzleSpent !== 'true')
  if (hintBtn && calibration) hintBtn.hidden = phone || hintBtn.disabled
  const togglesOn = !scope.querySelector('.instrument-toggles')?.classList.contains('hidden')
  stylePhoneHitTarget(sfx, phone && togglesOn)
  stylePhoneHitTarget(moveGuard, phone && togglesOn)
  if (!next || !tools || !actions || !manuscript) return
  /* Moving a node blurs it: move Advance only when it is out of place, and
     keep focus on it when it must move (focus fell to <body>, KS9-1). */
  const dock = (to: Element, after: boolean) => {
    if (after ? to.nextElementSibling === next : to.firstElementChild === next) return
    const had = next.ownerDocument.activeElement === next
    if (after) to.after(next)
    else to.prepend(next)
    if (had) next.focus({ preventScroll: true })
  }
  if (hide) {
    const hint = tools.querySelector('#btn-hint')
    dock(hint ?? tools, !!hint)
    styleDockedProve(next, true)
    stylePhoneHitTarget(hintBtn, Boolean(hintBtn && !hintBtn.hidden))
    stylePhoneHitTarget(reset, Boolean(reset && !reset.hidden))
    stylePhoneHitTarget(undo, Boolean(undo && !undo.hidden))
    tools.classList.remove('hidden')
    manuscript.classList.add('hidden')
  } else {
    styleDockedProve(next, false)
    /* Phone matches keep Hint/Reset on the marble. Resize re-runs this
       undock path — restyle visible tools instead of stripping the 44px
       floor until the next ply. */
    const phoneMatchTools = phone && !puzzle && !calibration
    stylePhoneHitTarget(hintBtn, phoneMatchTools && Boolean(hintBtn && !hintBtn.hidden))
    stylePhoneHitTarget(reset, phoneMatchTools && Boolean(reset && !reset.hidden))
    stylePhoneHitTarget(undo, phoneMatchTools && Boolean(undo && !undo.hidden))
    dock(actions, false)
    const runBack = scope.querySelector<HTMLButtonElement>('#btn-run-back')
    tools.classList.toggle(
      'hidden',
      Boolean(
        (!hintBtn || hintBtn.hidden) &&
          (!undo || undo.hidden) &&
          (!runBack || runBack.hidden) &&
          (!reset || reset.hidden),
      ),
    )
    manuscript.classList.remove('hidden')
  }
}

/** Trial coach-up: in a phone rival game, Hint/Take back and the coach line
 *  sit just under the board (above the captured tray and ledger), in view
 *  without scrolling. applyChessUi passes `on`; a resize reuses its mark. */
export function syncCoachUp(scope: ParentNode, on?: boolean): void {
  const tip = scope.querySelector<HTMLElement>('#coach-tip')
  const tools = scope.querySelector('.board-tools')
  const tray = scope.querySelector('#captured-bot')
  if (!tip || !tools || !tray) return
  if (on !== undefined) tip.toggleAttribute('data-coach-up', on)
  /* Moving a node blurs it: hand focus back to a keyboard player on Hint. */
  const focused = tip.ownerDocument.activeElement
  if (isPhoneLabNav() && tip.hasAttribute('data-coach-up')) {
    if (tray.previousElementSibling !== tip) tray.before(tools, tip)
  } else if (tools.nextElementSibling === tip) {
    scope.querySelector('.instrument-toggles')?.before(tools)
    scope.querySelector('#lesson-note')?.after(tip)
  }
  if (focused instanceof HTMLElement && focused !== tip.ownerDocument.activeElement) focused.focus()
}

export function setTopBarInertForLab(topBar: HTMLElement, labActive: boolean): void {
  topBar.inert = false
  topBar.removeAttribute('inert')
  const phoneLab = labActive && isPhoneLabNav()
  topBar.classList.toggle('hidden', phoneLab)
  topBar.setAttribute('aria-hidden', phoneLab ? 'true' : 'false')
  topBar.classList.toggle('top-bar--over-lab', labActive && !phoneLab)
  topBar.ownerDocument.getElementById('narrative-kbd-hint')?.classList.toggle('hidden', phoneLab)

  const sheet = topBar.ownerDocument.querySelector<HTMLElement>('.lab-overlay__sheet')
  if (!sheet) return
  if (phoneLab) {
    sheet.style.top = '0px'
    sheet.style.maxHeight = '100svh'
  } else {
    sheet.style.removeProperty('top')
    sheet.style.removeProperty('max-height')
  }
}
