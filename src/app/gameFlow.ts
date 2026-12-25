import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Color, Move, Square, PieceSymbol } from 'chess.js'
import { materialAdvantage, moveKey, PIECE_VALUES } from '../chess/ai'
import type { ProfileMoveOptions } from '../chess/ai'
import { resetAiGameContext } from '../chess/aiAsync'
import {
  RESIGN_CONFIRM_NODES,
  loneKingFacingMajor,
  materialBalanceFromFen,
  piecesFromFen,
  rivalShouldResign,
} from './ai/resignation'
import {
  applyRematchRelief,
  capProfileStrength,
  rematchRelief,
  rematchReliefNote,
  reliefLossStreak,
  reliefStepLabel,
} from './ai/rematchRelief'
import { searchFen } from '../chess/engine'
import { isDeadDrawFen } from './ai/deadDraw'
import { gradeMoveByEval } from './moveGrading'
import { costliestLessonLine, verifyCostliestMoment } from './recap/costliestMoment'
import { createLessonEngine, RECAP_VERIFY_CANDIDATES } from './recap/lessonEngine'
import type { FinishedGame } from './practice/practiceStore'
import type { ReviewGame } from './practice/reviewGame'
import { styleGradeFromPayload, turningPointIndex } from './recap/styleGrade'
import { activeTrials, type TrialId } from './trials'
import { describeHint } from './play/hintReason'
import { materialAndPst } from '../chess/evaluate'
import { BoardView } from '../chess/boardView'
import type { BoardPickMode, BoardSelectionState } from '../chess/boardView'
import type {
  CalibrationScene,
  Chapter,
  MatchScene,
  PuzzleScene,
  Scene,
  DuelRosterEntry,
  PieceSkinId,
  RewardBundle,
  PlayerTendencyProfile,
  AiProfile,
  InProgressSnapshot,
  MatchHistoryEntry,
  RivalMemoryEntry,
} from '../types'
import { ledgerContentFingerprint } from './ledgerFingerprint'
import {
  BOARD_GUIDE,
  MENTOR_PREGAME,
  RIVAL_TAG_COPY,
  STUDY_LINE_GUIDE,
  studyMomentGuide,
  TACTICAL_PULSE_COPY,
  TRAINING_PLAN_COPY,
} from '../data/strings'
import { loadSave, type LastScreen } from './storage'
import { devWarn } from './devLog'
import {
  DuelManager,
  buildDuelArchiveRoster,
  filterUnlockedDuelRoster,
  isDuelVariantUnlocked,
  recommendDuelDifficulty as recommendDuelDifficultyFromHistory,
  resolveSnapshotDuelSetup,
  type DuelSession,
  type DuelUnlockContext,
} from './duel/DuelManager'
import { CampaignOrchestrator } from './campaign/CampaignOrchestrator'
import {
  computeAiPaceDelay,
  runAiTurn,
  shouldScheduleAi,
  type AiTurnHost,
} from './ai/aiTurnController'
import {
  applyRewardToInventory,
  createChapterRewardBundle,
  grantDuelVictory,
  grantMatchVictory,
  type RewardInventoryState,
} from './rewards/RewardGrantService'

export type { DuelArchiveRosterEntry, DuelSession, LastDuelSetup } from './duel/DuelManager'
import {
  adaptProfileToPhase,
  detectGamePhase,
  resolveProfileByDuelVariant,
  resolveProfileByMatchId,
} from '../chess/aiProfiles'
import { detectTacticalMotifs } from '../chess/motifs'
import {
  accuracyFromQualities,
  applyRatingResult,
  DUEL_DIFFICULTY_RATING_OFFSET,
  BASE_RATING,
  defaultLadderRating,
  opponentRatingFromProfile,
} from '../game/rating'
import type { LadderRating } from '../types'
import { lossRecoveryMentorLine } from '../game/trainingTips'
import { getRivalProfile, inferRivalIdFromSceneId, postGameTalkLine, selectTalkLine } from '../data/rivals'
import { materialBalance, rivalVoiceLine } from './rivalVoice'
import {
  DEFAULT_MATCH_AIM,
  MATCH_AIM_PLY_LIMIT,
  duelAimForOpponentId,
  matchAimForSceneId,
} from '../data/matchAims'
import {
  DEFAULT_RIVAL_CALIBRATION,
  formatRivalCalibrationLabel,
  sanitizeRivalCalibrationRating,
  updateRivalCalibrationRating,
} from './duel/rivalCalibration'
import { moveInsightFor, type MoveInsightMode } from './moveInsight'
import { findHangingPiece, hangingBeforeMove, hangingCoachTip } from './hangingInsight'
import { validateAndReplaySnapshot, IN_PROGRESS_PLY_LIMIT, MATCH_HISTORY_CAP, SAVED_RELIEF_STREAK_CAP, type SnapshotRecoveryState } from './persistence/snapshotReplay'
import {
  SnapshotManager,
  type BuildSavePayload,
  type SnapshotBuildContext,
} from './persistence/SnapshotManager'

/** Vitest runs with MODE=test — keep save/UI synchronous so tests stay deterministic. */
const SYNC_IO = import.meta.env.MODE === 'test'
const CHAPTER_LABELS = ['Prologue', 'Chapter I', 'Chapter II', 'Chapter III', 'Chapter IV', 'Chapter V', 'Chapter VI', 'Chapter VII', 'Chapter VIII', 'Chapter IX']

function chapterLabel(index: number): string {
  return CHAPTER_LABELS[index] ?? `Chapter ${index}`
}

function emptyBoardSelection(): BoardSelectionState {
  return {
    selected: null,
    legalMoveCount: 0,
    captureCount: 0,
    quietMoveCount: 0,
    castleSquares: [],
    guardTarget: null,
  }
}

export type MatchOutcome = 'win' | 'loss' | 'draw' | null
export type MoveQuality = 'brilliant' | 'good' | 'ok' | 'inaccuracy' | 'mistake' | 'blunder' | null

export type ChessUiPayload = {
  chess: Chess
  /** Position key for UI memoization (material / captured rows) without extra `chess.fen()` calls. */
  fen: string
  status: string
  canUndo: boolean
  sanLog: string[]
  sanQuality: MoveQuality[]
  /** Fingerprint of SAN + quality; pair with `fen` to detect ledger HTML changes cheaply. */
  ledgerFp: number
  calibration?: { current: number; target: number }
  inCheck: boolean
  aiThinking: boolean
  coachTip: string | null
  matchOutcome: MatchOutcome
  /** Centipawns from White's perspective — for the eval bar. */
  evalScore: number
  /** White-positive eval after each ply; recap ignores it when its length drifts from `sanLog`. */
  evalTrace: number[]
  playerColor: 'w' | 'b'
  mentorInsight: string | null
  aiPersona: string | null
  /** Who sits across a match or duel board (their portrait). */
  rivalName: string | null
  aiFlavor: string | null
  tacticalPulse: string | null
  sessionRecovered: boolean
  /** Show the one-tap rematch affordance (finished duel/match, not won). */
  canRetry: boolean
  /** Show the on-demand learning hint (player's turn on a live board). */
  canHint: boolean
  /** Puzzle proof is complete (including non-mate goals like castling or material wins). */
  puzzleSolved?: boolean
  /** Puzzle board is over (mate, stalemate, dead draw) without the proof: only Reset helps. */
  puzzleSpent: boolean
  /** A missed move let the one-move proof slip (Take back restores it). */
  puzzleSlipped: boolean
  /** Short hint tied to turn / mode — shown as `aria-describedby` for the board. */
  boardGuide: string
  /** The scene's board is finished by this mode's own rules (matches ignore the 50-move and repetition rules). */
  boardOver?: boolean
  /** Taken back after this game's result was recorded: study only, scored once. */
  studyLine?: boolean
}

const recapLessonEngine = createLessonEngine()

const PIECE_NAMES_FOR_HINT: Record<string, string> = { n: 'a knight', b: 'a bishop', r: 'a rook', q: 'a queen' }

/** Conversion persona, spoken as the court would file it. */
function conversionSchoolNoun(persona: string): string {
  if (persona === 'technical') return 'ledger school'
  if (persona === 'tactical') return 'sword school'
  return 'open school'
}

export type FlowHandlers = {
  onSceneChange: (chapter: Chapter, scene: Scene, sceneIndex: number) => void
  onChessUpdate: (payload: ChessUiPayload) => void
  onChapterComplete: (chapter: Chapter) => void
  onCampaignFinished: () => void
  /** Fires when localStorage save could not be written (quota, private mode, etc.). */
  onPersistFailure?: () => void
  /** A match or duel was scored: its moves, for "Practice your mistakes". */
  onGameScored?: (game: FinishedGame) => void
}

export class GameFlow {
  readonly chapters: Chapter[]
  private readonly campaign: CampaignOrchestrator
  lastScreen: LastScreen = 'title'

  get chapterIndex(): number {
    return this.campaign.progress.chapterIndex
  }
  set chapterIndex(v: number) {
    this.campaign.progress.chapterIndex = v
  }
  get sceneIndex(): number {
    return this.campaign.progress.sceneIndex
  }
  set sceneIndex(v: number) {
    this.campaign.progress.sceneIndex = v
  }
  get highestUnlockedChapter(): number {
    return this.campaign.progress.highestUnlockedChapter
  }
  set highestUnlockedChapter(v: number) {
    this.campaign.progress.highestUnlockedChapter = v
  }
  get chapter1Complete(): boolean {
    return this.campaign.progress.chapter1Complete
  }
  set chapter1Complete(v: boolean) {
    this.campaign.progress.chapter1Complete = v
  }
  get chapter2Complete(): boolean {
    return this.campaign.progress.chapter2Complete
  }
  set chapter2Complete(v: boolean) {
    this.campaign.progress.chapter2Complete = v
  }
  /** True once Chapter III freeplay is recorded. */
  get chapter3Complete(): boolean {
    return this.completedSceneIds.includes('c3-freeplay')
  }

  /** Reflection sealed but freeplay / clear rewards may still be pending. */
  get chapter3ReflectionComplete(): boolean {
    return this.completedSceneIds.includes('c3-reflection')
  }

  /** True once Chapter IV freeplay is recorded. */
  get chapter4Complete(): boolean {
    return this.completedSceneIds.includes('c4-freeplay')
  }

  /** Chapter IV reflection sealed but freeplay / clear rewards may still be pending. */
  get chapter4ReflectionComplete(): boolean {
    return this.completedSceneIds.includes('c4-reflection')
  }

  /** True once Chapter V freeplay is recorded. */
  get chapter5Complete(): boolean {
    return this.completedSceneIds.includes('c5-freeplay')
  }

  /** Chapter V reflection sealed but freeplay / clear rewards may still be pending. */
  get chapter5ReflectionComplete(): boolean {
    return this.completedSceneIds.includes('c5-reflection')
  }

  /** True once Chapter VI freeplay is recorded. */
  get chapter6Complete(): boolean {
    return this.completedSceneIds.includes('c6-freeplay')
  }

  /** Chapter VI reflection sealed but freeplay / clear rewards may still be pending. */
  get chapter6ReflectionComplete(): boolean {
    return this.completedSceneIds.includes('c6-reflection')
  }

  /** True once Chapter VII freeplay is recorded. */
  get chapter7Complete(): boolean {
    return this.completedSceneIds.includes('c7-freeplay')
  }

  /** Chapter VII reflection sealed but freeplay / clear rewards may still be pending. */
  get chapter7ReflectionComplete(): boolean {
    return this.completedSceneIds.includes('c7-reflection')
  }

  /** True once Chapter VIII freeplay is recorded. */
  get chapter8Complete(): boolean {
    return this.completedSceneIds.includes('c8-freeplay')
  }

  /** Chapter VIII reflection sealed but freeplay / clear rewards may still be pending. */
  get chapter8ReflectionComplete(): boolean {
    return this.completedSceneIds.includes('c8-reflection')
  }

  /** True once Chapter IX freeplay is recorded — matches campaign-finish rewards. */
  get chapter9Complete(): boolean {
    return this.completedSceneIds.includes('c9-freeplay')
  }

  /** Chapter IX reflection sealed but freeplay / clear rewards may still be pending. */
  get chapter9ReflectionComplete(): boolean {
    return this.completedSceneIds.includes('c9-reflection')
  }
  get completedSceneIds(): string[] {
    return this.campaign.progress.completedSceneIds
  }
  get completedPuzzleIds(): string[] {
    return this.campaign.progress.completedPuzzleIds
  }
  get stratarchiaUnlocked(): boolean {
    return this.campaign.progress.stratarchiaUnlocked
  }
  set stratarchiaUnlocked(v: boolean) {
    this.campaign.progress.stratarchiaUnlocked = v
  }

  chess = new Chess()
  private history: string[] = []
  private sanLog: string[] = []
  board: BoardView | null = null
  private handlers: FlowHandlers
  private mode: 'idle' | 'puzzle' | 'match' | 'calibration' | 'freeplay' | 'duel' = 'idle'
  private puzzleScene: PuzzleScene | null = null
  private matchScene: MatchScene | null = null
  private calibrationScene: CalibrationScene | null = null
  private playerColor: 'w' | 'b' = 'w'
  private calibrationMoves = 0
  private scriptedMoveIndex = 0
  private aiThinking = false
  private aiTurnEpoch = 0
  private aiTimer = 0
  private lastCoachTip: string | null = null
  /** True when lastCoachTip is a "your piece can be won" threat warning,
      which must clear when the rival replies (it goes stale) rather than
      persist like a general move insight. */
  private lastCoachTipIsThreat = false
  /** The rival's spoken reaction to the finished game (shown on the
      board ticker and the verdict recap). */
  private lastRivalRemark: string | null = null
  /** The just-finished game's costliest-move lesson (session-only). */
  private lastCostliestLine: string | null = null
  /** Ply of that lesson, so the recap arc marks the same move (session-only). */
  private lastCostliestPly: number | null = null
  private lastCostliestBetter = ''
  /** Finished game awaiting its lesson; verified on first read (the recap reads it after opening). */
  private pendingCostliest: { sanLog: string[]; evalTrace: number[]; history: string[]; playerColor: 'w' | 'b' } | null = null
  private sanQuality: MoveQuality[] = []
  /** White-positive engine eval after each ply (session-only; consumers
      must ignore it whenever its length drifts from `sanLog`). */
  private evalTrace: number[] = []
  private pendingRewards: RewardBundle[] = []
  private duelUnlockedOpponentIds: string[] = []
  private unlockedDuelVariantIds: string[] = ['alexion-mentor']
  private codexUnlocks: string[] = []
  private titleUnlocks: string[] = []
  private chronicleEchoes: string[] = []
  private rankPoints = 0
  private selectedPieceSkin: PieceSkinId = 'classic-royal'
  private unlockedPieceSkins: PieceSkinId[] = ['classic-royal']
  private tendencies: PlayerTendencyProfile = {
    flankPawnPushes: 0,
    earlyQueenMoves: 0,
    repeatedChecksWithoutGain: 0,
  }
  private readonly duels = new DuelManager()
  private matchHistory: MatchHistoryEntry[] = []
  /** Rematch-relief streak in effect for the current campaign match. */
  private matchReliefStreak = 0
  /** Playtest trials switched on for this page (`?try=`); never saved with progress. */
  trials: ReadonlySet<TrialId> = activeTrials()
  /** Position (FEN) in which the rival resigned; any undo/reset voids it. */
  private rivalResignedFen: string | null = null
  private lastResolvedOutcomeKey: string | null = null
  /** This game's recorded result. One game is scored once: a take-back keeps it
      (the line after is study only); only a fresh game clears it. */
  private scoredOutcome: MatchOutcome = null
  /** Taken back after the result was recorded. */
  private studying = false
  /** The position before the costliest move, and what to say there (after `returnToCostliestMoment`). */
  private studyMoment: { fen: string; guide: string } | null = null
  private rivalMemory: Record<string, RivalMemoryEntry> = {}
  private ladder: LadderRating = defaultLadderRating()
  /** Signed rating change from the most recently resolved rated game (for UI). */
  private lastRatingDelta: number | null = 0
  private sceneTendencies: PlayerTendencyProfile = {
    flankPawnPushes: 0,
    earlyQueenMoves: 0,
    repeatedChecksWithoutGain: 0,
  }
  private lastTacticalPulse: string | null = null
  private boardSelection: BoardSelectionState = emptyBoardSelection()
  /** Last engine ply (from+to+promotion) — used to discourage immediate duplicate AI moves. */
  private lastAiMoveKey: string | null = null
  private readonly snapshots = new SnapshotManager({
    onPersistFailure: () => this.handlers.onPersistFailure?.(),
    syncIo: SYNC_IO,
  })
  private sessionRecoveredNotice = false
  private emitRafId = 0

  private get duelSession(): DuelSession | null {
    return this.duels.getSession()
  }

  private set duelSession(session: DuelSession | null) {
    this.duels.setSession(session)
  }

  constructor(chapters: Chapter[], handlers: FlowHandlers) {
    this.handlers = handlers
    const s = loadSave()
    this.campaign = CampaignOrchestrator.hydrateFromSave(chapters, s)
    this.chapters = this.campaign.chapters
    if (s) {
      this.lastScreen = s.lastScreen
      this.duelUnlockedOpponentIds = [...s.duelUnlockedOpponentIds]
      this.unlockedDuelVariantIds = [...s.unlockedDuelVariantIds]
      this.codexUnlocks = [...s.codexUnlocks]
      this.titleUnlocks = [...s.titleUnlocks]
      this.chronicleEchoes = [...s.chronicleEchoes]
      this.rankPoints = s.rankPoints
      this.selectedPieceSkin = s.cosmetics.selectedPieceSkin
      this.unlockedPieceSkins = [...s.cosmetics.unlockedPieceSkins]
      this.tendencies = { ...s.tendencies }
      this.matchHistory = [...s.matchHistory]
      this.rivalMemory = { ...s.rivalMemory }
      this.ladder = { ...s.ladder }
      this.snapshots.setPendingSnapshot(s.inProgress)
    }
  }

  setLastScreen(screen: LastScreen) {
    this.lastScreen = screen
    this.persist()
  }

  /** Debounced localStorage write (production). Tests flush synchronously via SnapshotManager. */
  persist() {
    this.snapshots.persist(
      () => this.buildSavePayload(),
      () => this.snapshotBuildContext(),
    )
  }

  private buildSavePayload(): BuildSavePayload {
    return {
      chapterIndex: this.chapterIndex,
      sceneIndex: this.sceneIndex,
      highestUnlockedChapter: this.highestUnlockedChapter,
      lastScreen: this.lastScreen,
      chapter1Complete: this.chapter1Complete,
      chapter2Complete: this.chapter2Complete,
      completedSceneIds: [...this.completedSceneIds],
      completedPuzzleIds: [...this.completedPuzzleIds],
      stratarchiaUnlocked: this.stratarchiaUnlocked,
      duelUnlockedOpponentIds: [...this.duelUnlockedOpponentIds],
      unlockedDuelVariantIds: [...this.unlockedDuelVariantIds],
      codexUnlocks: [...this.codexUnlocks],
      titleUnlocks: [...this.titleUnlocks],
      chronicleEchoes: [...this.chronicleEchoes],
      rankPoints: this.rankPoints,
      cosmetics: {
        unlockedPieceSkins: [...this.unlockedPieceSkins],
        selectedPieceSkin: this.selectedPieceSkin,
      },
      tendencies: { ...this.tendencies },
      matchHistory: [...this.matchHistory],
      rivalMemory: { ...this.rivalMemory },
      ladder: { ...this.ladder },
    }
  }

  private snapshotBuildContext(): SnapshotBuildContext {
    const sc = this.currentScene()
    return {
      mode: this.mode,
      chapterIndex: this.chapterIndex,
      sceneIndex: this.sceneIndex,
      usesBoard: this.sceneUsesBoard(sc),
      history: this.history,
      sanLog: this.sanLog,
      sanQuality: this.sanQuality,
      playerColor: this.playerColor,
      calibrationMoves: this.calibrationMoves,
      scriptedMoveIndex: this.scriptedMoveIndex,
      sceneTendencies: this.sceneTendencies,
      rivalResigned: this.rivalHasResigned(),
      reliefStreak: this.mode === 'match' ? this.matchReliefStreak : undefined,
      scored: this.scoredOutcome,
      study: this.studying,
      duel:
        this.mode === 'duel' && this.duelSession
          ? {
              opponentId: this.duelSession.roster.opponentId,
              variantId: this.duelSession.variant.id,
              difficulty: this.duelSession.difficulty,
              playerColor: this.duelSession.playerColor,
              startFen: this.duelSession.fen,
            }
          : null,
    }
  }

  /** Flush pending debounced save + any pending UI emission (tab close / visibility). */
  flushDeferredIO() {
    this.snapshots.flushPersist(
      () => this.buildSavePayload(),
      () => this.snapshotBuildContext(),
    )
    this.flushEmit()
  }

  private flushEmit() {
    this.cancelPendingEmit()
    this.emitChessNow()
  }

  private maybeRestoreInProgressSnapshot(sc: Scene): boolean {
    const snap = this.snapshots.getPendingSnapshot()
    if (!snap) return false
    this.snapshots.clearPendingSnapshot()
    if (snap.chapterIndex !== this.chapterIndex || snap.sceneIndex !== this.sceneIndex) return false
    const recovery = this.snapshotRecoveryState(snap, sc)
    if (!recovery) return false

    if (snap.mode === 'duel' && snap.duel) {
      const session = this.duels.restoreSessionFromSnapshot(snap.duel)
      if (!session) return false
      this.mode = 'duel'
      this.puzzleScene = null
      this.matchScene = null
      this.calibrationScene = null
      this.playerColor = snap.playerColor
      this.chess.load(snap.fen)
      this.history = recovery.history
      this.sanLog = recovery.sanLog
      this.sanQuality = recovery.sanQuality
      this.evalTrace = this.sanLog.map(() => NaN) /* not saved: refilled for the recap (fillEvalTrace) */
      this.rivalResignedFen = snap.rivalResigned ? snap.fen : null
      this.sceneTendencies = { ...snap.sceneTendencies }
      this.lastCoachTip = 'Restored'
      this.sessionRecoveredNotice = true
      this.restoreScoredOutcome(snap)
      this.restoreRecap()
      return true
    }

    const expectedMode = this.expectedSnapshotMode(sc)
    if (!expectedMode || snap.mode !== expectedMode) return false

    this.playerColor = snap.playerColor
    this.chess.load(snap.fen)
    this.history = recovery.history
    this.sanLog = recovery.sanLog
    this.sanQuality = recovery.sanQuality
    this.evalTrace = this.sanLog.map(() => NaN) /* not saved: refilled for the recap (fillEvalTrace) */
    this.rivalResignedFen = snap.rivalResigned && snap.mode === 'match' ? snap.fen : null
    /* Keep the attempt's frozen relief step: a loss recorded and then undone
       before the reload must not ease this same game. */
    if (snap.mode === 'match' && typeof snap.reliefStreak === 'number') this.matchReliefStreak = snap.reliefStreak
    this.calibrationMoves = snap.calibrationMoves
    this.scriptedMoveIndex = snap.scriptedMoveIndex
    this.sceneTendencies = { ...snap.sceneTendencies }
    this.lastCoachTip = 'Restored'
    this.sessionRecoveredNotice = true
    this.restoreScoredOutcome(
      snap,
      snap.mode === 'match' &&
        typeof snap.reliefStreak === 'number' &&
        sc.type === 'match' &&
        Math.min(SAVED_RELIEF_STREAK_CAP, this.reliefStreakFor(sc.id)) > Math.min(SAVED_RELIEF_STREAK_CAP, snap.reliefStreak),
    )
    this.restoreRecap()
    return true
  }

  /**
   * One game is scored once across a reload. The snapshot says so itself
   * (`scored`, `study`); a save from before v0.5.151 lacks those fields and is
   * read from what it does have, as follows. A saved finished board is this game's record when the latest history entry
   * for this rival has the board's result and length (every result is recorded
   * before the save). Any other finished board is a study line of that entry:
   * still scored as it was, no Advance. A saved unfinished match whose loss
   * streak has grown since it began (only a recorded loss grows it) is a
   * take-back of that loss. In those older saves an unfinished take-back from
   * a recorded draw, or from a duel loss, still reloads as unscored.
   */
  private restoreScoredOutcome(snap: InProgressSnapshot, lossSinceStart = false) {
    const board = this.boardMatchOutcome()
    /* Only a finished board can carry a win: a win is never taken back. */
    if (snap.scored && (snap.scored !== 'win' || board === 'win')) {
      this.scoredOutcome = snap.scored
      this.studying = snap.scored !== 'win' && (snap.study === true || board !== snap.scored)
      return
    }
    const last = board ? this.latestRecordForThisGame() : null
    if (board && last && (last.outcome !== board || last.moves !== this.sanLog.length) && last.outcome !== 'win') {
      this.scoredOutcome = last.outcome
      this.studying = true
      return
    }
    this.scoredOutcome = lossSinceStart ? 'loss' : board
    this.studying = lossSinceStart && board !== 'loss'
  }

  /** A finished game reloaded: its verdict sheet teaches a verified lesson again. The refilled
      trace is shallower than live play's, so a long game may get another of its costly moves. */
  private restoreRecap() {
    if ((this.mode !== 'match' && this.mode !== 'duel') || this.studying || !this.boardMatchOutcome()) return
    this.fillEvalTrace()
    this.queueCostliestLesson()
    this.lastRatingDelta = this.latestRecordForThisGame()?.ratingDelta ?? null
  }

  /** Score the plies played before a reload (the trace is not saved): one shallow probe each. */
  private fillEvalTrace() {
    this.evalTrace.forEach((v, i) => {
      const fen = this.history[i + 1]
      if (!Number.isNaN(v) || !fen) return
      const { score } = searchFen(fen, { maxDepth: 1, maxNodes: 2000, maxTimeMs: 1000 })
      this.evalTrace[i] = Math.max(-1200, Math.min(1200, fen.split(' ')[1] === 'w' ? score : -score))
    })
    /* A sealed king is a win here, but level to the engine: the winning move is no mistake. */
    if (this.wonByLastMove() && this.evalTrace.length) this.evalTrace[this.evalTrace.length - 1] = this.playerColor === 'w' ? 1200 : -1200
  }

  /** The player's own last move ended the game as a win (no resignation). */
  private wonByLastMove(): boolean {
    return this.boardMatchOutcome() === 'win' && !this.rivalHasResigned() && this.history.at(-2)?.split(' ')[1] === this.playerColor
  }

  private queueCostliestLesson() {
    this.pendingCostliest = {
      sanLog: [...this.sanLog],
      evalTrace: [...this.evalTrace],
      history: [...this.history],
      playerColor: this.playerColor,
    }
  }

  /** Latest history entry for the rival on this board (match scene, or duel variant and opponent). */
  private latestRecordForThisGame(): MatchHistoryEntry | null {
    const duel = this.mode === 'duel' ? this.duelSession : null
    const sourceId = duel ? duel.variant.id : this.matchScene?.id
    const opponentId = duel ? duel.roster.opponentId : sourceId
    for (let i = this.matchHistory.length - 1; i >= 0; i--) {
      const h = this.matchHistory[i]!
      if (h.mode === this.mode && h.sourceId === sourceId && h.opponentId === opponentId) return h
    }
    return null
  }

  currentChapter(): Chapter {
    return this.campaign.currentChapter()
  }

  currentScene(): Scene {
    return this.campaign.currentScene()
  }

  isInDuelMode(): boolean {
    return this.mode === 'duel'
  }

  getActiveDuelBrief() {
    return this.duels.getActiveBrief(this.mode === 'duel')
  }

  getSelectedPieceSkin(): PieceSkinId {
    return this.selectedPieceSkin
  }

  getUnlockedPieceSkins(): PieceSkinId[] {
    return [...this.unlockedPieceSkins]
  }

  setPieceSkin(skin: PieceSkinId) {
    if (!this.unlockedPieceSkins.includes(skin)) return
    this.selectedPieceSkin = skin
    this.board?.setSkin(skin)
    this.board?.draw(this.chess, null, {
      mode: this.mode === 'freeplay' ? 'free' : this.mode === 'idle' ? 'off' : 'solo',
      soloColor: this.playerColor,
    })
    this.persist()
    this.emitChess()
  }

  getRankPoints(): number {
    return this.rankPoints
  }

  /** Persistent Stratarch Rating snapshot (current / peak / rated-game count). */
  getLadderRating(): LadderRating {
    return { ...this.ladder }
  }

  /** Signed rating change of the last scored game; null after a reload of a game saved without it. */
  getLastRatingDelta(): number | null {
    return this.lastRatingDelta
  }

  getUnlockedTitles(): string[] {
    return [...this.titleUnlocks]
  }

  getArchiveNotes(): string[] {
    return [...this.codexUnlocks]
  }

  getChronicleEchoes(): string[] {
    return [...this.chronicleEchoes]
  }

  getMatchHistory(): MatchHistoryEntry[] {
    return [...this.matchHistory]
  }

  getLatestMatchHistoryEntry(): MatchHistoryEntry | null {
    return this.matchHistory.length ? this.matchHistory[this.matchHistory.length - 1]! : null
  }

  hasRecoverableSession(): boolean {
    return this.canResumeSnapshot(this.snapshots.getPendingSnapshot())
  }

  /**
   * True when the player has an active board/puzzle/duel session that would be
   * lost or replaced by a scene jump (e.g. Daily Calculus from the title).
   */
  hasUnsavedPassageProgress(): boolean {
    if (this.mode === 'idle') return false
    const sc = this.currentScene()
    if (this.mode !== 'duel' && !this.sceneUsesBoard(sc)) return false
    return this.history.length > 0
  }

  /** Reset would throw away a live game: a match or duel (a result at stake;
      puzzles, calibration and free play just start over), the player has
      moved, and the board is not over. */
  resetNeedsConfirm(): boolean {
    return (this.mode === 'match' || this.mode === 'duel') && this.hasUndoablePlayerMove() && !this.isSceneTerminalForCurrentMode()
  }

  resumeRecoverableSession(): boolean {
    const snap = this.snapshots.getPendingSnapshot()
    if (!this.canResumeSnapshot(snap)) {
      if (snap) {
        // Clear stale/corrupt recovery state so UI does not keep surfacing a dead resume action.
        this.snapshots.clearPendingSnapshot()
        this.persist()
      }
      return false
    }
    this.chapterIndex = snap.chapterIndex
    this.sceneIndex = snap.sceneIndex
    this.lastScreen = 'play'
    this.persist()
    this.refreshScene()
    return true
  }

  private canResumeSnapshot(snap: InProgressSnapshot | null): snap is InProgressSnapshot {
    if (!snap) return false
    if (typeof snap.chapterIndex !== 'number' || typeof snap.sceneIndex !== 'number') return false
    const ch = this.chapters[snap.chapterIndex]
    if (!ch) return false
    if (snap.sceneIndex < 0 || snap.sceneIndex >= ch.scenes.length) return false
    if (snap.chapterIndex > this.highestUnlockedChapter) return false
    const sc = ch.scenes[snap.sceneIndex]!
    if (snap.mode === 'duel' && (!snap.duel || !resolveSnapshotDuelSetup(snap.duel))) return false
    if (!this.snapshotRecoveryState(snap, sc)) return false
    return true
  }

  private expectedSnapshotMode(sc: Scene): InProgressSnapshot['mode'] | null {
    if (sc.type === 'puzzle') return 'puzzle'
    if (sc.type === 'match') return 'match'
    if (sc.type === 'calibration') return 'calibration'
    if (sc.type === 'freeplay') return 'freeplay'
    return null
  }

  private snapshotStartFen(sc: Scene, snap: InProgressSnapshot): string | null {
    if (snap.mode === 'duel') return snap.duel?.startFen ?? null
    if (sc.type === 'puzzle') return sc.fen
    if (sc.type === 'match') return sc.fen ?? DEFAULT_POSITION
    if (sc.type === 'calibration') return DEFAULT_POSITION
    if (sc.type === 'freeplay') return sc.fen ?? DEFAULT_POSITION
    return null
  }

  private snapshotMoveQualityAt(snap: InProgressSnapshot, index: number): MoveQuality {
    const raw = Array.isArray(snap.sanQuality) ? (snap.sanQuality as unknown[])[index] : null
    return (
      raw === null ||
      raw === 'brilliant' ||
      raw === 'good' ||
      raw === 'ok' ||
      raw === 'inaccuracy' ||
      raw === 'mistake' ||
      raw === 'blunder'
    )
      ? raw
      : null
  }

  private snapshotRecoveryState(snap: InProgressSnapshot, sc: Scene): SnapshotRecoveryState | null {
    if (typeof snap.fen !== 'string' || !Array.isArray(snap.sanLog)) return null
    if (snap.sanLog.length > IN_PROGRESS_PLY_LIMIT) return null
    if (snap.mode !== 'duel') {
      const expectedMode = this.expectedSnapshotMode(sc)
      if (!expectedMode || snap.mode !== expectedMode) return null
    }
    const startFen = this.snapshotStartFen(sc, snap)
    if (!startFen) return null

    const replayed = validateAndReplaySnapshot(snap, startFen)
    if (!replayed) return null

    return {
      history: replayed.history,
      sanLog: replayed.sanLog,
      sanQuality: replayed.sanLog.map((_, i) => this.snapshotMoveQualityAt(snap, i)),
    }
  }

  rematchLastDuel(): boolean {
    const s = this.duels.getRematchParams()
    if (!s) return false
    return this.startDuel(s.opponentId, s.variantId, s.playerColor, undefined, s.difficulty)
  }

  getAdaptiveTrainingPlan(opponentId?: string): string[] {
    const lines: string[] = []
    const globalLoss = this.recentLossStreak()
    const rivalLoss = opponentId ? this.recentLossStreak(opponentId) : 0
    const t = this.tendencies
    if (globalLoss >= 2 || rivalLoss >= 2) {
      lines.push(TRAINING_PLAN_COPY.calm)
    }
    if (t.earlyQueenMoves >= 4) {
      lines.push(TRAINING_PLAN_COPY.queen)
    }
    if (t.flankPawnPushes >= 8) {
      lines.push(TRAINING_PLAN_COPY.flank)
    }
    if (t.repeatedChecksWithoutGain >= 3) {
      lines.push(TRAINING_PLAN_COPY.checks)
    }
    if (opponentId) {
      const mem = this.rivalMemory[opponentId]
      if ((mem?.punishedEarlyQueen ?? 0) >= 3) {
        lines.push(TRAINING_PLAN_COPY.rivalQueen)
      }
      if ((mem?.punishedFlankPushes ?? 0) >= 4) {
        lines.push(TRAINING_PLAN_COPY.rivalFlank)
      }
    }
    if (!lines.length) {
      lines.push(TRAINING_PLAN_COPY.drill)
    }
    return lines.slice(0, 4)
  }

  recommendDuelDifficulty(opponentId: string): 'novice' | 'balanced' | 'relentless' {
    return recommendDuelDifficultyFromHistory(opponentId, this.matchHistory, this.rivalMemory)
  }

  private duelUnlockContext(): DuelUnlockContext {
    return {
      duelUnlockedOpponentIds: this.duelUnlockedOpponentIds,
      unlockedDuelVariantIds: this.unlockedDuelVariantIds,
      highestUnlockedChapter: this.highestUnlockedChapter,
    }
  }

  getTendencies(): PlayerTendencyProfile {
    return { ...this.tendencies }
  }

  getRivalMemory(): Record<string, RivalMemoryEntry> {
    return { ...this.rivalMemory }
  }

  consumePendingRewards(): RewardBundle[] {
    const out = [...this.pendingRewards]
    this.pendingRewards = []
    return out
  }

  getDuelRoster(): DuelRosterEntry[] {
    return filterUnlockedDuelRoster(this.duelUnlockContext())
  }

  getDuelArchiveRoster() {
    return buildDuelArchiveRoster(this.duelUnlockContext(), chapterLabel)
  }

  isDuelVariantUnlocked(variantId: string): boolean {
    return isDuelVariantUnlocked(variantId, this.duelUnlockContext())
  }

  startDuel(
    opponentId: string,
    variantId: string,
    playerColor: 'w' | 'b',
    fen = DEFAULT_POSITION,
    difficulty: 'novice' | 'balanced' | 'relentless' = 'balanced',
  ): boolean {
    const session = this.duels.tryBeginDuel(
      opponentId,
      variantId,
      playerColor,
      this.duelUnlockContext(),
      fen,
      difficulty,
    )
    if (!session) return false

    this.cancelAiTimer()
    resetAiGameContext()
    this.clearRecap()
    this.lastResolvedOutcomeKey = this.scoredOutcome = null
    this.studying = false
    this.rivalResignedFen = null
    this.lastTacticalPulse = null
    this.boardSelection = emptyBoardSelection()
    this.sceneTendencies = { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 }
    this.mode = 'duel'
    this.puzzleScene = null
    this.matchScene = null
    this.calibrationScene = null
    this.playerColor = playerColor
    this.chess.load(session.fen)
    this.history = [this.chess.fen()]
    this.sanLog = []
    this.sanQuality = []
    this.evalTrace = []
    this.lastAiMoveKey = null
    this.lastCoachTip = null
    this.board?.setOrientation(this.playerColor)
    this.board?.setSkin(this.selectedPieceSkin)
    this.board?.draw(this.chess, null, { mode: 'solo', soloColor: this.playerColor })
    this.board?.setInteraction(true)
    this.persist()
    this.emitChess()
    if (this.chess.turn() !== this.playerColor) this.scheduleAiMove()
    return true
  }

  stopDuel() {
    if (this.mode !== 'duel') return
    this.duels.endSession()
    this.refreshScene()
  }

  sceneUsesBoard(sc: Scene): boolean {
    return (
      sc.type === 'puzzle' ||
      sc.type === 'match' ||
      sc.type === 'calibration' ||
      sc.type === 'freeplay'
    )
  }

  mountBoard(container: HTMLElement) {
    this.board = new BoardView({
      root: container,
      orientation: 'w',
      onMove: (from, to, promotion) => this.tryPlayerMove(from, to, promotion),
      onSelectionChange: (state) => {
        this.boardSelection = state
        this.emitChess()
      },
    })
    this.board.setSkin(this.selectedPieceSkin)
    if (this.history.length) {
      const freeplay = this.mode === 'freeplay'
      const terminal = this.isSceneTerminalForCurrentMode()
      this.board.setOrientation(this.playerColor)
      this.board.draw(this.chess, null, {
        mode: freeplay ? 'free' : 'solo',
        soloColor: this.playerColor,
      })
      this.board.setInteraction(!terminal)
      this.emitChess()
      if (!freeplay && !terminal && this.chess.turn() !== this.playerColor) {
        this.scheduleAiMove()
      }
      return
    }
    this.refreshScene()
  }

  private cancelAiTimer() {
    if (this.aiTimer) {
      window.clearTimeout(this.aiTimer)
      this.aiTimer = 0
    }
    this.aiThinking = false
    /* Invalidate any AI turn already in flight (async worker searches):
       its host checks this epoch before committing a move. */
    this.aiTurnEpoch++
  }

  refreshScene() {
    this.cancelAiTimer()
    resetAiGameContext()
    this.clearRecap()
    this.lastCoachTip = null
    this.lastResolvedOutcomeKey = this.scoredOutcome = null
    this.studying = false
    this.rivalResignedFen = null
    this.lastTacticalPulse = null
    this.boardSelection = emptyBoardSelection()
    this.sessionRecoveredNotice = false
    this.sceneTendencies = { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 }

    const ch = this.currentChapter()
    const sc = this.currentScene()
    this.handlers.onSceneChange(ch, sc, this.sceneIndex)

    this.mode = 'idle'
    this.puzzleScene = null
    this.matchScene = null
    this.calibrationScene = null
    this.duelSession = null
    this.calibrationMoves = 0
    this.scriptedMoveIndex = 0
    this.chess.reset()
    this.history = []
    this.sanLog = []
    this.sanQuality = []
    this.evalTrace = []
    this.lastAiMoveKey = null

    if (sc.type === 'puzzle') {
      this.mode = 'puzzle'
      this.puzzleScene = sc
      this.playerColor = sc.playerColor
      this.chess.load(sc.fen)
      this.history = [this.chess.fen()]
    } else if (sc.type === 'match') {
      this.mode = 'match'
      this.matchScene = sc
      /* Fixed for the whole game: a loss followed by undo must not ease the
         rival mid-game; the next attempt picks the new streak up. */
      this.matchReliefStreak = this.reliefStreakFor(sc.id)
      this.takeFullStrengthBoard()
      this.playerColor = sc.playerColor
      this.chess.load(sc.fen ?? DEFAULT_POSITION)
      this.history = [this.chess.fen()]
    } else if (sc.type === 'calibration') {
      this.mode = 'calibration'
      this.calibrationScene = sc
      this.playerColor = 'w'
      this.chess.load(DEFAULT_POSITION)
      this.history = [this.chess.fen()]
    } else if (sc.type === 'freeplay') {
      this.mode = 'freeplay'
      this.chess.load(sc.fen ?? DEFAULT_POSITION)
      this.history = [this.chess.fen()]
    }

    this.maybeRestoreInProgressSnapshot(sc)

    if (this.board) {
      this.board.setOrientation(this.playerColor === 'w' ? 'w' : 'b')
      this.board.setSkin(this.selectedPieceSkin)
      const duelActive = this.duelSession !== null
      const interactive = duelActive || this.sceneUsesBoard(sc)
      const terminal = this.isSceneTerminalForCurrentMode()
      const pickMode: BoardPickMode =
        duelActive
          ? 'solo'
          : sc.type === 'freeplay'
            ? 'free'
            : interactive
              ? 'solo'
              : 'off'
      this.board.draw(this.chess, null, { mode: pickMode, soloColor: this.playerColor })
      this.board.setInteraction(interactive && !terminal)
      if (interactive && !terminal && this.chess.turn() !== this.playerColor && this.mode !== 'freeplay') {
        this.scheduleAiMove()
      }
    }
    this.persist()
    this.emitChess()
  }

  /**
   * Coalesce state updates into one, just after the next frame is painted: the
   * piece starts to move first, then the panels around the board catch up.
   */
  private emitChess() {
    if (SYNC_IO) {
      this.emitChessNow()
      return
    }
    this.cancelPendingEmit()
    this.emitRafId = requestAnimationFrame(() => {
      this.emitRafId = 0
      this.emitTimer = window.setTimeout(() => {
        this.emitTimer = 0
        this.emitChessNow()
      }, 0)
    })
  }

  private emitTimer = 0

  private cancelPendingEmit() {
    if (this.emitRafId !== 0) cancelAnimationFrame(this.emitRafId)
    if (this.emitTimer !== 0) window.clearTimeout(this.emitTimer)
    this.emitRafId = this.emitTimer = 0
  }

  private hasUndoablePlayerMove(): boolean {
    if (this.history.length <= 1) return false
    if (this.mode === 'freeplay') return true
    for (let i = this.history.length - 2; i >= 0; i--) {
      if (this.history[i]?.split(' ')[1] === this.playerColor) return true
    }
    return false
  }

  private emitChessNow() {
    const sc = this.currentScene()
    const chessy = this.mode === 'duel' || this.sceneUsesBoard(sc)
    const matchOutcome = this.computeMatchOutcome()
    const canUndo =
      chessy &&
      this.hasUndoablePlayerMove() &&
      this.mode !== 'calibration' &&
      !this.aiThinking &&
      !this.isFinalOverTheBoard()
    const calibration =
      this.mode === 'calibration' && this.calibrationScene
        ? { current: this.calibrationMoves, target: this.calibrationScene.minMovesByPlayer }
        : undefined
    const puzzleDone = this.mode === 'puzzle' && this.puzzleSolved()
    const fen = this.chess.fen()
    const ledgerFp = ledgerContentFingerprint(this.sanLog, this.sanQuality)
    const evalScore = chessy ? this.evalScoreForUi(fen) : 0
    this.handlers.onChessUpdate({
      chess: this.chess,
      fen,
      status: this.statusLine(sc),
      canUndo,
      sanLog: [...this.sanLog],
      sanQuality: [...this.sanQuality],
      ledgerFp,
      calibration,
      inCheck: chessy && this.chess.inCheck() && !this.isSceneTerminalForCurrentMode() && !puzzleDone,
      aiThinking: this.aiThinking,
      coachTip:
        (this.mode === 'puzzle' || this.mode === 'calibration') &&
        this.lastCoachTip &&
        !this.lastCoachTip.startsWith('Hint — ')
          ? null
          : this.lastCoachTip,
      matchOutcome,
      evalScore,
      evalTrace: [...this.evalTrace],
      playerColor: this.playerColor,
      mentorInsight:
        this.mode === 'puzzle' || this.mode === 'calibration' ? null : this.computeMentorInsight(),
      aiPersona: this.currentAiPersona(),
      rivalName: (this.mode === 'duel' ? this.duelSession?.roster.opponentName : this.mode === 'match' ? this.matchScene?.opponentName : null) ?? null,
      aiFlavor: this.currentAiFlavor(),
      tacticalPulse:
        this.mode === 'puzzle' || this.mode === 'calibration' ? null : this.lastTacticalPulse,
      sessionRecovered: this.sessionRecoveredNotice,
      canRetry:
        (this.mode === 'duel' || this.mode === 'match') &&
        (matchOutcome === 'loss' || matchOutcome === 'draw' || this.studying),
      canHint:
        chessy &&
        !this.aiThinking &&
        !matchOutcome &&
        !puzzleDone &&
        !this.isSceneTerminalForCurrentMode() &&
        this.chess.turn() === this.playerColor &&
        !(this.mode === 'calibration' && this.calibrationSolved()),
      puzzleSolved: puzzleDone,
      puzzleSpent: this.isPuzzleSpent(),
      puzzleSlipped: this.isPuzzleProofLost(),
      boardGuide: this.boardGuideText(sc),
      boardOver: chessy && this.boardIsOver(),
      studyLine: this.studying,
    })
  }

  /**
   * Eval readout for the UI bar: a tiny tactically-aware engine search
   * instead of bare material counting, so the bar no longer reads "+0.0"
   * while a queen hangs. Memoized per position (emits happen on every
   * selection change), bounded to a few milliseconds, mate scores clamped
   * to the bar's display range. White-positive, in centipawns.
   */
  private evalUiFen = ''
  private evalUiScore = 0
  /** The same probe before the display clamp (mate-bound included): move grading reads it. */
  private evalUiRaw = 0

  private evalScoreForUi(fen: string): number {
    if (fen === this.evalUiFen) return this.evalUiScore
    let score: number
    try {
      const result = searchFen(fen, { maxDepth: 3, maxTimeMs: 12, maxNodes: 9000 })
      this.evalUiRaw = this.chess.turn() === 'w' ? result.score : -result.score
      score = Math.max(-1200, Math.min(1200, this.evalUiRaw))
    } catch {
      score = this.evalUiRaw = materialAndPst(this.chess, 'w')
    }
    this.evalUiFen = fen
    this.evalUiScore = score
    return score
  }

  /** Unclamped probe score for grading (shares the eval bar's memo). */
  private evalScoreForGrading(fen: string): number {
    this.evalScoreForUi(fen)
    return this.evalUiRaw
  }

  dismissSessionRecoveredNotice() {
    if (!this.sessionRecoveredNotice) return
    this.sessionRecoveredNotice = false
    this.emitChess()
  }

  private currentAiPersona(): string | null {
    if (this.mode === 'duel' && this.duelSession) {
      const base = resolveProfileByDuelVariant(this.duelSession.variant.id)
      const phase = detectGamePhase(this.chess)
      const tuned = this.tuneProfileForDuel(
        adaptProfileToPhase(base, phase, this.tendencies),
        this.duelSession.difficulty,
        this.duelSession.roster.opponentId,
      )
      return `${this.duelSession.variant.label} · ${conversionSchoolNoun(tuned.conversionPersona)}`
    }
    if (this.mode === 'match' && this.matchScene) {
      const base = resolveProfileByMatchId(this.matchScene.id)
      const phase = detectGamePhase(this.chess)
      const adapted = adaptProfileToPhase(base, phase, this.tendencies)
      const tuned = this.tuneProfileForMatch(adapted, this.matchScene)
      const authored = this.tuneProfileForMatch(adapted, this.matchScene, false)
      const relief = rematchReliefNote(
        rematchRelief(this.effectiveReliefStreak()),
        tuned.searchDepth < authored.searchDepth,
        this.reliefTrialLabel(),
      )
      /* Relief right after the name: the steady header clamps this line, and
         a handicap must never be the part that is cut (playtest NP4). */
      return `${this.matchScene.opponentName}${relief ? ` (${relief})` : ''} · ${base.label} · ${conversionSchoolNoun(tuned.conversionPersona)}`
    }
    return null
  }

  private rivalTalkLineForCurrentSession(): string | null {
    let rivalKey: string | null = null
    if (this.mode === 'duel' && this.duelSession) {
      rivalKey = this.duelSession.roster.opponentId
    } else if (this.mode === 'match' && this.matchScene) {
      rivalKey = inferRivalIdFromSceneId(this.matchScene.id)
    }
    if (!rivalKey) return null
    const profile = getRivalProfile(rivalKey)
    if (!profile) return null
    const recent = this.matchHistory.filter((h) => h.opponentId === rivalKey).slice(-4)
    const recentWins = recent.filter((h) => h.outcome === 'win').length
    const recentLosses = recent.filter((h) => h.outcome === 'loss').length
    const seed = this.sanLog.length * 31 + this.history.length * 11
    return selectTalkLine(profile, recentWins, recentLosses, seed)
  }

  private withRivalTalkPrefix(body: string): string {
    const line = this.rivalTalkLineForCurrentSession()
    return line ? `${line} — ${body}` : body
  }

  private duelDoctrineLine(opponentId: string, variantLabel: string): string {
    const mem = this.rivalMemory[opponentId]
    const rating = sanitizeRivalCalibrationRating(mem?.calibrationRating)
    const band = formatRivalCalibrationLabel(rating)
    const archiveCite = ` (${band}, ${rating})`
    if (opponentId === 'alexion') {
      return `${variantLabel}${archiveCite}: Alexion audits plans like civic law; govern your structure before he breaks it.`
    }
    if (opponentId === 'rowan') {
      return `${variantLabel}${archiveCite}: Rowan turns imbalance into fire. Castle before greed; make the sacrifice pay rent.`
    }
    if (opponentId === 'vega') {
      return `${variantLabel}${archiveCite}: Vega audits romance with law. Shelter the king; answer pressure with development.`
    }
    if (opponentId === 'amara') {
      return `${variantLabel}${archiveCite}: Amara treats symmetry as jurisprudence. Open the center before the mirror hardens.`
    }
    if (opponentId === 'edred') {
      return `${variantLabel}${archiveCite}: Edred hunts flight squares. Castle, blunt the file, and count forcing moves.`
    }
    if (opponentId === 'lukas') {
      return `${variantLabel}${archiveCite}: Lukas holds the classical center. Break the phalanx before it locks.`
    }
    if (opponentId === 'marius') {
      return `${variantLabel}${archiveCite}: Marius squeezes with patience. Manufacture imbalance before the endgame arrives.`
    }
    if (opponentId === 'kallistos') {
      return `${variantLabel}${archiveCite}: Kallistos teaches prophylaxis. Stop the threat one move before it is born.`
    }
    return `Duel archive${archiveCite}: ${variantLabel} is adapting to your tendencies.`
  }

  private currentAiFlavor(): string | null {
    const phase = this.sanLog.length < 12 ? 'opening' : this.sanLog.length < 30 ? 'middlegame' : 'endgame'
    const memoryTag = (() => {
      const key =
        this.mode === 'duel'
          ? this.duelSession?.roster.opponentId
          : this.mode === 'match'
            ? this.matchScene?.id
            : undefined
      if (!key) return ''
      if (this.mode === 'match' && this.effectiveReliefStreak() > 0) return ''
      if (this.mode === 'duel' && this.recentLossStreak(key) > 0) return ''
      const mem = this.rivalMemory[key]
      if (!mem || mem.games < 2) return ''
      if (mem.punishedFlankPushes >= 6) return RIVAL_TAG_COPY.flank
      if (mem.punishedEarlyQueen >= 4) return RIVAL_TAG_COPY.queen
      if (mem.punishedCheckSpam >= 4) return RIVAL_TAG_COPY.checks
      return ''
    })()
    const rivalryTag = (() => {
      const key =
        this.mode === 'duel'
          ? this.duelSession?.roster.opponentId
          : this.mode === 'match'
            ? this.matchScene?.id
            : undefined
      if (!key) return ''
      const mem = this.rivalMemory[key]
      if (!mem || mem.games < 3) return ''
      if (mem.losses >= mem.wins + 2) return RIVAL_TAG_COPY.audacious
      if (mem.wins >= mem.losses + 2) return RIVAL_TAG_COPY.cautious
      return RIVAL_TAG_COPY.balanced
    })()
    if (this.mode === 'match' && this.matchScene) {
      const id = this.matchScene.id
      if (id.includes('amara')) {
        return this.withRivalTalkPrefix(
          phase === 'opening'
            ? `Amara is developing by principle, not pressure.${memoryTag}`
            : `Amara seeks safety first; sharp tactical shots can still break through.${memoryTag}`,
        )
      }
      if (id.includes('lukas')) {
        return this.withRivalTalkPrefix(
          phase === 'opening'
            ? `Lukas follows prepared structures; off-book transitions are your edge.${memoryTag}`
            : `Lukas stabilizes lines, but can misjudge dynamic imbalances.${memoryTag}`,
        )
      }
      if (id.includes('edred')) {
        return this.withRivalTalkPrefix(
          phase === 'opening'
            ? `Edred is loading tactical pressure on your king flank.${memoryTag}`
            : `Edred accelerates forcing lines — every tempo matters now.${memoryTag}`,
        )
      }
      if (id.includes('marius')) {
        return this.withRivalTalkPrefix(
          phase === 'opening'
            ? `Marius builds quietly; space and pawn breaks decide this battle.${memoryTag}`
            : `Marius squeezes small edges — avoid passive drift.${memoryTag}`,
        )
      }
      if (id.includes('demetrios') || id.includes('boss') || id.includes('counterpart')) {
        return this.withRivalTalkPrefix(
          phase === 'opening'
            ? `Elite court doctrine online: disciplined development and central restraint.${memoryTag}${rivalryTag}`
            : `The boss profile is converting with precision — counterplay must be concrete.${memoryTag}${rivalryTag}`,
        )
      }
    }
    if (this.mode === 'duel' && this.duelSession) {
      return this.withRivalTalkPrefix(
        `${this.duelDoctrineLine(
          this.duelSession.roster.opponentId,
          this.duelSession.variant.label,
        )}${memoryTag}${rivalryTag}`,
      )
    }
    return null
  }

  private tacticalPulseFromMove(
    move: ReturnType<Chess['move']>,
    quality: MoveQuality,
    motifs?: { fork: boolean; pin: boolean; skewer: boolean; kingHunt: boolean; givesCheck: boolean },
  ): string | null {
    if (move.san.includes('#')) return TACTICAL_PULSE_COPY.mate
    if (motifs?.fork) {
      return TACTICAL_PULSE_COPY.fork
    }
    if (motifs?.skewer) {
      return TACTICAL_PULSE_COPY.skewer
    }
    if (motifs?.pin) return TACTICAL_PULSE_COPY.pin
    if (motifs?.kingHunt) return TACTICAL_PULSE_COPY.kingHunt
    if (quality === 'brilliant') return TACTICAL_PULSE_COPY.brilliant
    if (quality === 'mistake' || quality === 'blunder') return TACTICAL_PULSE_COPY.liability
    return null
  }

  /**
   * `asAuthored` ignores this player's history with the rival (memory,
   * rivalry, tilt) — used for strength caps, which must not drift with how
   * the player has fared against the cap rival.
   */
  private tuneProfileForMatch(base: AiProfile, match: MatchScene, withRelief = true, asAuthored = false): AiProfile {
    const diff = Math.max(1, match.difficulty ?? 1)
    const chapterRamp = this.currentChapter().index * 0.04
    const diffRamp = (diff - 1) * 0.06 + chapterRamp
    const endgameRamp = this.sanLog.length >= 24 ? 0.06 : 0
    const mem = asAuthored ? undefined : this.rivalMemory[match.id]
    const reliefStreak = asAuthored ? 0 : this.effectiveReliefStreak()
    const memoryRamp =
      mem && reliefStreak === 0
        ? Math.min(0.16, (mem.punishedFlankPushes + mem.punishedEarlyQueen + mem.punishedCheckSpam) * 0.006)
        : 0
    const totalRamp = diffRamp + memoryRamp
    const rivalryPressure = mem ? mem.losses - mem.wins : 0
    const fairnessSoften = rivalryPressure >= 2 ? Math.min(0.18, rivalryPressure * 0.05) : 0
    const momentumHarden = mem && mem.wins - mem.losses >= 2 ? Math.min(0.1, (mem.wins - mem.losses) * 0.03) : 0
    const tiltStreak = asAuthored || this.boardAtFullStrength ? 0 : this.matchReliefStreak
    const antiTiltRelief = tiltStreak >= 2 ? Math.min(tiltStreak >= 4 ? 0.22 : 0.18, tiltStreak * 0.045) : 0
    const tuned: AiProfile = {
      ...base,
      /* The scene's authored depth is a floor for the as-authored rival;
         rematch relief (below) may step beneath it. */
      searchDepth: Math.max(Math.min(7, base.searchDepth + Math.floor((diff - 1) / 2)), match.aiDepth),
      thinkTimeMs: Math.round(
        base.thinkTimeMs * (1 + (totalRamp - fairnessSoften + momentumHarden - antiTiltRelief) * 0.6),
      ),
      blunderRate: Math.max(0.01, base.blunderRate - totalRamp * 0.45 + fairnessSoften * 0.28 + antiTiltRelief * 0.3),
      tacticalAlertness: Math.min(
        1,
        Math.max(0.2, base.tacticalAlertness + totalRamp - fairnessSoften + momentumHarden - antiTiltRelief),
      ),
      openingDiscipline: Math.min(1, base.openingDiscipline + totalRamp * 0.8),
      conversionStrictness: Math.min(
        1,
        Math.max(0.2, base.conversionStrictness + totalRamp + endgameRamp - fairnessSoften - antiTiltRelief),
      ),
      kingSafetyUrgency: Math.min(1, base.kingSafetyUrgency + totalRamp * 0.7),
      riskAppetite: Math.min(1, Math.max(0.1, base.riskAppetite + (diff >= 3 ? 0.03 : -0.02))),
      weights: {
        tactical: Math.min(
          1,
          Math.max(0.2, base.weights.tactical + totalRamp * 0.7 - fairnessSoften * 0.5 - antiTiltRelief * 0.5),
        ),
        positional: Math.min(1, base.weights.positional + totalRamp * 0.5),
        sacrificial: Math.min(1, base.weights.sacrificial + (diff >= 3 ? 0.05 : 0)),
        prophylactic: Math.min(1, base.weights.prophylactic + totalRamp * 0.6),
      },
    }
    const capped = this.applyStrengthCap(tuned, match)
    return withRelief ? applyRematchRelief(capped, rematchRelief(this.effectiveReliefStreak())) : capped
  }

  /** The match scene a capped rival may not out-play (see MatchScene.strengthCapSceneId). */
  private strengthCapScene(match: MatchScene): MatchScene | null {
    if (!match.strengthCapSceneId) return null
    for (const chapter of this.chapters) {
      for (const scene of chapter.scenes) {
        if (scene.type === 'match' && scene.id === match.strengthCapSceneId && scene.id !== match.id) return scene
      }
    }
    return null
  }

  private applyStrengthCap(tuned: AiProfile, match: MatchScene): AiProfile {
    const capScene = this.strengthCapScene(match)
    if (!capScene || capScene.strengthCapSceneId) return tuned
    const capBase = adaptProfileToPhase(resolveProfileByMatchId(capScene.id), detectGamePhase(this.chess), this.tendencies)
    return capProfileStrength(tuned, this.tuneProfileForMatch(capBase, capScene, false, true))
  }

  /** Relief streak for a campaign match, read from the recorded history. */
  private reliefStreakFor(matchId: string): number {
    return reliefLossStreak(this.matchHistory.filter((h) => h.opponentId === matchId).map((h) => h.outcome))
  }

  /** The streak the rival plays at. The third try (after two straight
      losses) plays at step III, not II: one step short of a wall, the relief
      a player needs most (Pass 157; tries one and two are unchanged). Trial
      `early-relief` adds one here, at read time only, so the snapshot keeps
      the real loss streak. */
  private effectiveReliefStreak(): number {
    return this.boardAtFullStrength ? 0 : this.easedStreak(this.matchReliefStreak)
  }

  private easedStreak(streak: number): number {
    if (streak === 2) return 3
    return this.trials.has('early-relief') ? streak + 1 : streak
  }

  /** Verdict-sheet line (playtest RP1): after a loss or draw, the relief the
      next try plays at; after a win, the relief it came at (the trial's seal
      card says that itself). Null when no relief applies. */
  reliefVerdictLine(): string | null {
    const sc = this.mode === 'match' ? this.matchScene : null
    const outcome = sc ? this.computeMatchOutcome() : null
    if (!sc || !outcome) return null
    const next = outcome !== 'win'
    const step = next
      ? rematchRelief(this.easedStreak(this.reliefStreakFor(sc.id))).step
      : this.fullStrengthOffer() ? 0 : this.boardReliefStep()
    if (!step) return null
    const at = reliefStepLabel(step, this.reliefTrialLabel())
    return next ? `Next try: ${sc.opponentName} plays at ${at}.` : `This game: ${sc.opponentName} played at ${at}.`
  }

  /** Dossier label when a trial sets the relief step (null: plain rematch relief). */
  private reliefTrialLabel(): string | undefined {
    return this.trials.has('early-relief') ? 'early relief (trial)' : undefined
  }

  /* ── Trial `full-strength`: a court seal for beating a rival as authored ──
     Session-only: nothing new is saved. The rematch is an ordinary game in
     match history; a scene already won (by history) can always be advanced
     while the trial is on, so a lost rematch never blocks progress. */
  /** Scene id of a requested full-strength rematch; it lasts through Reset, not past a finished game. */
  private fullStrengthSceneId: string | null = null
  private boardAtFullStrength = false

  /** Called when a match board is set up: a requested rematch plays as authored. */
  private takeFullStrengthBoard(): void {
    const sc = this.currentScene()
    if (this.fullStrengthSceneId !== sc.id) this.fullStrengthSceneId = null
    this.boardAtFullStrength = this.fullStrengthSceneId !== null
  }

  /** Relief step this board was played at (0 = full strength). */
  private boardReliefStep(): number {
    return rematchRelief(this.effectiveReliefStreak()).step
  }

  /** After a campaign win with relief: the rival and the step, to offer a full-strength rematch. */
  fullStrengthOffer(): { rival: string; step: number; early: boolean } | null {
    if (!this.trials.has('full-strength') || this.mode !== 'match' || !this.matchScene) return null
    if (this.computeMatchOutcome() !== 'win') return null
    const step = this.boardReliefStep()
    return step > 0 ? { rival: this.matchScene.opponentName, step, early: this.trials.has('early-relief') } : null
  }

  /** After a campaign win at full strength: the rival's name, for the court's seal. */
  fullStrengthSeal(): string | null {
    if (!this.trials.has('full-strength') || this.mode !== 'match' || !this.matchScene) return null
    if (this.computeMatchOutcome() !== 'win' || this.boardReliefStep() > 0) return null
    return this.matchScene.opponentName
  }

  /** Replay the won match against the rival as authored (no relief, no early relief). */
  rematchAtFullStrength(): boolean {
    if (!this.fullStrengthOffer()) return false
    this.snapshots.clearPendingSnapshot()
    this.clearRecap()
    this.fullStrengthSceneId = this.currentScene().id
    this.refreshScene()
    return true
  }

  /** The current match scene has a recorded win (the trial never traps progress). */
  private matchSceneWonBefore(): boolean {
    const sc = this.currentScene()
    return sc.type === 'match' && this.matchHistory.some((h) => h.opponentId === sc.id && h.outcome === 'win')
  }

  private tuneProfileForDuel(
    base: AiProfile,
    difficulty: 'novice' | 'balanced' | 'relentless',
    opponentId?: string,
  ): AiProfile {
    const mem = opponentId ? this.rivalMemory[opponentId] : undefined
    const tiltStreak = opponentId ? this.recentLossStreak(opponentId) : 0
    const memoryRamp =
      mem && tiltStreak === 0
        ? Math.min(0.14, (mem.punishedFlankPushes + mem.punishedEarlyQueen + mem.punishedCheckSpam) * 0.005)
        : 0
    const tunedBase: AiProfile = {
      ...base,
      tacticalAlertness: Math.min(1, base.tacticalAlertness + memoryRamp),
      openingDiscipline: Math.min(1, base.openingDiscipline + memoryRamp * 0.7),
      conversionStrictness: Math.min(1, base.conversionStrictness + memoryRamp),
    }
    const rivalryPressure = mem ? mem.losses - mem.wins : 0
    const rivalryRelief = rivalryPressure >= 2 ? Math.min(0.12, rivalryPressure * 0.04) : 0
    const antiTiltRelief = tiltStreak >= 2 ? Math.min(0.14, tiltStreak * 0.04) : 0
    if (difficulty === 'novice') {
      /* The Forgiving band must be genuinely forgiving: a near-beginner
         should win roughly half their entry duels, not get walled. The
         persona model still guarantees legal moves and bounded mistakes
         (never a queen-hang, never a walk into mate), so a high blunder
         rate reads as a beatable human, not a broken one. */
      return {
        ...tunedBase,
        searchDepth: Math.max(1, tunedBase.searchDepth - 1),
        thinkTimeMs: Math.max(260, tunedBase.thinkTimeMs - 260 - Math.round(120 * (rivalryRelief + antiTiltRelief))),
        blunderRate: Math.min(0.45, tunedBase.blunderRate + 0.22 + rivalryRelief * 0.2 + antiTiltRelief * 0.2),
        tacticalAlertness: Math.max(0.16, tunedBase.tacticalAlertness - 0.3 - rivalryRelief * 0.2 - antiTiltRelief),
        conversionStrictness: Math.max(
          0.16,
          tunedBase.conversionStrictness - 0.34 - rivalryRelief * 0.2 - antiTiltRelief * 0.9,
        ),
      }
    }
    if (difficulty === 'relentless') {
      return {
        ...tunedBase,
        searchDepth: Math.min(7, tunedBase.searchDepth + 1),
        thinkTimeMs: tunedBase.thinkTimeMs + 280 - Math.round(80 * (rivalryRelief + antiTiltRelief * 0.5)),
        blunderRate: Math.max(0.01, tunedBase.blunderRate - 0.025),
        tacticalAlertness: Math.min(1, tunedBase.tacticalAlertness + 0.12),
        conversionStrictness: Math.min(
          1,
          tunedBase.conversionStrictness + 0.12 - rivalryRelief * 0.3 - antiTiltRelief * 0.2,
        ),
      }
    }
    return tunedBase
  }

  private recentLossStreak(opponentId?: string): number {
    let streak = 0
    for (let i = this.matchHistory.length - 1; i >= 0; i--) {
      const h = this.matchHistory[i]!
      if (opponentId && h.opponentId !== opponentId) continue
      if (h.outcome === 'loss') {
        streak++
      } else {
        break
      }
    }
    return streak
  }

  private countQuality(q: MoveQuality): number {
    let n = 0
    for (const x of this.sanQuality) if (x === q) n++
    return n
  }

  private computeMentorInsight(): string | null {
    if (this.mode === 'match' || this.mode === 'duel') {
      if (this.computeMatchOutcome() === 'loss') {
        const oid = this.mode === 'duel' ? this.duelSession?.roster.opponentId : this.matchScene?.id
        return lossRecoveryMentorLine({
          lossStreakVsOpponent: this.recentLossStreak(oid),
          sceneTendencies: this.sceneTendencies,
          blunderCount: this.countQuality('blunder'),
          mistakeCount: this.countQuality('mistake'),
          moveCount: this.sanLog.length,
        })
      }
    }
    /* Pre-game only (playtest NP2): once the player has moved or asked for a
       Hint, the Hint explanation and per-move coach tips own the coach slot. */
    if (this.playerHasMoved() || this.lastCoachTip?.startsWith('Hint — ')) return null
    if (this.recentLossStreak() >= 3) return MENTOR_PREGAME.stability
    if (this.tendencies.flankPawnPushes >= 8) return MENTOR_PREGAME.flank
    if (this.tendencies.earlyQueenMoves >= 4) return MENTOR_PREGAME.queen
    if (this.tendencies.repeatedChecksWithoutGain >= 3) return MENTOR_PREGAME.checks
    return null
  }

  /** True once the player has made a move in this game. */
  private playerHasMoved(): boolean {
    const firstToMove = this.history[0]?.split(' ')[1] ?? 'w'
    return this.sanLog.length > (firstToMove === this.playerColor ? 0 : 1)
  }

  private replaySliceFromLog(turningPointIdx: number): { sans: string[]; startFen: string } {
    const idx = Math.max(0, Math.min(Math.max(0, this.sanLog.length - 1), turningPointIdx))
    const start = Math.max(0, idx - 3)
    const end = Math.min(this.sanLog.length, idx + 4)
    return {
      sans: this.sanLog.slice(start, end),
      startFen: this.history[start] ?? this.history[0] ?? this.chess.fen(),
    }
  }

  private recordResolvedOutcomeIfNeeded() {
    if (this.mode !== 'match' && this.mode !== 'duel') return
    const outcome = this.computeMatchOutcome()
    /* One game, one record: a study line after a take-back records nothing. */
    if (!outcome || this.scoredOutcome) return
    const key = `${this.mode}|${this.sanLog.length}|${this.chess.fen()}|${outcome}`
    if (this.lastResolvedOutcomeKey === key) return
    this.lastResolvedOutcomeKey = key
    this.scoredOutcome = outcome
    this.studyMoment = null

    const sourceId = this.mode === 'duel'
      ? this.duelSession?.variant.id ?? 'duel'
      : this.matchScene?.id ?? 'match'
    const opponentId = this.mode === 'duel'
      ? this.duelSession?.roster.opponentId ?? 'duel-opponent'
      : this.matchScene?.id ?? 'match-opponent'
    const opponentLabel = this.mode === 'duel'
      ? this.duelSession?.roster.opponentName ?? 'Duel Opponent'
      : this.matchScene?.opponentName ?? 'Opponent'

    this.fillEvalTrace()
    const recapInput = {
      sanLog: this.sanLog,
      sanQuality: this.sanQuality,
      evalTrace: this.evalTrace,
      playerColor: this.playerColor,
      matchOutcome: outcome,
    }
    const turningIdx = turningPointIndex(recapInput)
    const turningPointSan = this.sanLog[turningIdx] ?? '...'
    const replay = this.replaySliceFromLog(turningIdx)
    const accuracy = accuracyFromQualities(this.sanQuality)
    this.handlers.onGameScored?.({
      sanLog: this.sanLog,
      evalTrace: this.evalTrace,
      history: this.history,
      playerColor: this.playerColor,
      rival: opponentLabel,
    })
    this.matchHistory.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
      mode: this.mode,
      sourceId,
      opponentId,
      opponentLabel,
      variantId: this.mode === 'duel' ? this.duelSession?.variant.id : undefined,
      outcome,
      moves: this.sanLog.length,
      styleGrade: styleGradeFromPayload(recapInput),
      turningPointSan,
      turningPly: turningIdx,
      replaySans: replay.sans,
      replayStartFen: replay.startFen,
      accuracy: accuracy ?? undefined,
    })
    if (this.matchHistory.length > MATCH_HISTORY_CAP) {
      this.matchHistory.splice(0, this.matchHistory.length - MATCH_HISTORY_CAP)
    }

    const prev: RivalMemoryEntry = this.rivalMemory[opponentId] ?? {
      games: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      avgMoves: 0,
      punishedFlankPushes: 0,
      punishedEarlyQueen: 0,
      punishedCheckSpam: 0,
      calibrationRating: DEFAULT_RIVAL_CALIBRATION,
    }
    const games = prev.games + 1
    const wins = prev.wins + (outcome === 'win' ? 1 : 0)
    const losses = prev.losses + (outcome === 'loss' ? 1 : 0)
    const draws = prev.draws + (outcome === 'draw' ? 1 : 0)
    const avgMoves = (prev.avgMoves * prev.games + this.sanLog.length) / games
    const punishedScale = outcome === 'loss' ? 1 : outcome === 'draw' ? 0.5 : 0
    this.rivalMemory[opponentId] = {
      games,
      wins,
      losses,
      draws,
      avgMoves,
      punishedFlankPushes: prev.punishedFlankPushes + Math.round(this.sceneTendencies.flankPawnPushes * punishedScale),
      punishedEarlyQueen: prev.punishedEarlyQueen + Math.round(this.sceneTendencies.earlyQueenMoves * punishedScale),
      punishedCheckSpam:
        prev.punishedCheckSpam + Math.round(this.sceneTendencies.repeatedChecksWithoutGain * punishedScale),
      calibrationRating: updateRivalCalibrationRating(prev.calibrationRating, outcome),
    }

    const entry = this.matchHistory[this.matchHistory.length - 1]!
    const prevRating = this.ladder.rating
    this.ladder = applyRatingResult(this.ladder, this.currentOpponentRating(), outcome, accuracy)
    this.lastRatingDelta = entry.ratingDelta = this.ladder.rating - prevRating

    /* Let the rival react in their own voice — they should feel like a
       player who remembers you, not an engine with a label. */
    const rivalId =
      this.mode === 'duel' ? opponentId : inferRivalIdFromSceneId(sourceId) ?? ''
    const rivalProfile = getRivalProfile(rivalId)
    if (rivalProfile) {
      let winStreakVsRival = 0
      for (let i = this.matchHistory.length - 1; i >= 0; i--) {
        const entry = this.matchHistory[i]!
        if (entry.opponentId !== opponentId) continue
        if (entry.outcome !== 'win') break
        winStreakVsRival++
        if (winStreakVsRival >= 4) break
      }
      const remark = postGameTalkLine(
        rivalProfile,
        outcome,
        winStreakVsRival,
        this.matchHistory.length,
      )
      if (remark) {
        this.lastRivalRemark = `${opponentLabel}: “${remark}”`
        this.lastTacticalPulse = this.lastRivalRemark
      }
    }

    this.lastCostliestLine = null
    this.lastCostliestPly = null
    this.queueCostliestLesson()

    this.persist()
  }

  private clearRecap() {
    this.lastRivalRemark = null
    this.lastCostliestLine = null
    this.lastCostliestPly = null
    this.pendingCostliest = null
  }

  /** Rival's post-game line for the verdict recap (null when none). */
  getLastRivalRemark(): string | null {
    return this.lastRivalRemark
  }

  /**
   * Marks the archive's one square and explains the idea. Bounded probe,
   * off the hot path. No effect when it is not the player's turn.
   */
  requestHint(): void {
    if (this.aiThinking || this.chess.turn() !== this.playerColor || this.boardIsOver()) return
    if (this.mode === 'calibration' && this.calibrationSolved()) return
    if (this.mode === 'puzzle' && this.puzzleSolved()) return
    const sc = this.currentScene()
    if (this.mode !== 'duel' && !this.sceneUsesBoard(sc)) return
    if (this.isPuzzleProofLost()) {
      /* The engine's idea from here would teach a different lesson. */
      const n = this.takeBacksToProof()
      this.lastCoachTip =
        n > 1
          ? `Hint — Take back ${n} times: the proof was on the board ${n} moves ago.`
          : 'Hint — Take back once: the proof was on the board before your last move.'
      this.emitChess()
      return
    }

    let fromSquare: Square | null = null
    let toSquare: Square | null = null
    let reason = "Try the archive's idea."
    try {
      const result = searchFen(this.chess.fen(), { maxDepth: 6, maxTimeMs: 80, freshTable: true })
      /* A teaching puzzle's hint marks a move that completes the proof; the
         engine's favourite (e.g. Nc3 in the castling lesson, or Kd2 when the
         capture leaves a drawn ending) can teach the opposite lesson. */
      const proof = this.mode === 'puzzle' ? this.proofMoveFrom(result.move?.uci ?? null) : null
      const hinted = proof ?? result.move
      if (hinted) {
        const probe = new Chess(this.chess.fen())
        const played = probe.move({
          from: hinted.from,
          to: hinted.to,
          promotion: hinted.promotion,
        })
        if (played && proof && this.puzzleScene) {
          /* The authored hint is written for the opening position (phones hide it in
             the lesson text); later, the lesson's own goal line names the idea. */
          fromSquare = played.from as Square
          toSquare = played.to as Square
          const teaching = this.puzzleScene.teaching
          reason =
            (this.sanLog.length === 0 ? this.puzzleScene.hint : undefined) ??
            teaching?.goalBrief ??
            teaching?.goalPlain ??
            describeHint({ san: played.san, piece: played.piece, captured: played.captured }, false)
          if (played.promotion && played.promotion !== 'q') reason = `${reason} Promote to ${PIECE_NAMES_FOR_HINT[played.promotion]}.`
        } else if (played) {
          fromSquare = played.from as Square
          toSquare = played.to as Square
          const opp: Color = this.playerColor === 'w' ? 'b' : 'w'
          const underAttack = this.chess.attackers(played.from as Square, opp).length > 0
          reason = describeHint(
            { san: played.san, piece: played.piece, captured: played.captured },
            underAttack,
          )
        }
      }
    } catch {
      /* engine unavailable — fall back to the generic nudge */
    }

    if (fromSquare) this.board?.showLegalFrom(this.chess, fromSquare, toSquare)
    this.lastCoachTip = `Hint — ${reason}`
    this.emitChess()
  }

  /**
   * The just-finished game's costliest move, named with the engine's
   * preferred alternative — the single most actionable lesson, computed
   * from the per-ply eval trace captured during play. Session-only.
   */
  getCostliestMomentLine(): string | null {
    this.resolvePendingCostliest()
    return this.lastCostliestLine
  }

  /** True until the finished game's lesson has been verified (the recap fills it in after opening). */
  costliestLessonPending(): boolean {
    return this.pendingCostliest !== null
  }

  /** Ply index of the recap lesson's move, or null (the arc marks it). */
  getCostliestMomentPly(): number | null {
    this.resolvePendingCostliest()
    return this.lastCostliestPly
  }

  private resolvePendingCostliest(): void {
    const game = this.pendingCostliest
    if (!game) return
    this.pendingCostliest = null
    const moment = verifyCostliestMoment(
      game.sanLog,
      game.evalTrace,
      game.history,
      game.playerColor,
      recapLessonEngine,
      { candidates: RECAP_VERIFY_CANDIDATES },
    )
    this.lastCostliestPly = moment ? moment.ply : null
    this.lastCostliestLine = moment ? costliestLessonLine(moment) : null
    this.lastCostliestBetter = moment?.preferredSan ?? ''
  }

  /**
   * One-tap "run it back" after a finished board: duels restart the same
   * pairing; campaign scenes reload from their opening position. A loss
   * should invite the next attempt, not a menu crawl.
   */
  retryCurrentBattle(): boolean {
    if (!this.computeMatchOutcome() && !this.studying) return false
    if (this.mode === 'duel') return this.rematchLastDuel()
    if (this.mode === 'match' || this.mode === 'puzzle' || this.mode === 'calibration') {
      this.snapshots.clearPendingSnapshot()
      this.fullStrengthSceneId = null /* a finished game: back to the normal relief rule */
      this.clearRecap()
      this.refreshScene()
      return true
    }
    return false
  }

  /**
   * Stable rating for the current rival, derived from its BASE profile plus a
   * per-mode difficulty offset. Uses the base (untuned) profile so the rival's
   * published strength is not perturbed by anti-tilt / momentum ramps.
   */
  private currentOpponentRating(): number {
    if (this.mode === 'duel' && this.duelSession) {
      const base = resolveProfileByDuelVariant(this.duelSession.variant.id)
      return opponentRatingFromProfile(
        base,
        DUEL_DIFFICULTY_RATING_OFFSET[this.duelSession.difficulty],
      )
    }
    if (this.mode === 'match' && this.matchScene) {
      const ratingFor = (scene: MatchScene): number => {
        const base = resolveProfileByMatchId(scene.id)
        const aiDepth = scene.aiDepth ?? base.searchDepth
        const depthOffset = Math.max(0, aiDepth - base.searchDepth) * 80
        const diffOffset = (Math.max(1, scene.difficulty ?? 1) - 1) * 40
        return opponentRatingFromProfile(base, depthOffset + diffOffset)
      }
      /* A capped rival is rated no higher than the rival it is capped to. */
      const capScene = this.strengthCapScene(this.matchScene)
      const own = ratingFor(this.matchScene)
      return capScene ? Math.min(own, ratingFor(capScene)) : own
    }
    return BASE_RATING
  }

  private rewardInventory(): RewardInventoryState {
    return {
      unlockedPieceSkins: this.unlockedPieceSkins,
      codexUnlocks: this.codexUnlocks,
      titleUnlocks: this.titleUnlocks,
      unlockedDuelVariantIds: this.unlockedDuelVariantIds,
      chronicleEchoes: this.chronicleEchoes,
      duelUnlockedOpponentIds: this.duelUnlockedOpponentIds,
    }
  }

  private grantVictoryRewards() {
    const inv = this.rewardInventory()
    if (this.mode === 'match' && this.matchScene) {
      const result = grantMatchVictory(inv, this.matchScene)
      this.rankPoints += result.rankPointsDelta
      if (result.bundle) this.pendingRewards.push(result.bundle)
      this.persist()
      return
    }
    if (this.mode === 'duel' && this.duelSession) {
      const result = grantDuelVictory(this.duelSession)
      for (const r of result.bundle?.rewards ?? []) applyRewardToInventory(inv, r)
      this.rankPoints += result.rankPointsDelta
      if (result.bundle) this.pendingRewards.push(result.bundle)
      this.persist()
    }
  }

  private sideHasOnlyKing(color: 'w' | 'b'): boolean {
    for (const row of this.chess.board()) {
      for (const piece of row) {
        if (!piece || piece.color !== color) continue
        if (piece.type !== 'k') return false
      }
    }
    return true
  }

  private sideMaterialCpExcludingKing(color: 'w' | 'b'): number {
    let s = 0
    for (const row of this.chess.board()) {
      for (const piece of row) {
        if (!piece || piece.color !== color || piece.type === 'k') continue
        s += PIECE_VALUES[piece.type]
      }
    }
    return s
  }

  /**
   * Story rule: if a lone king is fully trapped, count it as a win.
   * This prevents anti-climactic "stalemate with only king left" endings.
   */
  private isBareKingLockmate(): boolean {
    if (!this.chess.isStalemate()) return false
    const defender = this.chess.turn()
    const attacker = defender === 'w' ? 'b' : 'w'
    return this.sideHasOnlyKing(defender) && !this.sideHasOnlyKing(attacker)
  }

  /**
   * Story rule: sealed stalemate while massively ahead in force (e.g. multiple queens vs a minor)
   * counts as a win for the stronger side — not a dead draw.
   */
  private isDominanceSealedStalemate(): boolean {
    if (!this.chess.isStalemate()) return false
    const defender = this.chess.turn()
    const attacker = defender === 'w' ? 'b' : 'w'
    const defMat = this.sideMaterialCpExcludingKing(defender)
    const atkMat = this.sideMaterialCpExcludingKing(attacker)
    if (defMat > 700) return false
    return atkMat - defMat >= 800
  }

  /**
   * A win, or a dead draw: no take-back. After a dead draw the quiet-move
   * count stays at the limit, so a take-back would end (and record) the same
   * draw again on the next quiet move — a rating farm (review, Pass 157).
   */
  private isFinalOverTheBoard(): boolean {
    if (this.mode !== 'match' && this.mode !== 'duel') return false
    return this.computeMatchOutcome() === 'win' || isDeadDrawFen(this.chess.fen())
  }

  private rivalHasResigned(): boolean {
    return this.rivalResignedFen !== null && this.rivalResignedFen === this.chess.fen()
  }

  /**
   * Rival's turn, match/duel: resign if hopeless (see ai/resignation.ts).
   * Device-independent: material is read from the recorded positions and
   * the confirming search is a fixed node budget with no wall clock.
   */
  private rivalResignsNow(): boolean {
    if ((this.mode !== 'match' && this.mode !== 'duel') || this.studying) return false
    if (this.chess.turn() === this.playerColor) return false
    const rival = this.playerColor === 'w' ? 'b' : 'w'
    const fen = this.chess.fen()
    const positions = [...this.history.slice(0, -1), fen].filter((f) => f.split(' ')[1] === rival)
    const rivalToMoveMaterial = positions.map((f) => materialBalanceFromFen(f, rival))
    const rivalLoneKingVsMajor = positions.map((f) => loneKingFacingMajor(f, rival))
    const piecesExcludingKings = piecesFromFen(fen)
    const cheap = { rivalToMoveMaterial, rivalLoneKingVsMajor, piecesExcludingKings, confirmEvalCp: -Infinity }
    if (!rivalShouldResign(cheap)) return false
    const confirm = searchFen(fen, { targetNodes: RESIGN_CONFIRM_NODES, maxTimeMs: 60_000 })
    if (!rivalShouldResign({ ...cheap, confirmEvalCp: confirm.score })) return false
    this.rivalResignedFen = fen
    const name = this.duelSession?.roster.opponentName ?? this.matchScene?.opponentName ?? 'The rival'
    this.lastTacticalPulse = `${name} resigns.`
    return true
  }

  /**
   * No more moves on this board. A match or duel ends only by its own rules:
   * chess.isGameOver() also applies the 50-move and repetition rules, which
   * matches leave out, and once read "Proof sealed" with a dead Hint button
   * past 100 quiet plies (review, Pass 157). Other modes keep chess.js's ruling.
   */
  private boardIsOver(): boolean {
    if (this.mode === 'match' || this.mode === 'duel') return this.isTerminalMatchPosition()
    return this.chess.isGameOver()
  }

  private isTerminalMatchPosition(): boolean {
    return (
      this.rivalHasResigned() ||
      this.chess.isCheckmate() ||
      this.isBareKingLockmate() ||
      this.isDominanceSealedStalemate() ||
      this.chess.isStalemate() ||
      this.chess.isInsufficientMaterial() ||
      isDeadDrawFen(this.chess.fen())
    )
  }

  private isSceneTerminalForCurrentMode(): boolean {
    if (this.mode === 'match' || this.mode === 'duel') return this.isTerminalMatchPosition()
    if (this.mode === 'puzzle' && this.puzzleSolved()) return true
    if (this.mode === 'calibration' && this.calibrationSolved()) return true
    return this.chess.isGameOver()
  }

  /** A finished board reads as the game's recorded result: a study line that
      ends in mate after a take-back from a loss is still that loss (no Advance,
      no rewards). */
  private computeMatchOutcome(): MatchOutcome {
    const board = this.boardMatchOutcome()
    return board && this.scoredOutcome ? this.scoredOutcome : board
  }

  private boardMatchOutcome(): MatchOutcome {
    if (this.mode !== 'match' && this.mode !== 'duel') return null
    if (this.rivalHasResigned()) return 'win'
    if (this.chess.isCheckmate()) {
      return this.chess.turn() !== this.playerColor ? 'win' : 'loss'
    }
    if (this.isBareKingLockmate()) {
      return this.chess.turn() !== this.playerColor ? 'win' : 'loss'
    }
    if (this.isDominanceSealedStalemate()) {
      return this.chess.turn() !== this.playerColor ? 'win' : 'loss'
    }
    if (this.chess.isInsufficientMaterial() || this.chess.isStalemate()) return 'draw'
    if (isDeadDrawFen(this.chess.fen())) return 'draw'
    return null
  }

  private statusLine(scene: Scene = this.currentScene()): string {
    if (this.mode !== 'duel' && !this.sceneUsesBoard(scene)) return ''
    if ((this.mode === 'match' || this.mode === 'duel') && this.rivalHasResigned()) {
      return 'Resigned — the rival concedes a lost position.'
    }
    if (this.isBareKingLockmate()) return 'Checkmate — lone king sealed.'
    if (this.isDominanceSealedStalemate()) return 'Victory — field sealed; decision goes to the stronger force.'
    if (this.chess.isCheckmate()) return 'Checkmate.'
    if (this.mode === 'match' || this.mode === 'duel') {
      if (this.chess.isInsufficientMaterial()) return 'Stalemate — insufficient force to mate.'
      if (this.chess.isStalemate()) return 'Stalemate — a dead lock.'
      if (isDeadDrawFen(this.chess.fen())) return 'Dead draw — ten quiet moves, and neither side has the force to win.'
      if (this.chess.isDraw()) return 'No move cap — continue until mate, resignation, or dead draw.'
    }
    if (this.mode === 'puzzle' || this.mode === 'calibration') {
      /* Marble already says Proof sealed. Draw. or Black to move. after a
         puzzle solve would unhide the idle header or mislead on teaching phones. */
      if (this.mode === 'puzzle' && this.puzzleSolved()) return ''
      if (this.chess.isStalemate() || this.chess.isDraw()) return ''
    }
    if (this.chess.isStalemate()) return 'Stalemate.'
    if (this.chess.isDraw()) return 'Draw.'
    if (this.chess.inCheck()) return 'Check.'
    const t = this.chess.turn() === 'w' ? 'White' : 'Black'
    return `${t} to move.`
  }

  private liveMatchAim(scene: Scene): string | null {
    if (this.mode !== 'match' && this.mode !== 'duel') return null
    if (this.sanLog.length >= MATCH_AIM_PLY_LIMIT) return null
    if (this.mode === 'duel') {
      const opponentId = this.duelSession?.roster.opponentId
      return opponentId ? duelAimForOpponentId(opponentId) : DEFAULT_MATCH_AIM
    }
    const id = this.matchScene?.id ?? (scene.type === 'match' ? scene.id : null)
    return id ? matchAimForSceneId(id) : DEFAULT_MATCH_AIM
  }

  private boardGuideText(scene: Scene): string {
    const defaultGuide = BOARD_GUIDE.idle
    const chessy = this.mode === 'duel' || this.sceneUsesBoard(scene)
    if (!chessy) return defaultGuide
    if (this.isPuzzleSpent()) {
      return BOARD_GUIDE.spent
    }
    if (this.isPuzzleProofLost()) {
      return BOARD_GUIDE.slipped
    }
    if (this.studying && this.studyMoment?.fen === this.chess.fen()) return this.studyMoment.guide
    if (this.studying) return STUDY_LINE_GUIDE[this.scoredOutcome as 'loss' | 'draw']
    if (this.boardIsOver() || (this.mode === 'puzzle' && this.puzzleSolved())) {
      /* Only a win advances a match scene: after a loss or draw there is no
         Advance to wait for (playtest: novices waited for one). */
      const outcome = this.computeMatchOutcome()
      if (outcome === 'loss' || outcome === 'draw') {
        const what =
          outcome === 'loss'
            ? 'lost'
            : isDeadDrawFen(this.chess.fen())
              ? 'drawn (a dead draw: neither side can force a win)'
              : 'drawn'
        if (this.mode === 'duel') return `Duel ${what}. Run it back to play again.`
        /* Trial full-strength: an earlier win on this scene still advances. */
        if (this.canAdvance()) return `Match ${what} — your earlier win stands. Advance, or Run it back.`
        return `Match ${what} — only a win advances. Run it back to try again.`
      }
      return BOARD_GUIDE.sealed
    }
    if (this.mode === 'calibration' && this.calibrationSolved()) {
      return `All ${this.calibrationScene?.minMovesByPlayer ?? ''} ${BOARD_GUIDE.recorded}`
    }
    if (this.aiThinking) {
      return BOARD_GUIDE.thinking
    }
    if (this.chess.turn() !== this.playerColor && this.mode !== 'freeplay') {
      const opp = this.playerColor === 'w' ? 'Black' : 'White'
      const mine = this.playerColor === 'w' ? 'White' : 'Black'
      return `${opp} to move - command ${mine}. Targets return.`
    }
    if (this.chess.inCheck()) {
      const replies = this.chess.moves().length
      const word = replies === 1 ? 'reply' : 'replies'
      return `Check: ${replies} legal ${word}. Save king: move, block, capture.`
    }
    const liveCommand = this.liveTeachingGoal(scene) ?? this.liveMatchAim(scene)
    const selectionGuide = this.boardSelectionGuide()
    if (selectionGuide) {
      if (
        liveCommand &&
        !this.boardSelection.guardTarget &&
        (this.mode === 'match' || this.mode === 'duel' || this.boardSelection.castleSquares.length === 0)
      ) {
        return liveCommand
      }
      return selectionGuide
    }
    if (liveCommand) return liveCommand
    if (this.mode === 'freeplay') {
      return 'Select side. Targets glow; captures bronze, check crimson.'
    }
    return defaultGuide
  }

  private liveTeachingGoal(scene: Scene): string | null {
    if (this.mode === 'calibration' && this.calibrationScene) {
      const teaching = this.calibrationScene.teaching
      return teaching?.goalBrief ?? teaching?.goalPlain ?? 'Develop center; guard king.'
    }
    if (this.mode === 'puzzle' && this.puzzleScene) {
      const teaching = this.puzzleScene.teaching ?? (scene.type === 'puzzle' ? scene.teaching : undefined)
      return teaching?.goalBrief ?? teaching?.goalPlain ?? 'Goal: solve proof. Advance when sealed.'
    }
    return null
  }

  private boardSelectionGuide(): string | null {
    const s = this.boardSelection
    if (!s.selected) return null
    const piece = this.chess.get(s.selected)
    const pieceName =
      piece?.type === 'p'
        ? 'pawn'
        : piece?.type === 'n'
          ? 'knight'
          : piece?.type === 'b'
            ? 'bishop'
            : piece?.type === 'r'
              ? 'rook'
              : piece?.type === 'q'
                ? 'queen'
                : piece?.type === 'k'
                  ? 'king'
                  : 'piece'
    if (s.guardTarget) {
      return `${s.selected} ${pieceName} is staged for ${s.guardTarget}. Activate ${s.guardTarget} again to confirm the guarded move.`
    }
    if (s.castleSquares.length) {
      const castleLine = s.castleSquares
        .map((sq) =>
          sq === 'g1' || sq === 'g8'
            ? `castle kingside to ${sq}`
            : sq === 'c1' || sq === 'c8'
              ? `castle queenside to ${sq}`
              : `castle to ${sq}`,
        )
        .join('; ')
      return `${s.selected} ${pieceName} selected: ${castleLine}. Choose a highlighted square.`
    }
    const targetWord = s.legalMoveCount === 1 ? 'target' : 'targets'
    const captureLine = s.captureCount
      ? `${s.captureCount} capture${s.captureCount === 1 ? '' : 's'} available`
      : 'no captures from this square'
    return `${s.selected} ${pieceName} selected: ${s.legalMoveCount} legal ${targetWord}; ${captureLine}. Choose a highlighted square or select another piece.`
  }

  /* ─── Coaching tips ────────────────────────────────────────────────── */
  private computeCoachTip(
    move: Move,
    mover: 'w' | 'b',
    quality: MoveQuality,
  ): string | null {
    if (this.mode === 'idle') return null
    return moveInsightFor({
      move,
      halfMoveCount: this.sanLog.length,
      materialAfterCp: materialAdvantage(this.chess, mover),
      playerColor: mover,
      mode: this.mode as MoveInsightMode,
      quality,
      opponentKey:
        this.mode === 'duel'
          ? `${this.duelSession?.roster.opponentId ?? ''} ${this.duelSession?.variant.id ?? ''}`
          : this.mode === 'match'
            ? this.matchScene?.id
            : null,
    })
  }

  tryPlayerMove(from: Square, to: Square, promotion?: PieceSymbol) {
    const sc = this.currentScene()
    if (this.mode !== 'duel' && !this.sceneUsesBoard(sc)) return
    if (this.aiThinking) return
    /* A finished match is closed even when legal moves remain (a dead draw). */
    if ((this.mode === 'match' || this.mode === 'duel') && this.isTerminalMatchPosition()) return

    const piece = this.chess.get(from)
    if (!piece) return

    if (this.mode === 'duel') {
      if (piece.color !== this.playerColor) return
    } else if (sc.type === 'freeplay') {
      if (piece.color !== this.chess.turn()) return
    } else {
      if (piece.color !== this.playerColor) return
    }

    const moves = this.chess.moves({ verbose: true, square: from })
    const match = moves.find((m) => m.to === to && (!promotion || m.promotion === promotion))
    if (!match) return

    /* Engine eval before the move (White-positive, memoized — normally a
       cache hit from the last UI emit). */
    const gradedMode = this.mode === 'match' || this.mode === 'puzzle' || this.mode === 'duel'
    const whiteEvalBefore = gradedMode ? this.evalScoreForGrading(this.chess.fen()) : 0
    /* What already hung before the move, and whether the mover was in check:
       only material the move itself offers can make it a sacrifice. */
    const hungBefore = gradedMode ? hangingBeforeMove(this.chess.fen()) : null
    const inCheckBefore = gradedMode && this.chess.inCheck()

    const last = this.chess.move({ from, to, promotion: promotion ?? match.promotion })
    if (!last) {
      devWarn('tryPlayerMove: rejected move', { from, to, promotion })
      return
    }
    this.sanLog.push(last.san)
    this.history.push(this.chess.fen())
    if ((from[0] === 'a' || from[0] === 'h') && piece.type === 'p' && this.sanLog.length <= 16) {
      this.tendencies.flankPawnPushes++
      this.sceneTendencies.flankPawnPushes++
    }
    if (piece.type === 'q' && this.sanLog.length <= 20) {
      this.tendencies.earlyQueenMoves++
      this.sceneTendencies.earlyQueenMoves++
    }
    if (last.san.includes('+') && !last.san.includes('x')) {
      this.tendencies.repeatedChecksWithoutGain++
      this.sceneTendencies.repeatedChecksWithoutGain++
    }
    this.board?.draw(this.chess, last, {
      mode: this.mode === 'duel' ? 'solo' : sc.type === 'freeplay' ? 'free' : 'solo',
      soloColor: this.playerColor,
    })

    if (this.mode === 'calibration' && piece.color === this.playerColor) {
      this.calibrationMoves++
    }

    /* Engine-truthful move quality: both probes see the opponent's best
       reply, so captures into recaptures grade as losses and sound
       sacrifices stop grading as blunders. The "after" probe doubles as
       the eval-bar value on the next emit. */
    this.evalTrace.push(this.evalScoreForUi(this.chess.fen()))
    const whiteEvalAfter = this.evalUiRaw
    const threat = findHangingPiece(this.chess, piece.color)
    let playerQuality: MoveQuality = null
    if (gradedMode) {
      const sign = this.playerColor === 'w' ? 1 : -1
      const quality = gradeMoveByEval({
        povBefore: sign * whiteEvalBefore,
        povAfter: sign * whiteEvalAfter,
        offeredGain: threat?.oppGain ?? 0,
        /* Counted only when the same square still hangs: a move that saves a
           hanging rook while offering a knight elsewhere offers the knight. */
        offeredBefore: hungBefore && threat && hungBefore.square === threat.square ? hungBefore.oppGain : 0,
        inCheckBefore,
      })
      this.sanQuality.push(quality)
      playerQuality = quality
    } else {
      this.sanQuality.push(null)
    }
    const motifs = detectTacticalMotifs(this.chess, last, piece.color)
    this.lastTacticalPulse = this.tacticalPulseFromMove(last, playerQuality, motifs)

    /* Coaching follows player moves across every board mode. General move
       insight persists after the rival replies (the player's reading
       window); a threat warning does not — see commitEnginePliesOrThrow. */
    this.lastCoachTip = this.computeCoachTip(last, piece.color, playerQuality)
    this.lastCoachTipIsThreat = false

    /* Highest-priority real-world lesson: did this move leave material to be
     * won on the reply? Skip puzzles, where curated sacrifices are the point. */
    if (this.mode === 'match' || this.mode === 'duel' || sc.type === 'freeplay') {
      if (threat && playerQuality !== 'brilliant') {
        this.lastCoachTip = hangingCoachTip(threat)
        this.lastCoachTipIsThreat = true
      }
    }

    if (this.mode === 'puzzle' && this.puzzleScene && this.puzzleSolved()) {
      this.board?.setInteraction(false)
      this.persist()
      this.emitChess()
      return
    }

    if (this.mode === 'match' || this.mode === 'puzzle' || this.mode === 'duel') {
      if (this.isSceneTerminalForCurrentMode()) {
        this.board?.setInteraction(false)
        this.recordResolvedOutcomeIfNeeded()
        if (this.computeMatchOutcome() === 'win') this.grantVictoryRewards()
        this.persist()
        this.emitChess()
        return
      }
    }

    if (this.mode === 'calibration') {
      if (this.calibrationSolved()) {
        this.board?.setInteraction(false)
        this.persist()
        this.emitChess()
        return
      }
    }

    this.persist()
    this.emitChess()
    this.scheduleAiMove()
  }

  /**
   * Apply an engine ply; throws if `chess.js` rejected the move so outer `catch` blocks can fall back (e.g. random move).
   */
  private commitEnginePliesOrThrow(
    result: Move | null,
    drawPick: { mode: BoardPickMode; soloColor?: 'w' | 'b' },
  ): Move {
    if (!result) {
      devWarn('chess.move returned null (illegal SAN or bad verbose move)')
      throw new Error('cok-null-move')
    }
    this.sanLog.push(result.san)
    this.sanQuality.push(null)
    this.history.push(this.chess.fen())
    this.evalTrace.push(this.evalScoreForUi(this.chess.fen()))
    this.lastAiMoveKey = moveKey(result)
    this.board?.draw(this.chess, result, drawPick)
    this.lastTacticalPulse = `${this.duelSession?.roster.opponentName ?? this.matchScene?.opponentName ?? 'Archive'} reply: ${result.san}`
    if (this.trials.has('rival-voice')) this.speakRivalVoice(result)
    /* A "your knight on d8 can be won" threat warning is about the rival's
       immediate reply; once they have moved (often capturing the very piece
       it named) it is stale, so clear it. General move insight is kept — the
       player's reading window — and refreshes on their next move. The reply
       pulse above carries what the rival actually did. */
    if (this.lastCoachTipIsThreat) {
      this.lastCoachTip = null
      this.lastCoachTipIsThreat = false
    }
    return result
  }

  /** Trial rival-voice: a line in the rival's own voice replaces the bare reply pulse. */
  private rivalVoiceUsed = new Set<string>()
  private rivalVoiceLastPly = -Infinity
  private speakRivalVoice(reply: Move): void {
    if (this.mode !== 'match' && this.mode !== 'duel') return
    const ply = this.sanLog.length
    /* A new game, retry, reset or take back starts the voice afresh (a take
       back returns to the same ply count, hence <=). */
    if (ply <= this.rivalVoiceLastPly) {
      this.rivalVoiceUsed.clear()
      this.rivalVoiceLastPly = -Infinity
    }
    const rivalId =
      this.mode === 'duel'
        ? (this.duelSession?.roster.opponentId ?? '')
        : (inferRivalIdFromSceneId(this.matchScene?.id ?? '') ?? '')
    const profile = getRivalProfile(rivalId)
    if (!profile) return
    /* history holds a FEN per ply; the one before the player's last move is 3 back. */
    const beforeFen = this.history[this.history.length - 3] ?? this.history[0] ?? this.chess.fen()
    const line = rivalVoiceLine({
      profile,
      materialBefore: materialBalance(beforeFen, this.playerColor),
      materialAfter: materialBalance(this.chess.fen(), this.playerColor),
      playerQuality: this.sanQuality[ply - 2] ?? null,
      ply,
      lastSpokenPly: this.rivalVoiceLastPly,
      used: this.rivalVoiceUsed,
    })
    if (!line) return
    this.rivalVoiceUsed.add(line)
    this.rivalVoiceLastPly = ply
    const name = this.duelSession?.roster.opponentName ?? this.matchScene?.opponentName ?? 'Archive'
    this.lastTacticalPulse = `${name} (${reply.san}): “${line}”`
  }

  private profileMoveOpts(profile?: { id: string }): ProfileMoveOptions {
    const opts: ProfileMoveOptions = { avoidMoveKey: this.lastAiMoveKey }
    if (profile && this.sanLog.length < 20) {
      opts.openingBook = { profileId: profile.id, plyIndex: this.openingBookPlyIndex() }
    }
    return opts
  }

  /**
   * Opening books use odd keys (1, 3, 5, …) for the AI's 1st, 2nd, 3rd… replies in the booked lines.
   * When the AI is black, that is `sanLog.length` (1, 3, 5, …) at its turn; when the AI is white, `sanLog.length + 1`.
   */
  private openingBookPlyIndex(): number {
    return this.chess.turn() === 'b' ? this.sanLog.length : this.sanLog.length + 1
  }

  /**
   * Mirror of the increments in `tryPlayerMove` so undo does not leave coaching / tendency stats inflated.
   */
  private revertTendencyIncrementsForUndonePly(
    san: string,
    halfMoveCountAfterThisPly: number,
    fenBeforeThisPly: string,
  ) {
    const c = new Chess(fenBeforeThisPly)
    const norm = (s: string) => s.replace(/[+#]+$/g, '')
    const verbose = c.moves({ verbose: true }).find((m) => m.san === san || norm(m.san) === norm(san))
    if (!verbose) return
    const piece = c.get(verbose.from)
    if (!piece) return

    let decFlank = false
    if (
      (verbose.from[0] === 'a' || verbose.from[0] === 'h') &&
      piece.type === 'p' &&
      halfMoveCountAfterThisPly <= 16
    ) {
      decFlank = true
    }
    let decQueen = false
    if (piece.type === 'q' && halfMoveCountAfterThisPly <= 20) {
      decQueen = true
    }
    const decCheckSpam = san.includes('+') && !san.includes('x')

    if (decFlank) {
      this.tendencies.flankPawnPushes = Math.max(0, this.tendencies.flankPawnPushes - 1)
      this.sceneTendencies.flankPawnPushes = Math.max(0, this.sceneTendencies.flankPawnPushes - 1)
    }
    if (decQueen) {
      this.tendencies.earlyQueenMoves = Math.max(0, this.tendencies.earlyQueenMoves - 1)
      this.sceneTendencies.earlyQueenMoves = Math.max(0, this.sceneTendencies.earlyQueenMoves - 1)
    }
    if (decCheckSpam) {
      this.tendencies.repeatedChecksWithoutGain = Math.max(0, this.tendencies.repeatedChecksWithoutGain - 1)
      this.sceneTendencies.repeatedChecksWithoutGain = Math.max(
        0,
        this.sceneTendencies.repeatedChecksWithoutGain - 1,
      )
    }
  }

  private buildAiHost(): AiTurnHost {
    const epoch = this.aiTurnEpoch
    return {
      chess: this.chess,
      mode: this.mode,
      playerColor: this.playerColor,
      sanLog: this.sanLog,
      getScriptedMoveIndex: () => this.scriptedMoveIndex,
      incrementScriptedMoveIndex: () => {
        this.scriptedMoveIndex++
      },
      lastAiMoveKey: this.lastAiMoveKey,
      duelSession: this.duelSession,
      matchScene: this.matchScene,
      puzzleScene: this.puzzleScene,
      calibrationScene: this.calibrationScene,
      tendencies: this.tendencies,
      currentScene: () => this.currentScene(),
      isSceneTerminal: () => this.isSceneTerminalForCurrentMode(),
      computeMatchOutcome: () => this.computeMatchOutcome(),
      rivalResigns: () => this.rivalResignsNow(),
      puzzleSolved: () => this.puzzleSolved(),
      commitEngineMove: (result, drawPick) => {
        if (epoch !== this.aiTurnEpoch) {
          /* Stale turn: the board was already mutated (chess.move() is
             evaluated before this call) — roll that back, then refuse. */
          try {
            this.chess.undo()
          } catch {
            /* nothing to undo */
          }
          throw new Error('stale AI turn')
        }
        return this.commitEnginePliesOrThrow(result, drawPick)
      },
      setBoardInteraction: (on) => this.board?.setInteraction(on),
      emitChess: () => this.emitChess(),
      persist: () => this.persist(),
      recordResolvedOutcomeIfNeeded: () => this.recordResolvedOutcomeIfNeeded(),
      grantVictoryRewards: () => this.grantVictoryRewards(),
      scheduleAiMove: () => this.scheduleAiMove(),
      tuneProfileForMatch: (base, m) => this.tuneProfileForMatch(base, m),
      tuneProfileForDuel: (base, diff, oid) => this.tuneProfileForDuel(base, diff, oid),
      profileMoveOpts: (profile) => this.profileMoveOpts(profile),
      openingBookPlyIndex: () => this.openingBookPlyIndex(),
      isTurnCurrent: () => epoch === this.aiTurnEpoch,
    }
  }

  private executeAiTurn() {
    this.aiTimer = 0
    this.lastTacticalPulse = null
    /* aiThinking stays true for the whole async turn so a fast player
       cannot slip a move in while the engine is still deciding. */
    this.aiThinking = true
    const epoch = this.aiTurnEpoch
    const pliesBefore = this.chess.history().length
    void runAiTurn(this.buildAiHost())
      .catch(() => {})
      .finally(() => {
        if (epoch !== this.aiTurnEpoch) return /* scene changed mid-turn */
        this.aiThinking = false
        /* Re-schedule only when this turn actually advanced the game —
           a no-op turn must not retry forever on inconsistent state. */
        const progressed = this.chess.history().length > pliesBefore
        if (progressed && this.chess.turn() !== this.playerColor) this.scheduleAiMove()
        else this.emitChess()
      })
  }

  private scheduleAiMove() {
    const sc = this.currentScene()
    if (
      !shouldScheduleAi({
        mode: this.mode,
        scene: sc,
        chessTurn: this.chess.turn(),
        playerColor: this.playerColor,
        terminal: this.isSceneTerminalForCurrentMode(),
        aiThinking: this.aiThinking,
        aiTimer: this.aiTimer,
      })
    ) {
      return
    }

    this.aiThinking = true
    this.board?.setInteraction(false, true)
    this.emitChess()
    const pressure =
      this.mode === 'duel'
        ? this.recentLossStreak(this.duelSession?.roster.opponentId)
        : this.mode === 'match'
          ? this.recentLossStreak(this.matchScene?.id)
          : this.recentLossStreak()
    this.aiTimer = window.setTimeout(() => this.executeAiTurn(), computeAiPaceDelay(pressure))
  }

  private calibrationSolved(): boolean {
    const c = this.calibrationScene
    if (!c) return false
    return this.calibrationMoves >= c.minMovesByPlayer
  }

  /** The puzzle board ended (mate, stalemate, dead draw) without the proof. */
  private isPuzzleSpent(): boolean {
    return this.mode === 'puzzle' && !!this.puzzleScene && this.chess.isGameOver() && !this.puzzleSolved()
  }

  private puzzleSolved(board: Chess = this.chess): boolean {
    const p = this.puzzleScene
    if (!p) return false
    if (p.goal.kind === 'mate') {
      return board.isCheckmate() && board.turn() !== this.playerColor
    }
    if (p.goal.kind === 'advantage') {
      return materialAdvantage(board, this.playerColor) >= p.goal.minCp
    }
    const g = p.goal
    const sq = board.get(g.square)
    return Boolean(sq && sq.color === g.color && sq.type === g.pieceType)
  }

  /**
   * Every teaching puzzle is a one-move proof. After a move that missed it
   * and the archive's reply, the proof is gone when no *sound* proof move is
   * left — the goal line would otherwise keep pointing at a capture or
   * square that no longer works. Take back (two plies) restores it.
   */
  private isPuzzleProofLost(): boolean {
    if (this.mode !== 'puzzle' || !this.puzzleScene || this.sanLog.length === 0) return false
    if (this.aiThinking || this.chess.turn() !== this.playerColor || this.chess.isGameOver()) return false
    if (this.puzzleSolved()) return false
    return this.soundProofs(this.chess.fen()).length === 0
  }

  /** Sound proofs per position (puzzle id + FEN); a puzzle board has few positions. */
  private soundProofCache = new Map<string, Move[]>()

  /**
   * Moves from `fen` that complete the proof the way the lesson means it —
   * the rule chapters.validation.test.ts holds every puzzle's opening to:
   * mate; a material win that survives every reply; a piece placed where no
   * reply takes it; a king goal reached by castling. The game still seals on
   * any move that meets the goal; this only decides what to teach.
   */
  private soundProofs(fen: string): Move[] {
    const p = this.puzzleScene
    if (!p) return []
    const key = `${p.id}|${fen}`
    const cached = this.soundProofCache.get(key)
    if (cached) return cached
    const probe = new Chess(fen)
    const proofs: Move[] = []
    if (probe.turn() === this.playerColor) {
      for (const m of probe.moves({ verbose: true })) {
        probe.move(m)
        if (this.puzzleSolved(probe) && this.proofHolds(probe, m)) proofs.push(m)
        probe.undo()
      }
    }
    if (this.soundProofCache.size > 400) this.soundProofCache.clear()
    this.soundProofCache.set(key, proofs)
    return proofs
  }

  /** `after` is the board just after `move` reached the goal (opponent to move). */
  private proofHolds(after: Chess, move: Move): boolean {
    const g = this.puzzleScene!.goal
    if (g.kind === 'mate') return true
    if (g.kind === 'pieceOn') {
      if (g.pieceType === 'k') return move.flags.includes('k') || move.flags.includes('q')
      return !after.moves({ verbose: true }).some((r) => r.to === g.square && r.captured)
    }
    for (const r of after.moves({ verbose: true })) {
      after.move(r)
      const kept = materialAdvantage(after, this.playerColor) >= g.minCp
      after.undo()
      if (!kept) return false
    }
    return true
  }

  /** A sound proof move now, preferring the engine's choice. */
  private proofMoveFrom(engineUci: string | null): Move | null {
    const proofs = this.soundProofs(this.chess.fen())
    if (proofs.length === 0) return null
    return proofs.find((m) => `${m.from}${m.to}${m.promotion ?? ''}` === engineUci) ?? proofs[0]!
  }

  /** Take backs (player move + reply) needed to reach the last position with a sound proof. */
  private takeBacksToProof(): number {
    for (let i = this.history.length - 1, n = 0; i >= 0; i--) {
      const fen = this.history[i]!
      if (fen.split(' ')[1] !== this.playerColor) continue
      if (this.soundProofs(fen).length > 0) return Math.max(1, n)
      n++
    }
    return Math.max(1, Math.floor((this.history.length - 1) / 2))
  }

  resetChessScene() {
    this.cancelAiTimer()
    this.lastCoachTip = null
    this.clearRecap()
    this.lastResolvedOutcomeKey = this.scoredOutcome = null
    this.studying = false
    this.sessionRecoveredNotice = false /* a fresh board is no longer the restored game */
    this.lastTacticalPulse = null
    this.boardSelection = emptyBoardSelection()
    this.sceneTendencies = { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 }
    this.rivalResignedFen = null

    const sc = this.currentScene()
    if (this.mode === 'duel' && this.duelSession) {
      this.chess.load(this.duelSession.fen)
    } else if (sc.type === 'puzzle') {
      this.chess.load(sc.fen)
    } else if (sc.type === 'match') {
      this.chess.load(sc.fen ?? DEFAULT_POSITION)
      this.matchReliefStreak = this.reliefStreakFor(sc.id)
      this.takeFullStrengthBoard()
    } else if (sc.type === 'calibration') {
      this.chess.load(DEFAULT_POSITION)
      this.calibrationMoves = 0
    } else if (sc.type === 'freeplay') {
      this.chess.load(sc.fen ?? DEFAULT_POSITION)
    } else return

    this.scriptedMoveIndex = 0
    this.sanLog = []
    this.sanQuality = []
    this.evalTrace = []
    this.lastAiMoveKey = null
    this.history = [this.chess.fen()]
    this.board?.draw(this.chess, null, {
      mode: this.mode === 'duel' ? 'solo' : sc.type === 'freeplay' ? 'free' : 'solo',
      soloColor: this.playerColor,
    })
    this.board?.setInteraction(true)
    this.persist()
    this.emitChess()

    if ((this.mode === 'duel' || sc.type !== 'freeplay') && this.chess.turn() !== this.playerColor && !this.isSceneTerminalForCurrentMode()) {
      this.scheduleAiMove()
    }
  }

  undo() {
    const sc = this.currentScene()
    if (this.mode !== 'duel' && !this.sceneUsesBoard(sc)) return
    if (!this.hasUndoablePlayerMove()) return
    /* A won game (resignation, checkmate, or lockmate) or a dead draw is final
       over the board, so results cannot be undone to replay rating/rank grants. */
    if (this.isFinalOverTheBoard()) return

    /* Always step back to the player's most recent decision so undoing as Black
       (after the rival's opening move) or after a game-ending player ply never
       strands the board on the rival's turn. */
    let targetIdx = this.history.length - 2
    if (this.mode !== 'freeplay') {
      targetIdx = -1
      for (let i = this.history.length - 2; i >= 0; i--) {
        if (this.history[i]?.split(' ')[1] === this.playerColor) {
          targetIdx = i
          break
        }
      }
      if (targetIdx < 0) return
    }
    this.rewindTo(targetIdx)
  }

  /**
   * Move number of the finished game's costliest move when the board can go
   * back there: a verified lesson after a loss or a draw that may be taken back.
   */
  costliestMoveNumber(): number | null {
    const ply = this.lastCostliestPly
    if (ply === null || !this.scoredOutcome || this.isFinalOverTheBoard()) return null
    /* Numbered from this board's first move, like the ledger and the lesson line:
       a scene's FEN may start its own counter later (c1-boss at 2). */
    return ply < this.sanLog.length ? Math.floor(ply / 2) + 1 : null
  }

  /** Put the board back to just before the costliest move, as a study line (nothing more is scored). */
  returnToCostliestMoment(): boolean {
    const ply = this.lastCostliestPly
    const lesson = this.lastCostliestLine
    if (ply === null || !lesson || this.costliestMoveNumber() === null) return false
    return this.studyFrom(ply, lesson)
  }

  /** Put the finished board back to the player's turn at `ply`, as a study line. */
  studyFrom(ply: number, lesson: string | null): boolean {
    const fen = this.history[ply]
    if (!fen || ply >= this.sanLog.length || fen.split(' ')[1] !== this.playerColor) return false
    if (!this.scoredOutcome || this.isFinalOverTheBoard()) return false
    this.studyMoment = lesson ? { fen, guide: studyMomentGuide(lesson) } : null
    this.rewindTo(ply)
    return true
  }

  /** A finished game stands on the board (not a study line of one). */
  canReview(): boolean {
    return Boolean(this.scoredOutcome && !this.studying && this.boardMatchOutcome() && this.sanLog.length > 1)
  }

  /** That game, for the review. */
  reviewGame(): ReviewGame | null {
    if (!this.canReview()) return null
    const line = this.getCostliestMomentLine()
    return {
      sanLog: [...this.sanLog],
      evalTrace: [...this.evalTrace],
      history: [...this.history],
      playerColor: this.playerColor,
      rival: (this.mode === 'duel' ? this.duelSession?.roster.opponentName : this.matchScene?.opponentName) ?? 'the rival',
      result: this.statusLine(),
      lesson: line && this.lastCostliestPly !== null ? { ply: this.lastCostliestPly, line, better: this.lastCostliestBetter } : null,
      canStudy: !this.isFinalOverTheBoard(),
      won: this.wonByLastMove(),
    }
  }

  /** Step the board back to `history[targetIdx]`; after a recorded result this opens a study line. */
  private rewindTo(targetIdx: number) {
    const sc = this.currentScene()
    this.cancelAiTimer()
    this.lastCoachTip = null
    this.clearRecap()
    this.lastResolvedOutcomeKey = null
    /* Taking back a recorded loss or draw is allowed (study it), but the game
       stays scored: what follows is a study line (playtest RP2/BI-3). */
    this.studying = this.scoredOutcome !== null
    this.lastTacticalPulse = null
    this.lastAiMoveKey = null
    this.boardSelection = emptyBoardSelection()

    /* Newest first: take each undone player move's habit counts back out. */
    while (this.history.length - 1 > targetIdx) {
      this.history.pop()
      const san = this.sanLog.pop()
      this.sanQuality.pop()
      this.evalTrace.pop()
      const before = this.history[this.history.length - 1]!
      if (san && (this.mode === 'freeplay' || before.split(' ')[1] === this.playerColor)) {
        this.revertTendencyIncrementsForUndonePly(san, this.history.length, before)
      }
    }
    if (this.mode === 'calibration') {
      this.calibrationMoves = Math.max(0, this.calibrationMoves - 1)
    }
    /* The rival's opening script goes back with the board: no sixth line at move one. */
    const rivalPlies = this.history.slice(1).filter((fen) => fen.split(' ')[1] === this.playerColor).length
    this.scriptedMoveIndex = Math.min(this.scriptedMoveIndex, rivalPlies)
    this.chess.load(this.history[this.history.length - 1]!)

    this.board?.draw(this.chess, null, {
      mode: this.mode === 'duel' ? 'solo' : sc.type === 'freeplay' ? 'free' : 'solo',
      soloColor: this.playerColor,
    })
    this.board?.setInteraction(true)
    this.persist()
    this.emitChess()
    if (
      this.mode !== 'freeplay' &&
      this.chess.turn() !== this.playerColor &&
      !this.isSceneTerminalForCurrentMode()
    ) {
      this.scheduleAiMove()
    }
  }

  advanceScene() {
    this.cancelAiTimer()

    const leaving = this.currentScene()
    const result = this.campaign.advanceAfterLeaving(leaving)

    if (result.kind === 'next-scene') {
      this.persist()
      this.refreshScene()
      return
    }

    if (result.kind === 'chapter-complete') {
      this.handlers.onChapterComplete(result.chapter)
      if (result.rewards.length) {
        const inv = this.rewardInventory()
        for (const r of result.rewards) applyRewardToInventory(inv, r)
        this.rankPoints += 120
        const bundle = createChapterRewardBundle(
          result.chapter.id,
          result.chapter.title,
          result.rewards,
        )
        if (bundle) this.pendingRewards.push(bundle)
      }
      this.persist()
      if (result.campaignFinished) {
        this.handlers.onCampaignFinished()
        return
      }
      this.refreshScene()
      return
    }

    this.handlers.onCampaignFinished()
    this.persist()
  }

  canAdvance(): boolean {
    if (this.trials.has('full-strength') && this.mode === 'match' && !this.aiThinking && this.matchSceneWonBefore()) {
      return true
    }
    return !this.studying && this.campaign.canAdvance({
      aiThinking: this.aiThinking,
      mode: this.mode,
      scene: this.currentScene(),
      puzzleSolved: this.puzzleSolved(),
      calibrationSolved: this.calibrationSolved(),
      chessTurn: this.chess.turn(),
      playerColor: this.playerColor,
      isCheckmate: this.chess.isCheckmate(),
      isStalemate: this.chess.isStalemate(),
      isInsufficientMaterial: this.chess.isInsufficientMaterial(),
      isBareKingLockmate: this.isBareKingLockmate(),
      isDominanceSealedStalemate: this.isDominanceSealedStalemate(),
      rivalResigned: this.rivalHasResigned(),
    })
  }

  jumpToChapter(index: number) {
    if (!this.campaign.applyJumpToChapter(index)) return
    this.snapshots.clearPendingSnapshot()
    this.refreshScene()
  }

  jumpToScene(chapterIndex: number, sceneIndex: number) {
    if (!this.campaign.applyJumpToScene(chapterIndex, sceneIndex)) return
    this.snapshots.clearPendingSnapshot()
    this.refreshScene()
  }

  newGame() {
    this.cancelAiTimer()
    this.campaign.resetProgress()
    this.lastScreen = 'title'
    this.duelUnlockedOpponentIds = []
    this.unlockedDuelVariantIds = ['alexion-mentor']
    this.codexUnlocks = []
    this.titleUnlocks = []
    this.chronicleEchoes = []
    this.rankPoints = 0
    this.selectedPieceSkin = 'classic-royal'
    this.unlockedPieceSkins = ['classic-royal']
    this.tendencies = { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 }
    this.sceneTendencies = { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 }
    this.matchHistory = []
    this.rivalMemory = {}
    this.matchReliefStreak = 0
    this.rivalResignedFen = null
    this.fullStrengthSceneId = null
    this.boardAtFullStrength = false
    this.soundProofCache.clear()
    this.ladder = defaultLadderRating()
    this.lastRatingDelta = 0
    this.lastResolvedOutcomeKey = this.scoredOutcome = null
    this.studying = false
    this.lastTacticalPulse = null
    this.boardSelection = emptyBoardSelection()
    this.duels.clearLastSetup()
    this.pendingRewards = []
    this.snapshots.clearPendingSnapshot()
    this.sessionRecoveredNotice = false
    this.mode = 'idle'
    this.puzzleScene = null
    this.matchScene = null
    this.calibrationScene = null
    this.duelSession = null
    this.history = []
    this.sanLog = []
    this.sanQuality = []
    this.evalTrace = []
    this.lastAiMoveKey = null
    this.persist()
    this.refreshScene()
  }
}
