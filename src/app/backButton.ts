/**
 * The Back button (Android, browser) steps out of whatever is open, like
 * Escape: a dialog, then a sheet, then the passage. Before this it left the
 * game, losing the sheet the player was reading (playtest BI-7).
 *
 * One history entry of ours sits above the page while something is open. It is
 * never popped from code (that would race the next push): with nothing open, a
 * Back press that lands here goes on to where the player was heading.
 */
export interface BackButtonDeps {
  isOpen(): boolean
  /** Close the topmost open thing (may ask first). */
  dismiss(): void
}

export function attachBackButton(win: Window, deps: BackButtonDeps): void {
  /* After a reload our entry may still be the current one. */
  let armed = (win.history.state as { cok?: number } | null)?.cok === 1
  const arm = () => {
    if (armed || !deps.isOpen()) return
    armed = true
    win.history.pushState({ cok: 1 }, '')
  }
  /* Everything that opens does so from a press; look once its handlers have run. */
  const later = () => win.setTimeout(arm, 0)
  win.addEventListener('click', later)
  /* A dragged move ends without a click. */
  win.addEventListener('pointerup', later)
  win.addEventListener('keydown', later)
  win.addEventListener('popstate', () => {
    if (!armed) return
    armed = false
    if (!deps.isOpen()) {
      win.history.back()
      return
    }
    deps.dismiss()
    later()
  })
  /* A saved game opens on its board with no press at all. */
  later()
}
