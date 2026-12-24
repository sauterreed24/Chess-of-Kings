import { BASE_VICTORY_REWARDS, CHAPTER_CLEAR_REWARDS } from '../../data/rewards'
import type { RewardDefinition } from '../../types'
import { escapeHtml } from '../htmlEscape'

/**
 * "Titles and archive notes" fold on the Chapters screen: every title and note
 * the player has earned, with the line it was awarded for. Verdict sheets
 * announced these, and until v0.5.151 no screen kept them. Empty string when none.
 */
export function buildHonorsHtml(titleIds: readonly string[], codexIds: readonly string[]): string {
  const seen = new Set<string>()
  const list = (kind: 'title' | 'codex', id: (r: RewardDefinition) => string | undefined, owned: readonly string[]) =>
    [...Object.values(BASE_VICTORY_REWARDS), ...Object.values(CHAPTER_CLEAR_REWARDS)]
      .flat()
      .filter((r) => {
        const key = id(r)
        if (r.kind !== kind || !key || !owned.includes(key) || seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((r) => `<li><strong>${escapeHtml(r.label.replace(/^[^:]*: /, ''))}</strong> — ${escapeHtml(r.description)}</li>`)
  const titles = list('title', (r) => r.titleId, titleIds)
  const notes = list('codex', (r) => r.codexId, codexIds)
  if (!titles.length && !notes.length) return ''
  const section = (heading: string, rows: string[]) =>
    rows.length ? `<p class="teach-label" style="font-size:0.7rem">${heading}</p><ul>${rows.join('')}</ul>` : ''
  return `<details class="dossier-fold">
      <summary class="dossier-fold__summary">Titles and archive notes · ${titles.length + notes.length}</summary>
      <div class="dossier-fold__body">${section('Titles', titles)}${section('Archive notes', notes)}</div>
    </details>`
}
