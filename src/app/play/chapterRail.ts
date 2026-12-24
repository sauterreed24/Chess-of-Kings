/**
 * Pure HTML builders for the chapter / ladder progression UI.
 *
 * Two functions, both pure: they take the chapter, the current scene id,
 * and the set of completed scene ids, and return ready-to-inject HTML.
 *
 * - {@link buildLadderTrack}: a horizontal dot strip with one dot per
 *   match scene in the chapter, marking done / current / pending tiers.
 * - {@link buildChapterRail}: a vertical rail (manuscript margin) listing
 *   every match in order with its index and opponent name.
 *
 * The pre-existing function in mountApp closed over `flow.completedSceneIds`
 * implicitly. Lifting it here makes the data dependency explicit, lets
 * unit tests pin the markup, and prevents accidental coupling to the
 * GameFlow instance.
 */
import { cameoIdFor, cameoSvg } from '../../data/art/cameos'
import { escapeHtml } from '../htmlEscape'
import type { Chapter, MatchScene } from '../../types'

export function buildLadderTrack(
  chapter: Chapter,
  currentSceneId: string,
  completedSceneIds: readonly string[],
): string {
  const matches = chapter.scenes.filter((s): s is MatchScene => s.type === 'match')
  if (matches.length < 2) return ''
  const completed = new Set(completedSceneIds)
  const dots = matches
    .map((m, i) => {
      const done = completed.has(m.id)
      const current = m.id === currentSceneId
      const cls = current
        ? 'ltrack-dot ltrack-dot--current'
        : done
          ? 'ltrack-dot ltrack-dot--done'
          : 'ltrack-dot'
      return `<span class="${cls}" title="${escapeHtml(m.opponentName)}" style="font-size:0.7rem">${cameoSvg(cameoIdFor(m.opponentName) ?? '') || i + 1}</span>`
    })
    .join('<span class="ltrack-line" aria-hidden="true"></span>')
  return `<div class="ladder-track" aria-hidden="true">${dots}</div>`
}

export function rivalsBeaten(chapter: Chapter, completedSceneIds: readonly string[]): string {
  const matches = chapter.scenes.filter((s) => s.type === 'match')
  return matches.length
    ? `${matches.filter((m) => completedSceneIds.includes(m.id)).length} of ${matches.length} rivals beaten`
    : ''
}

/** The chapter's rivals as a row of faces: carved once beaten, in shadow until then. */
export function buildRivalFaces(chapter: Chapter, completedSceneIds: readonly string[]): string {
  const matches = chapter.scenes.filter((s): s is MatchScene => s.type === 'match')
  if (!matches.length) return ''
  const faces = matches
    .map((m) => `<span class="face${completedSceneIds.includes(m.id) ? '' : ' face--sealed'}">${cameoSvg(cameoIdFor(m.opponentName) ?? '')}</span>`)
    .join('')
  return `<span class="faces"><span class="faces__row" aria-hidden="true">${faces}</span><span class="faces__count">${rivalsBeaten(chapter, completedSceneIds)}</span></span>`
}

export function buildChapterRail(
  chapter: Chapter,
  currentSceneId: string,
  completedSceneIds: readonly string[],
): string {
  const matches = chapter.scenes.filter((s): s is MatchScene => s.type === 'match')
  if (!matches.length) return ''
  const completed = new Set(completedSceneIds)
  const rows = matches
    .map((m, idx) => {
      const done = completed.has(m.id)
      const current = m.id === currentSceneId
      const cls = current
        ? 'chapter-rail__row chapter-rail__row--current'
        : done
          ? 'chapter-rail__row chapter-rail__row--done'
          : 'chapter-rail__row'
      return `<div class="${cls}">
        <span class="chapter-rail__idx">${idx + 1}</span>
        <span class="chapter-rail__name">${escapeHtml(m.opponentName)}</span>
      </div>`
    })
    .join('')
  return `<p class="chapter-rail__title">${escapeHtml(chapter.title)} Ladder</p>${rows}`
}
