import { describe, expect, it, vi } from 'vitest'
import { createRewardOverlayController } from './rewardOverlayController'

describe('createRewardOverlayController', () => {
  it('invokes onOpenChange when opening and closing', () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    const hook = vi.fn()
    const c = createRewardOverlayController(el, { onOpenChange: hook })
    c.open('<p>x</p>')
    expect(hook).toHaveBeenLastCalledWith(true)
    c.close()
    expect(hook).toHaveBeenLastCalledWith(false)
  })

  it('dismiss goes back to the sheet this one came from, once', () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    const c = createRewardOverlayController(el)
    const back = vi.fn(() => c.open('<p>verdict</p>'))
    c.open('<p>verdict</p>')
    c.open('<p>review</p>', () => c.onBack(back))
    c.dismiss()
    expect(back).toHaveBeenCalledOnce()
    expect(el.textContent).toBe('verdict')
    c.dismiss()
    expect(back).toHaveBeenCalledOnce()
    expect(c.isOpen()).toBe(false)
  })

  it('falls back to a live control when the square focused before the sheet is gone (KS9-1)', async () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    const square = document.createElement('button')
    const advance = document.createElement('button')
    document.body.append(el, square, advance)
    const c = createRewardOverlayController(el, { fallbackFocus: () => advance })
    square.focus()
    c.open('<button type="button">Advance</button>')
    await vi.waitFor(() => expect(el.contains(document.activeElement)).toBe(true))
    square.remove() /* the next scene replaced the board */
    c.close()
    await Promise.resolve()
    expect(document.activeElement).toBe(advance)

    /* The saved square still there: it gets focus back, as before. */
    document.body.append(square)
    square.focus()
    c.open('<button type="button">Advance</button>')
    await vi.waitFor(() => expect(el.contains(document.activeElement)).toBe(true))
    c.close()
    await Promise.resolve()
    expect(document.activeElement).toBe(square)
    el.remove()
    square.remove()
    advance.remove()
  })

  it('invokes onOpenChange(true) when reveal unhides prepared content', async () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    const hook = vi.fn()
    document.body.appendChild(el)
    const c = createRewardOverlayController(el, { onOpenChange: hook })
    c.replaceInner('<button type="button" id="rbtn">ok</button>')
    expect(hook).not.toHaveBeenCalled()
    c.reveal()
    await vi.waitFor(() => expect(hook).toHaveBeenCalledWith(true))
    c.close()
    expect(hook).toHaveBeenLastCalledWith(false)
    el.remove()
  })

  it('focuses a pinned verdict action without scrolling the recap away', async () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    document.body.appendChild(el)
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    const c = createRewardOverlayController(el)
    c.open('<div class="reward-sheet"><p>recap</p><div class="echo-controls reward-actions"><button type="button" id="adv">Advance</button></div></div>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('adv'))
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
    c.close()
    c.open('<div class="reward-sheet"><button type="button" id="plain">Close</button></div>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('plain'))
    expect(focus).toHaveBeenLastCalledWith()
    focus.mockRestore()
    c.close()
    el.remove()
  })

  it('focuses a sheet\'s marked default action over an earlier optional one', async () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    document.body.appendChild(el)
    const c = createRewardOverlayController(el)
    c.open('<div class="reward-sheet"><div class="echo-controls reward-actions"><button type="button" id="opt">Rematch</button><button type="button" id="adv" data-autofocus>Advance</button></div></div>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('adv'))
    c.close()
    el.remove()
  })

  it('open runs cleanup from previous open before replacing content', () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    const c = createRewardOverlayController(el)
    const first = vi.fn()
    const second = vi.fn()
    c.open('<p>a</p>', undefined, first)
    expect(c.isOpen()).toBe(true)
    c.open('<p>b</p>', undefined, second)
    expect(first).toHaveBeenCalledTimes(1)
    expect(el.innerHTML).toContain('b')
  })

  it('close runs cleanup and hides', () => {
    const el = document.createElement('div')
    const cleanup = vi.fn()
    const c = createRewardOverlayController(el)
    c.open('<p>x</p>', undefined, cleanup)
    expect(el.getAttribute('aria-hidden')).toBe('false')
    c.close()
    expect(cleanup).toHaveBeenCalled()
    expect(c.isOpen()).toBe(false)
    expect(el.getAttribute('aria-hidden')).toBe('true')
    expect(el.innerHTML).toBe('')
  })

  it('replaceInner preserves cleanup until close', () => {
    const el = document.createElement('div')
    const cleanup = vi.fn()
    const c = createRewardOverlayController(el)
    c.setCleanup(cleanup)
    c.replaceInner('<p>step</p>')
    c.reveal()
    expect(c.isOpen()).toBe(true)
    c.close()
    expect(cleanup).toHaveBeenCalled()
  })

  it('setCleanup replaces prior cleanup', () => {
    const el = document.createElement('div')
    const a = vi.fn()
    const b = vi.fn()
    const c = createRewardOverlayController(el)
    c.setCleanup(a)
    c.setCleanup(b)
    expect(a).toHaveBeenCalledTimes(1)
    c.close()
    expect(b).toHaveBeenCalledTimes(1)
  })

  it('focuses first control on open and restores focus on close', async () => {
    const trigger = document.createElement('button')
    trigger.id = 'trigger'
    document.body.appendChild(trigger)
    trigger.focus()

    const el = document.createElement('div')
    el.classList.add('hidden')
    document.body.appendChild(el)
    const c = createRewardOverlayController(el)
    c.open('<button type="button" id="inner">OK</button>')

    await vi.waitFor(() => expect(document.activeElement?.id).toBe('inner'))

    c.close()
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('trigger'))

    trigger.remove()
    el.remove()
  })

  it('reveal focuses first control after content was prepared while hidden', async () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    el.setAttribute('aria-hidden', 'true')
    document.body.appendChild(el)
    const c = createRewardOverlayController(el)
    c.replaceInner('<button type="button" id="echo-btn">OK</button>')
    c.reveal()
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('echo-btn'))
    c.close()
    el.remove()
  })

  it('traps Tab within the overlay', async () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    document.body.appendChild(el)
    const c = createRewardOverlayController(el)
    c.open(
      '<button type="button" id="first">First</button><button type="button" id="second">Second</button>',
    )
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('first'))

    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(document.activeElement?.id).toBe('second')

    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(document.activeElement?.id).toBe('first')

    c.close()
    el.remove()
  })

  it('keeps original restore target when open is called again without close', async () => {
    const trigger = document.createElement('button')
    trigger.id = 'outer'
    document.body.appendChild(trigger)
    trigger.focus()

    const el = document.createElement('div')
    el.classList.add('hidden')
    document.body.appendChild(el)
    const c = createRewardOverlayController(el)
    c.open('<p>step one</p>')
    c.open('<button type="button" id="inner">OK</button>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('inner'))
    c.close()
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('outer'))

    trigger.remove()
    el.remove()
  })

  it('replaceInner preserves focus on the active control id and falls back if disabled', async () => {
    const el = document.createElement('div')
    el.classList.add('hidden')
    document.body.appendChild(el)
    const c = createRewardOverlayController(el)
    c.open('<button type="button" id="btn-echo-prev">Prev</button><button type="button" id="btn-echo-play">Play</button>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('btn-echo-prev'))

    const playBtn = el.querySelector<HTMLButtonElement>('#btn-echo-play')!
    playBtn.focus()
    c.replaceInner('<button type="button" id="btn-echo-prev">Prev</button><button type="button" id="btn-echo-play">Pause</button>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('btn-echo-play'))
    expect(document.activeElement?.textContent).toBe('Pause')

    /* If the previously focused control becomes disabled or hidden, fall back to first enabled control. */
    c.replaceInner('<button type="button" id="btn-echo-prev">Prev</button><button type="button" id="btn-echo-play" hidden>Pause</button>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('btn-echo-prev'))

    const prevBtn = el.querySelector<HTMLButtonElement>('#btn-echo-prev')!
    prevBtn.focus()
    c.replaceInner('<button type="button" id="btn-echo-prev" disabled>Prev</button><button type="button" id="btn-echo-play">Pause</button>')
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('btn-echo-play'))

    c.close()
    el.remove()
  })
})
