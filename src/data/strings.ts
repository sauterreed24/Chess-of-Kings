/**
 * Centralized UI strings. Pass 8 deliberately scaffolds the structure
 * (a single TS module of named constants) without introducing any
 * runtime translation layer — if i18n becomes a real product
 * requirement later, this is where translators (or a runtime t() helper)
 * would plug in.
 *
 * Rules of thumb:
 *   - Long-form prose (chapter dialogue / interlude text / codex bodies)
 *     stays in src/data/chapters.ts; that file is curated narrative.
 *   - This module owns SHORT, REPEATED, UI-CHROME strings: status pill
 *     labels, button copy, screen reader announcement templates, etc.
 *   - Every entry is `as const` so types are literal-narrowed at use
 *     sites (autocomplete, exhaustive-switch hints, etc.).
 *   - No template-literal interpolation here -- callers concatenate.
 */

export const STATUS_LABELS = {
  win: 'Victory',
  loss: 'Defeat',
  draw: 'Drawn',
  thinking: 'Thinking…',
  recovered: 'Session recovered',
} as const

export const ANNOUNCE_TEMPLATES = {
  /** Used by the aria-live outcome announcer. {0} = rival name. */
  matchWin: 'Match won against',
  matchLoss: 'Match lost to',
  matchDraw: 'Match drawn with',
  proofSealed: 'Proof sealed. Advance when ready.',
  rewardsInscribed: 'New rewards inscribed.',
  chapterThreshold: 'Chapter threshold crossed.',
  rankUp: 'Rank advanced.',
  newDay: 'New session streak day recorded.',
} as const

export const RIBBON_LABELS = {
  dailyCalculus: 'Daily Calculus',
  newStreak: 'Day 1 of a new streak',
  /** Used as `${count} ${dayStreakSuffix}` in callsites; kept as a noun phrase. */
  dayStreakSuffix: 'day streak',
} as const

export const CALIBRATION_LEVEL_LABELS = {
  Forgiving: 'Forgiving',
  Measured: 'Measured',
  Equilibrium: 'Equilibrium',
  Sharpened: 'Sharpened',
  Relentless: 'Relentless',
} as const

/** Short Lens dial tooltips — keep in sync with deriveCalibrationLens. */
export const CALIBRATION_LENS_HINTS = {
  Forgiving: 'Anti-tilt active: slower replies, looser tactics.',
  Measured: 'Measured pressure: the rival is reading your tendencies.',
  Equilibrium: 'Rival doctrine unshifted.',
  Sharpened: 'Sharpened pressure: the rival tightens their lines.',
  Relentless: 'Ceiling band for Mastery Trials.',
} as const

/** Archive rating band names shown beside Elo-ish calibration numbers. */
export const ARCHIVE_RATING_BAND_LABELS = {
  elite: 'Archive Elite',
  courtMaster: 'Court Master',
  seasoned: 'Seasoned Rival',
  measured: 'Measured Foe',
  forgiving: 'Forgiving Band',
} as const

export const PLATEAU_COPY = {
  heading: 'Mastery plateau',
  lede: 'Chapters I–IX are sealed. Keep the ledger sharp with Daily Calculus, or reopen every doctrine in the Duel Archive.',
  dailyCta: 'Daily Calculus',
  duelCta: 'Duel Archive',
  resumeCta: 'Resume Recovered Session',
} as const

/** Softer hub while Chapter III freeplay / clear rewards are still outstanding. */
export const PLATEAU_PENDING_COPY = {
  heading: 'Almost sealed',
  lede: 'The Professor\'s Law reflection is inscribed. Finish the Chapter III rehearsal to claim the classical seal, then the Paradox Masters open.',
} as const

/** Hub after Chapter IV reflection while freeplay / clear rewards are still outstanding. */
export const PLATEAU_PENDING_CH4_COPY = {
  heading: 'Almost sealed',
  lede: 'The Paradox Masters reflection is inscribed. Finish the Chapter IV rehearsal to claim the hypermodern seal, then the Machine of Discipline opens.',
} as const

/** Hub after Chapter V reflection while freeplay / clear rewards are still outstanding. */
export const PLATEAU_PENDING_CH5_COPY = {
  heading: 'Almost sealed',
  lede: 'The Machine of Discipline reflection is inscribed. Finish the Chapter V rehearsal to claim the discipline seal, then the Silicon Threshold opens.',
} as const

/** Hub after Chapter VI reflection while freeplay / clear rewards are still outstanding. */
export const PLATEAU_PENDING_CH6_COPY = {
  heading: 'Almost sealed',
  lede: 'The Silicon Threshold reflection is inscribed. Finish the Chapter VI rehearsal to claim the ledger seal, then the Human Synthesis opens.',
} as const

/** Hub after Chapter VII reflection while freeplay / clear rewards are still outstanding. */
export const PLATEAU_PENDING_CH7_COPY = {
  heading: 'Almost sealed',
  lede: 'The Human Synthesis reflection is inscribed. Finish the Chapter VII rehearsal to claim the synthesis seal, then the Alexandrine Board opens.',
} as const

/** Hub after Chapter VIII reflection while freeplay / clear rewards are still outstanding. */
export const PLATEAU_PENDING_CH8_COPY = {
  heading: 'Almost sealed',
  lede: 'The Alexandrine Board reflection is inscribed. Finish the Chapter VIII rehearsal to claim the stratarchic seal, then the Apotheosis Engine opens.',
} as const

/** Hub after Chapter IX reflection while freeplay / clear rewards are still outstanding. */
export const PLATEAU_PENDING_CH9_COPY = {
  heading: 'Almost sealed',
  lede: 'The Apotheosis Engine reflection is inscribed. Finish the Chapter IX rehearsal to claim the last seal, then the mastery plateau opens fully.',
} as const

/** Shown when Chapter III is sealed and Chapter IV is waiting, including migrated saves. */
export const PARADOX_OPENED_COPY = {
  heading: 'A new age is open',
  lede: 'The Professor\'s Law is sealed. The Paradox Masters wait in the vestibule — refuse the center to own it later.',
  enterCta: 'Enter the Paradox Masters',
} as const

/** Shown when Chapter IV is sealed and Chapter V is waiting, including migrated saves. */
export const MACHINE_OPENED_COPY = {
  heading: 'A new age is open',
  lede: 'The Paradox Masters are sealed. The Machine of Discipline waits in the vestibule — prophylaxis, luft, and the long squeeze.',
  enterCta: 'Enter the Machine of Discipline',
} as const

/** Shown when Chapter V is sealed and Chapter VI is waiting, including migrated saves. */
export const SILICON_OPENED_COPY = {
  heading: 'A new age is open',
  lede: 'The Machine of Discipline is sealed. The Silicon Threshold waits in the vestibule — occupy the hole, take what hangs, finish the file.',
  enterCta: 'Enter the Silicon Threshold',
} as const

/** Shown when Chapter VI is sealed and Chapter VII is waiting, including migrated saves. */
export const SYNTHESIS_OPENED_COPY = {
  heading: 'A new age is open',
  lede: 'The Silicon Threshold is sealed. The Human Synthesis waits in the vestibule — switch schools, castle the safer wing, finish the tactic.',
  enterCta: 'Enter the Human Synthesis',
} as const

/** Shown when Chapter VII is sealed and Chapter VIII is waiting, including migrated saves. */
export const ALEXANDRINE_OPENED_COPY = {
  heading: 'A new age is open',
  lede: 'The Human Synthesis is sealed. The Alexandrine Board waits in the vestibule — take the vacant office, fork two futures, file the mate.',
  enterCta: 'Enter the Alexandrine Board',
} as const

/** Shown when Chapter VIII is sealed and Chapter IX is waiting, including migrated saves. */
export const APOTHEOSIS_OPENED_COPY = {
  heading: 'A new age is open',
  lede: 'The Alexandrine Board is sealed. The Apotheosis Engine waits in the vestibule — read the census, survive the compiled school, file the last rank.',
  enterCta: 'Enter the Apotheosis Engine',
} as const

export const ECHO_OUTCOME_LABELS = {
  win: 'Victory',
  loss: 'Defeat',
  draw: 'Draw',
} as const

export const DOSSIER_ECHO_EMPTY =
  'Play this rival to inscribe chronicle echoes — wins, losses, and draws all count.'

export const KEYBOARD_HELP_HEADING = 'Keyboard atlas'

/** Keyboard help sheet (static markup; lives here so the index chunk stays lean). */
export const KEYBOARD_HELP_HTML = `<div class="reward-sheet reward-sheet--kbdhelp">
         <div class="reward-hero">
           <span class="reward-hero__sigil" aria-hidden="true">⌨</span>
           <div>
             <p class="section-heading">${KEYBOARD_HELP_HEADING}</p>
             <p class="reward-hero__copy">Every shortcut available without leaving the keyboard.</p>
           </div>
         </div>
         <div class="kbd-help-grid" aria-label="Keyboard shortcuts">
           <dl>
             <dt><kbd>Enter</kbd> · <kbd>Space</kbd></dt>
             <dd>Advance the current scene (when not focused on the board).</dd>
             <dt><kbd>Esc</kbd></dt>
             <dd>Close this overlay; otherwise exit the lab to the chapters index.</dd>
             <dt><kbd>?</kbd></dt>
             <dd>Open or close this help overlay.</dd>
           </dl>
           <dl>
             <dt><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></dt>
             <dd>Move focus on the chess board, one square at a time.</dd>
             <dt><kbd>Home</kbd> · <kbd>End</kbd></dt>
             <dd>Jump to the near corners (a8 / h1).</dd>
             <dt><kbd>Enter</kbd> · <kbd>Space</kbd></dt>
             <dd>Activate the focused square (select piece, then a target).</dd>
           </dl>
           <dl>
             <dt>Promotion: <kbd>←</kbd> <kbd>→</kbd></dt>
             <dd>Cycle Queen → Rook → Bishop → Knight.</dd>
             <dt><kbd>Enter</kbd></dt>
             <dd>Confirm the focused promotion piece.</dd>
             <dt><kbd>Esc</kbd></dt>
             <dd>Cancel the promotion (no move is made).</dd>
           </dl>
         </div>
         <div class="echo-controls">
           <button type="button" class="primary" id="btn-kbdhelp-close">Close</button>
         </div>
       </div>`

export const CONFIRM_COPY = {
  dailyCalculus: {
    title: 'Leave the current passage?',
    message: "Today's Daily Calculus will replace your open simulation.",
    confirmLabel: 'Open Daily Calculus',
  },
  replaceRecoveredSession: {
    title: 'Replace the recovered session?',
    message: 'You have a recoverable board position. Continuing here will discard that recovery.',
    confirmLabel: 'Continue and discard',
  },
  leaveLabToChapters: {
    title: 'Return to Chapters?',
    message: 'Your board will be saved for Resume. This passage will close.',
    confirmLabel: 'Open Chapters',
  },
  leaveLabToTitle: {
    title: 'Return to Title?',
    message: 'Your board will be saved for Resume. This passage will close.',
    confirmLabel: 'Open Title',
  },
  leaveLabToDuel: {
    title: 'Open the Duel Archive?',
    message: 'Your board will be saved for Resume. This passage will close.',
    confirmLabel: 'Open Duel Archive',
  },
  replaceWithDuel: {
    title: 'Replace the recovered session?',
    message: 'Starting this duel will discard your recoverable campaign or board session.',
    confirmLabel: 'Start duel',
  },
  resetBoard: {
    title: 'Start this game over?',
    message: 'The moves you have played will be cleared. This cannot be undone.',
    confirmLabel: 'Start over',
    cancelLabel: 'Keep playing',
  },
  newChronicle: {
    title: 'Begin a new chronicle?',
    message: 'Your saved expedition, unlocks, and chronicle will be cleared from this browser.',
    confirmLabel: 'New chronicle',
  },
} as const

export type LabExitDest = 'title' | 'chapters' | 'duel'

export function confirmCopyForLabExit(dest: LabExitDest, inDuel: boolean) {
  if (inDuel) return CONFIRM_COPY.replaceRecoveredSession
  if (dest === 'duel') return CONFIRM_COPY.leaveLabToDuel
  if (dest === 'title') return CONFIRM_COPY.leaveLabToTitle
  return CONFIRM_COPY.leaveLabToChapters
}

/** Title-screen note when the chronicle bookmark closes (mountApp onCampaignFinished). */
export const CAMPAIGN_FINISHED_COPY = {
  ch9: 'Chapters I–IX are sealed. Daily Calculus and the Duel Archive remain open — mastery is the plateau, not a wall.',
  ch8: 'Chapters I–VIII are sealed. The Apotheosis Engine should have opened — resume the chronicle if the vestibule stalled.',
  ch7: 'Chapters I–VII are sealed. The Alexandrine Board should have opened — resume the chronicle if the vestibule stalled.',
  ch6: 'Chapters I–VI are sealed. The Human Synthesis should have opened — resume the chronicle if the vestibule stalled.',
  ch5: 'Chapters I–V are sealed. The Silicon Threshold should have opened — resume the chronicle if the vestibule stalled.',
  ch4: 'Chapters I–IV are sealed. The Machine of Discipline should have opened — resume the chronicle if the vestibule stalled.',
  ch3: 'Chapters I–III are sealed. The Paradox Masters should have opened — resume the chronicle if the vestibule stalled.',
  ch2: 'Chapters I and II are sealed. Further ages are not yet compiled for this build — your chronicle is marked.',
  ch1: 'Chapter I sealed. Further ages are not built into this version — your chronicle is marked.',
  other: 'Bookmark updated.',
} as const

export const STORAGE_FAILURE_MESSAGE =
  'Progress could not be saved in this browser. Check storage settings or exit private mode.'

/** Short coach line shown when there is no specific lesson context. */
export const FALLBACK_LESSON =
  'Hold the ancient laws: center first, develop minors, castle early, then ask what hangs.'

/** Board guide after a take-back from a recorded result: one game is scored once. */
export const STUDY_LINE_GUIDE = {
  loss: 'Study line — this game is already scored as a loss. Run it back for a new game.',
  draw: 'Study line — this game is already scored as a draw. Run it back for a new game.',
} as const

/** Fixed board-guide lines (GameFlow.boardGuideText). */
export const BOARD_GUIDE = {
  /** After "All N", once the calibration moves are in (playtest NP5: it read "Black to move"). */
  recorded: 'moves recorded. Advance to continue.',
  idle: 'Select piece. Targets glow; captures bronze, check crimson.',
  spent: 'Proof spent — no proof from this position. Reset to try again.',
  slipped: 'That move let the proof slip — Take back to try again.',
  sealed: 'Proof sealed. Continue when Advance appears.',
  thinking: 'Opponent calculating - board resolves after reply.',
} as const

/** Pre-game mentor lines (shown before the player's first move; then the
 *  per-move coach tips and Hint explanations own the coach slot). */
export const MENTOR_PREGAME = {
  stability: 'Mentor Insight: after a hard run, play it steady. Castle early, trade when ahead, and deny tactical chaos.',
  flank: 'Mentor Insight: you push wing pawns often before center control. Stabilize d/e files first, then expand.',
  queen: 'Mentor Insight: early queen development is drawing tempo losses. Let minor pieces build your threats first.',
  checks: 'Mentor Insight: forcing checks without gain can surrender initiative. Pair checks with concrete follow-up.',
} as const

/** Post-loss mentor lines (`lossRecoveryMentorLine`), kept verbatim. */
export const LOSS_MENTOR_COPY = {
  blunders: (n: number) =>
    `Mentor Insight: ${n} blunders decided the file. Before moving, name checks, captures, and the loose defender.`,
  endgame: (moves: number) =>
    `Mentor Insight: the endgame frayed after ${moves} moves. Choose one proof: king march, active piece, or passed pawn.`,
  blundersBy: (n: number, move: number) =>
    `Mentor Insight: ${n} blunders by move ${move} decided it. Before each move, ask what the rival can capture next.`,
  wings: 'Mentor Insight: the wings outran the center. Claim d/e control or open a file before another edge pawn.',
  queen: 'Mentor Insight: the queen arrived before the court. Develop two minors, then make her threat earn time.',
  checks: 'Mentor Insight: checks became noise. Give one only for mate, material, or a saved tempo.',
  rhythm: 'Mentor Insight: this rival has your rhythm. Begin quieter, finish development, then make them overreach.',
  mistakes: (n: number) =>
    `Mentor Insight: ${n} mistakes came by degrees. After each reply, name the loose piece, weak square, king risk.`,
  hinge: 'Mentor Insight: the ledger found the hinge. In the rematch, buy one quiet tempo for king safety.',
} as const

export type StatusLabel = (typeof STATUS_LABELS)[keyof typeof STATUS_LABELS]
export type AnnounceKey = keyof typeof ANNOUNCE_TEMPLATES

/** Adaptive training plan lines (GameFlow.getAdaptiveTrainingPlan). */
export const TRAINING_PLAN_COPY = {
  calm: 'Run a calm opener: develop minor pieces before any pawn storm or queen excursion.',
  queen: 'Training objective: no queen move before both knights are developed unless forced.',
  flank: 'Training objective: secure d/e files first; delay a/h pawn pushes until castled.',
  checks: 'Training objective: only check when it gains material, space, or a forced structural concession.',
  rivalQueen: 'Rival counter-pattern: this opponent is preloaded to punish early queen routes.',
  rivalFlank: 'Rival counter-pattern: this opponent targets overextended wing pawns.',
  drill: 'Focus drill: coordinate rooks on open files and improve king safety timing.',
} as const

/** Rival-memory and rivalry-arc tags appended to the match lesson note (leading space included). */
export const RIVAL_TAG_COPY = {
  flank: ' This rival now preys on early wing pawn drift.',
  queen: ' This rival is ready to punish early queen sorties.',
  checks: ' This rival expects forcing-check sequences and counters them.',
  audacious: ' Arc shift: this rival grows audacious after repeated victories.',
  cautious: ' Arc shift: this rival becomes cautious, seeking counter-traps over direct clashes.',
  balanced: ' Arc shift: this rivalry is balanced and tense.',
} as const

/** Tactical pulse lines after a player move (GameFlow.tacticalPulseFromMove). */
export const TACTICAL_PULSE_COPY = {
  mate: 'Tactical motif: checkmate net sealed.',
  fork: 'Tactical seal: fork geometry. Two threats now demand one answer.',
  skewer: 'Tactical seal: skewer pressure. The front piece must move; the prize behind it remains.',
  pin: 'Tactical seal: pin geometry. One piece now answers for the king behind it.',
  kingHunt: 'King hunt initiated. The rival king is being driven, not merely checked.',
  brilliant: 'Brilliant: initiative granted. Keep asking forcing questions.',
  liability: 'Liability appeared. Count checks, captures, loose pieces.',
} as const

/** Verdict sheet hero lines (bundles earned / a loss or draw / a win with no bundle). */
export const VERDICT_SHEET_COPY = {
  rewards: 'New files, the hinge of the match, and the next seal.',
  lossOrDraw: 'The court records the verdict, your rating movement, and the next training focus.',
  win: 'The court records the hinge of the match and the next seal.',
  firstRated: 'Play one more rated simulation to reveal your risk, tempo, and finish pattern.',
} as const

/** Title-screen line naming how far the chronicle is inscribed. */
export const MVP_FLAG_COPY = {
  c9: 'Chapters I–IX are inscribed. Daily Calculus and the Duel Archive remain open.',
  c9r: 'Chapter IX reflection is inscribed. Finish the rehearsal to claim the last seal.',
  c8: 'Chapters I–VIII are inscribed. Chapter IX — The Apotheosis Engine — is open.',
  c8r: 'Chapter VIII reflection is inscribed. Finish the rehearsal to claim the stratarchic seal.',
  c7: 'Chapters I–VII are inscribed. Chapter VIII — The Alexandrine Board — is open.',
  c7r: 'Chapter VII reflection is inscribed. Finish the rehearsal to claim the synthesis seal.',
  c6: 'Chapters I–VI are inscribed. Chapter VII — The Human Synthesis — is open.',
  c6r: 'Chapter VI reflection is inscribed. Finish the rehearsal to claim the ledger seal.',
  c5: 'Chapters I–V are inscribed. Chapter VI — The Silicon Threshold — is open.',
  c5r: 'Chapter V reflection is inscribed. Finish the rehearsal to claim the discipline seal.',
  c4: 'Chapters I–IV are inscribed. Chapter V — The Machine of Discipline — is open.',
  c4r: 'Chapter IV reflection is inscribed. Finish the rehearsal to claim the paradox seal.',
  c3: 'Chapters I–III are inscribed. Chapter IV — The Paradox Masters — is open.',
  c3r: 'Chapter III reflection is inscribed. Finish the rehearsal to claim the classical seal.',
  c2: 'Chapters I and II are inscribed in your save. Resume reopens the chronicle.',
  c1: 'Chapter I is inscribed in your save. Resume opens your chapter ledger.',
} as const
