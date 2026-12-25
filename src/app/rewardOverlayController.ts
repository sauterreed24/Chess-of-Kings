import { createFocusTrap, listFocusable } from './a11y/focusTrap'

function focusFirstOverlayControl(root: HTMLElement) {
  const sel =
    'button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  /* A sheet can name its default action (e.g. Advance beside an optional rematch). */
  /* Then the action row; an optional button up in the recap ("Try again") never takes the default. */
  const el =
    root.querySelector<HTMLElement>('[data-autofocus]:not([disabled])') ??
    root.querySelector<HTMLElement>('.reward-actions button:not([disabled])') ??
    root.querySelector<HTMLElement>(sel)
  if (!el) return
  /* A sticky action row is always in view, so focusing it must not scroll a
     tall verdict sheet to its foot: the recap (arc, lesson) opens first. */
  if (el.closest('.reward-actions')) el.focus({ preventScroll: true })
  else el.focus()
}

export type RewardOverlayController = {
  close: () => void
  /** Escape and Back: to the sheet this one came from (`onBack`), else close. */
  dismiss: () => void
  /** Where `dismiss` leads while the current sheet is open. */
  onBack: (back: () => void) => void
  open: (html: string, setup?: (root: HTMLDivElement) => void, cleanup?: () => void) => void
  /** Replace inner HTML while preserving the current cleanup (Chronicle Echo stepping). */
  replaceInner: (html: string, setup?: (root: HTMLDivElement) => void) => void
  reveal: () => void
  isOpen: () => boolean
  /** True for 400 ms after the sheet opens: a held or doubled Escape must not close it unseen. */
  openedJustNow: () => boolean
  /** Replace cleanup callback (runs previous cleanup first). */
  setCleanup: (cleanup: (() => void) | null) => void
}

export type RewardOverlayControllerOptions = {
  /** Fires when visibility becomes open (true) or fully closed (false). */
  onOpenChange?: (open: boolean) => void
  /** Focus target when the element focused before opening is gone on close. */
  fallbackFocus?: () => HTMLElement | null
}

export function createRewardOverlayController(
  el: HTMLDivElement,
  options?: RewardOverlayControllerOptions,
): RewardOverlayController {
  const onOpenChange = options?.onOpenChange
  const trap = createFocusTrap(el)
  let onCleanup: (() => void) | null = null
  let focusBeforeOpen: HTMLElement | null = null
  let openedAt = -Infinity
  let back: (() => void) | null = null

  const runCleanup = () => {
    if (!onCleanup) return
    try {
      onCleanup()
    } catch {
      /* Cleanup failures must never throw */
    }
    onCleanup = null
  }

  const deactivateTrap = () => trap.deactivate()

  const close = () => {
    back = null
    runCleanup()
    deactivateTrap()
    el.classList.add('hidden')
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML = ''
    onOpenChange?.(false)
    const prev = focusBeforeOpen
    focusBeforeOpen = null
    queueMicrotask(() => {
      if (prev && document.contains(prev)) prev.focus()
      /* The saved square may be gone with its scene: never leave focus on <body>. */
      const ae = document.activeElement
      if (!ae || ae === document.body) options?.fallbackFocus?.()?.focus({ preventScroll: true })
    })
  }

  return {
    close,

    dismiss() {
      if (back) back()
      else close()
    },

    onBack(to) {
      back = to
    },

    open(html: string, setup?: (root: HTMLDivElement) => void, cleanup?: () => void) {
      back = null
      runCleanup()
      deactivateTrap()
      const wasHidden = el.classList.contains('hidden')
      if (wasHidden) {
        const ae = document.activeElement
        focusBeforeOpen = ae instanceof HTMLElement && ae !== el ? ae : null
      }
      el.innerHTML = html
      el.classList.remove('hidden')
      el.setAttribute('aria-hidden', 'false')
      if (wasHidden) openedAt = performance.now()
      onCleanup = cleanup ?? null
      setup?.(el)
      onOpenChange?.(true)
      trap.activate()
      queueMicrotask(() => focusFirstOverlayControl(el))
    },

    replaceInner(html: string, setup?: (root: HTMLDivElement) => void) {
      const active = document.activeElement
      const focusId = active instanceof HTMLElement && el.contains(active) ? active.id : ''
      el.innerHTML = html
      setup?.(el)
      trap.activate()
      queueMicrotask(() => {
        const cand = focusId ? document.getElementById(focusId) : null
        if (cand && listFocusable(el).includes(cand) && !cand.closest('.hidden')) {
          cand.focus({ preventScroll: true })
        } else {
          focusFirstOverlayControl(el)
        }
      })
    },

    reveal() {
      const wasHidden = el.classList.contains('hidden')
      el.classList.remove('hidden')
      el.setAttribute('aria-hidden', 'false')
      if (wasHidden) onOpenChange?.(true)
      trap.activate()
      queueMicrotask(() => focusFirstOverlayControl(el))
    },

    isOpen() {
      return !el.classList.contains('hidden')
    },

    openedJustNow() {
      return performance.now() - openedAt < 400
    },

    setCleanup(cleanup: (() => void) | null) {
      runCleanup()
      onCleanup = cleanup
    },
  }
}
