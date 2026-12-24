import { glyphForSkin } from '../chess/skins'
import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import {
  capturedRow,
  EVAL_BAR_SCORE_COLOR,
  EVAL_BAR_SCORE_SIZE,
  EVAL_BAR_WIDTH,
  showsEvalHud,
  syncEvalBarScale,
  diffStars,
  formatMoveLedger,
  getCaptured,
  materialLead,
  gradeScore,
  labelForSpeaker,
  performanceDeltaLines,
  sceneTypeLabel,
  speakerCadenceMs,
  speakerSigilFor,
  speakerVoiceFor,
  spokenLineDurationMs,
  spokenLineText,
  storyBeatBlock,
  teachingBlock,
  tierLabel,
  aiTraitBars,
} from './mainUiFormatters'
import type { MatchHistoryEntry } from '../types'
import { AI_PROFILES } from '../chess/aiProfiles'

describe('mainUiFormatters', () => {
  it('tierLabel maps ladder tiers', () => {
    expect(tierLabel('boss')).toBe('Boss')
    expect(tierLabel('mini-boss')).toBe('Mini-Boss')
    expect(tierLabel(undefined)).toBe('')
  })

  it('labelForSpeaker uses map and title-cases unknown ids', () => {
    expect(labelForSpeaker('reed')).toBe('Reed')
    expect(labelForSpeaker('rowan')).toBe('Rowan Vale')
    expect(labelForSpeaker('system')).toBe('Archive lens')
    expect(speakerSigilFor('system')).toBe('ARC')
    expect(speakerSigilFor('vega')).toBe('VE')
    expect(speakerVoiceFor('rowan')).toBe('fire')
    expect(speakerCadenceMs('alexion')).toBeGreaterThan(speakerCadenceMs('system'))
    expect(labelForSpeaker('custom-npc')).toBe('Custom Npc')
  })

  it('sceneTypeLabel covers scene kinds', () => {
    expect(sceneTypeLabel({ type: 'dialogue', id: 'x', lines: [] })).toBe('Dialogue')
    expect(sceneTypeLabel({ type: 'codex', id: 'c', heading: 'Glossary', entries: [] })).toBe('Glossary')
  })

  it('formatMoveLedger escapes SAN and handles empty log', () => {
    expect(formatMoveLedger([], [])).toContain('No moves yet')
    const html = formatMoveLedger(['e4', 'e5'], ['good', null])
    expect(html).toContain('e4')
    expect(html).toContain('e5')
    expect(html).toContain('ledger-row--latest')
    expect(html).toContain('font-size:0.78rem')
    expect(html).not.toContain('<script')
  })

  it('applies move quality styling to either side of the ledger', () => {
    const html = formatMoveLedger(['e4', 'c5'], [null, 'brilliant'])
    expect(html).toContain('ledger-b ledger-q--brilliant')
    expect(html).toContain('q-icon--brilliant')
    expect(html).toContain('font-size:0.7rem')
  })

  it('keeps move ledger text readable when extracted from the DOM', () => {
    const host = document.createElement('div')
    host.innerHTML = formatMoveLedger(['e4', 'Nh6'], [null, null])
    expect(host.textContent).toContain('1. e4 Nh6')
  })

  it('storyBeatBlock renders compact story context and escapes authored copy', () => {
    const html = storyBeatBlock({
      label: '<Pressure>',
      title: 'Fire & calculation',
      body: 'A poisoned <pawn> asks whether Reed can wait.',
      tone: 'fire',
    })

    expect(html).toContain('story-beat--fire')
    expect(html).toContain('font-size:0.7rem')
    expect(html).toContain('&lt;Pressure&gt;')
    expect(html).toContain('Fire &amp; calculation')
    expect(html).toContain('A poisoned &lt;pawn&gt; asks whether Reed can wait.')
    expect(html).not.toContain('<Pressure>')
    expect(html).not.toContain('<pawn>')
  })

  it('spokenLineText exposes full AT text while hiding animated character spans', () => {
    const html = spokenLineText('Reed says <check>.', 9)
    expect(html).toContain('class="sr-only"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('spoken-char')
    expect(html).toContain('class="spoken-word"')
    expect(html).not.toContain('style="display:inline-block"')
    expect(html).toContain('--char-delay:9ms')
    expect(html).toContain('Reed says &lt;check&gt;.')
    expect(html).not.toContain('<check>')
    expect(spokenLineDurationMs('Reed says <check>.', 'reed', 120)).toBeGreaterThan(120)
  })

  it('aiTraitBars renders escaped rival doctrine traits', () => {
    const html = aiTraitBars(AI_PROFILES.rowan_gambit)
    expect(html).toContain('Court Dossier')
    expect(html).toContain('font-size:0.7rem')
    expect(html).toContain('Audacity')
    expect(html).toContain('Vigil')
    expect(html).toContain('Rowan Gambit Tabiya')
    expect(html).not.toContain('<script')
  })

  it('getCaptured and capturedRow reflect starting position', () => {
    const ch = new Chess()
    const { byWhite, byBlack } = getCaptured(ch)
    expect(byWhite).toEqual([])
    expect(byBlack).toEqual([])
    expect(capturedRow([], 'w')).toContain('captured-empty')
  })

  it('capturedRow paints board-skin SVGs instead of unicode glyphs', () => {
    const html = capturedRow(['q', 'p'], 'b', 'classic-royal')
    expect(html).toContain('class="svg-piece svg-piece--q"')
    expect(html).toContain('piece--b')
    expect(html).not.toMatch(/[♕♛♙♟]/)
    /* The same drawing as on the board, in the board's own skin. */
    expect(capturedRow(['q'], 'w', 'alexandrine-ornate')).toContain(glyphForSkin('alexandrine-ornate', 'w', 'q'))
  })

  it('says who is ahead on material, only on that side, and counts a queen made from a pawn', () => {
    expect(materialLead(new Chess())).toBe(0)
    expect(materialLead(new Chess('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1'))).toBe(9)
    expect(materialLead(new Chess('4k2r/8/8/8/8/8/8/N3K3 w - - 0 1'))).toBe(-2)
    expect(capturedRow(['q'], 'b', 'classic-royal', 3)).toContain('+3')
    expect(capturedRow(['q'], 'w', 'classic-royal', -3)).not.toContain('cap-lead')
  })

  it('shows eval HUD on rated and rehearsal boards only', () => {
    expect(showsEvalHud('match')).toBe(true)
    expect(showsEvalHud('freeplay')).toBe(true)
    expect(showsEvalHud('calibration')).toBe(false)
    expect(showsEvalHud('puzzle')).toBe(false)
    expect(showsEvalHud('dialogue')).toBe(false)
    const wrap = document.createElement('div')
    const score = document.createElement('span')
    syncEvalBarScale(wrap, score, true)
    expect(wrap.style.width).toBe(EVAL_BAR_WIDTH)
    expect(score.style.fontSize).toBe(EVAL_BAR_SCORE_SIZE)
    expect(score.style.color.replace(/\s/g, '')).toBe(EVAL_BAR_SCORE_COLOR.replace(/\s/g, ''))
    syncEvalBarScale(wrap, score, false)
    expect(wrap.style.width).toBe('')
    expect(score.style.fontSize).toBe('')
  })

  it('diffStars renders five stars', () => {
    const s = diffStars(3)
    expect(s.split('diff-star--on').length - 1).toBe(3)
  })

  it('gradeScore orders style grades', () => {
    expect(gradeScore('S')).toBeGreaterThan(gradeScore('C'))
  })

  it('performanceDeltaLines returns baseline when no prior rival history', () => {
    const latest: MatchHistoryEntry = {
      id: 'a',
      timestamp: Date.now(),
      mode: 'match',
      sourceId: 'ch1',
      opponentId: 'x',
      opponentLabel: 'Test',
      outcome: 'win',
      moves: 40,
      styleGrade: 'B',
      turningPointSan: 'Nf3',
    }
    const lines = performanceDeltaLines([], latest)
    expect(lines.some((l) => l.includes('Baseline filed'))).toBe(true)
  })

  it('performanceDeltaLines explains speed, quality, and rival pressure', () => {
    const history: MatchHistoryEntry[] = [
      {
        id: 'old-1',
        timestamp: 1,
        mode: 'duel',
        sourceId: 'rowan-gambit',
        opponentId: 'rowan',
        opponentLabel: 'Rowan',
        outcome: 'win',
        moves: 44,
        styleGrade: 'B',
        turningPointSan: 'Nf3',
      },
      {
        id: 'old-2',
        timestamp: 2,
        mode: 'duel',
        sourceId: 'rowan-gambit',
        opponentId: 'rowan',
        opponentLabel: 'Rowan',
        outcome: 'win',
        moves: 42,
        styleGrade: 'B',
        turningPointSan: 'O-O',
      },
    ]
    const latest: MatchHistoryEntry = {
      id: 'new',
      timestamp: 3,
      mode: 'duel',
      sourceId: 'rowan-gambit',
      opponentId: 'rowan',
      opponentLabel: 'Rowan',
      outcome: 'win',
      moves: 34,
      styleGrade: 'A',
      turningPointSan: 'Qh5+',
    }

    const lines = performanceDeltaLines([...history, latest], latest)
    expect(lines).toEqual([
      'Converted faster: 4.5 fewer moves than your earlier games with this rival.',
      'Quality rose: calculation and conversion are carrying more weight.',
      'Rival trend: the file is yours. Raise pressure for a sharper archive.',
    ])
  })

  it('never praises speed after a loss (playtest: "Converted faster" on a defeat)', () => {
    const base = { timestamp: 1, mode: 'match' as const, sourceId: 's', opponentId: 'amara', opponentLabel: 'Amara', styleGrade: 'C' as const, turningPointSan: 'f3' }
    const prev: MatchHistoryEntry = { ...base, id: 'a', outcome: 'loss', moves: 80 }
    const latest: MatchHistoryEntry = { ...base, id: 'b', outcome: 'loss', moves: 40 }
    const lines = performanceDeltaLines([prev, latest], latest)
    expect(lines.join(' ')).not.toContain('Converted')
    expect(lines[0]).toContain('Fell faster: 20.0 fewer moves')
    const draw = performanceDeltaLines([prev, { ...latest, outcome: 'draw' }], { ...latest, outcome: 'draw' })
    expect(draw[0]).toBe('Tempo held steady against this rival.')
  })

  it('keeps threat and goal visible and folds the deeper brief', () => {
    const html = teachingBlock({
      threat: 'A loose knight hangs.',
      goalPlain: 'Complete four moves as White — wait for the Archive reply.',
      whyItWorks: 'Tempo punishes drift.',
      concept: 'Every move needs a reason.',
    })
    expect(html).toContain('A loose knight hangs.')
    expect(html).toContain('font-size:0.7rem')
    expect(html).toContain('Complete four moves as White')
    expect(html).toContain('teaching-more')
    expect(html).toContain('Why it works · Concept')
    expect(html).not.toMatch(/<details[^>]*open/)
  })
})
