import { describe, expect, it } from 'vitest'
import { BASE_VICTORY_REWARDS, CHAPTER_CLEAR_REWARDS } from '../../data/rewards'
import { buildHonorsHtml } from './honors'

const all = [...Object.values(BASE_VICTORY_REWARDS), ...Object.values(CHAPTER_CLEAR_REWARDS)].flat()

describe('titles and archive notes (Chapters screen)', () => {
  it('shows nothing before anything is earned, or for unknown ids', () => {
    expect(buildHonorsHtml([], [])).toBe('')
    expect(buildHonorsHtml(['<img>'], ['nope'])).toBe('')
  })

  it('lists what was earned with the line it was awarded for', () => {
    const html = buildHonorsHtml(['court-tactician'], ['codex-lukas-deviation'])
    expect(html).toContain('Titles and archive notes · 2')
    expect(html).toContain('<strong>Court Tactician</strong> — Recognized for turning equal structures')
    expect(html).toContain('<strong>Phalanx Deviation</strong>')
    expect(html).not.toContain('Classical Analyst')
  })

  it('keeps every title and note the campaign can award', () => {
    const titles = all.flatMap((r) => (r.kind === 'title' && r.titleId ? [r.titleId] : []))
    const notes = all.flatMap((r) => (r.kind === 'codex' && r.codexId ? [r.codexId] : []))
    const html = buildHonorsHtml(titles, notes)
    expect(html.match(/<li>/g)).toHaveLength(new Set([...titles, ...notes]).size)
  })
})

describe('victory rewards change something the player has', () => {
  it('no reward "unlocks" the piece set every save starts with', () => {
    expect(all.filter((r) => r.skinId === 'classic-royal')).toEqual([])
  })
})
