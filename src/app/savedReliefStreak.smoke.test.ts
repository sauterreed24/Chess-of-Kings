import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STUDY_LINE_GUIDE } from '../data/strings'
import { mountApp } from './mountApp'
import { loadSave } from './storage'

const SAVE_KEY = 'calculus-of-kings-progress-v3'
/* Chapter I, Amara's match, four plies in (1.e4 e5 2.Nf3 Nc6), White to move. */
const fixture = JSON.parse(
  readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), '../../eval/fixtures/match-in-progress.state.json'),
    'utf8',
  ),
) as { origins: Array<{ localStorage: Array<{ name: string; value: string }> }> }

type Save = Record<string, unknown> & { inProgress: Record<string, unknown>; matchHistory?: unknown[] }

function bootWith(mutate: (save: Save) => void) {
  for (const { name, value } of fixture.origins[0]!.localStorage) {
    if (name !== SAVE_KEY) {
      localStorage.setItem(name, value)
      continue
    }
    const save = JSON.parse(value) as Save
    mutate(save)
    localStorage.setItem(name, JSON.stringify(save))
  }
  const app = document.createElement('div')
  document.body.appendChild(app)
  mountApp(app)
  return app
}

const amaraLoss = (i: number) => ({
  id: `h${i}`,
  timestamp: i + 1,
  mode: 'match',
  sourceId: 'c1-match-amara',
  opponentId: 'c1-match-amara',
  opponentLabel: 'Amara',
  outcome: 'loss',
  moves: 20,
  styleGrade: 'C',
  turningPointSan: 'e4',
})

const guideText = (app: HTMLElement) =>
  [...app.querySelectorAll('#board-guide, #mobile-board-guide')].map((e) => e.textContent ?? '').join(' | ')

describe('a saved relief streak reloads a fresh game as fresh (review compat-2)', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('past the storage clamp: 51 straight losses, a fresh game saved at streak 51', () => {
    const app = bootWith((s) => {
      s.matchHistory = Array.from({ length: 51 }, (_, i) => amaraLoss(i))
      s.inProgress.reliefStreak = 51 /* what a game begun at this streak saves; storage loads it as 50 */
    })
    expect(app.querySelector('#move-counter')!.textContent).toContain('4 ply')
    expect(guideText(app)).not.toContain(STUDY_LINE_GUIDE.loss)
  })

  it('an older save without the optional fields loads the game in progress, not a study line', () => {
    const app = bootWith((s) => {
      delete s.ladder
      delete s.rivalMemory
      delete s.inProgress.reliefStreak
      delete s.inProgress.sanQuality
      delete s.inProgress.sceneTendencies
      s.matchHistory = [amaraLoss(0)]
    })
    expect(app.querySelector('#move-counter')!.textContent).toContain('4 ply')
    expect(guideText(app)).not.toContain(STUDY_LINE_GUIDE.loss)
    expect(loadSave()).not.toBeNull()
  })
})
