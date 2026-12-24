import { afterEach, describe, expect, it, vi } from 'vitest'
import { PHONE_LAB_NAV_QUERY } from '../labModal'
import { paintTitleHonor } from './titleHonor'

describe('paintTitleHonor', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('plants ten carved classic-royal glyphs', () => {
    const root = document.createElement('div')
    paintTitleHonor(root)
    expect(root.querySelectorAll('.title-honor__piece')).toHaveLength(10)
    expect(root.querySelector('.title-honor__row')).not.toBeNull()
    expect(root.querySelectorAll('.title-honor__piece > .svg-piece')).toHaveLength(10)
    for (const p of 'rnbqk') expect(root.querySelectorAll(`.svg-piece--${p}`)).toHaveLength(2)
    expect(root.querySelectorAll('.piece--w')).toHaveLength(5)
    expect(root.querySelectorAll('.piece--b')).toHaveLength(5)
    paintTitleHonor(root)
    expect(root.querySelectorAll('.title-honor__piece')).toHaveLength(10)
  })

  it('ignores a missing root', () => {
    expect(() => paintTitleHonor(null)).not.toThrow()
  })

  it('scales the honor guard into two ranks on phone', () => {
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
    const root = document.createElement('div')
    paintTitleHonor(root)
    const row = root.querySelector<HTMLElement>('.title-honor__row')!
    const piece = root.querySelector<HTMLElement>('.title-honor__piece')!
    expect(row.style.flexWrap).toBe('wrap')
    expect(row.style.width).toBe('13.2rem')
    expect(piece.style.width).toBe('2.4rem')
    expect(piece.style.height).toBe('2.4rem')
  })
})
