import { PLAYABLE_CHAPTERS } from '../data/chapters'
import { LOCKED_ROADMAP } from '../data/roadmap'
import { GameFlow } from './gameFlow'
import type { ChessUiPayload } from './gameFlow'
import { clearSave, hasSave } from './storage'
import type { Chapter, DuelRosterEntry, DuelVariant, Scene, PieceSkinId, RewardBundle } from '../types'
import { PIECE_SKIN_LABEL } from '../chess/skins'
import { paintTitleHonor, syncTitleHonorScale } from './ui/titleHonor'
import { AI_PROFILES } from '../chess/aiProfiles'
import { cameoSvg } from '../data/art/cameos'
import { escapeHtml } from './htmlEscape'
import { createRewardOverlayController } from './rewardOverlayController'
import { createConfirmDialogController } from './overlays/confirmDialogController'
import { createScreenController } from './screenController'
import { applyLabOverlayCaption, clearPhoneLessonMarkers, isPhoneLabNav, setTopBarInertForLab, syncLabOverlayCaption, syncPhoneDossierFolds, syncPhoneHitTarget, syncPhoneInlineHitTarget, syncPhonePuzzleLesson } from './labModal'
import { renderChapterProgressHtml } from './play/chapterProgress'
import { aiTraitBars, sceneTypeLabel, syncEvalBarScale } from './mainUiFormatters'
import { getShellMarkup } from './shellMarkup'
import { createSfxController } from './audio/sfx'
import { attachBackButton } from './backButton'
import { attachGlobalShortcuts } from './keyboard/globalShortcuts'
import { recordToday as recordStreakToday, readStreak } from './session/streak'
import { buildRivalFaces, rivalsBeaten } from './play/chapterRail'
import { pickDailyCalculus } from './session/dailyCalculus'
import { createPracticeKeeper } from './practice/practiceKeeper'
import { createAnnouncer } from './a11y/announcer'
import {
  CONFIRM_COPY,
  confirmCopyForLabExit,
  type LabExitDest,
  KEYBOARD_HELP_HTML,
  HUB_OPENED_HEADING,
  HUB_PENDING_HEADING,
  HUB_STAGES,
  PLATEAU_COPY,
  RIBBON_LABELS,
  STORAGE_FAILURE_MESSAGE,
  CAMPAIGN_FINISHED_COPY,
  MVP_FLAG_COPY,
} from '../data/strings'
import { syncTitleActionGroups } from './titleActions'
import { createMountPlayState, type MountDomRefs, type MountRuntime } from './mountContext'
import { applyChessUi as applyChessUiImpl, landedBeatMs } from './ui/applyChessUi'
import { renderScene as renderSceneUi } from './ui/renderScene'
import { openedJustNow, showRewardBundles as showRewardBundlesUi } from './ui/showRewardBundles'
import { renderDuelUi as renderDuelUiUi } from './ui/renderDuelUi'
import { buildHonorsHtml } from './ui/honors'
import { COMPACT_MEDIA_QUERY, createMobileBoardFitController, revealBoardIn } from './mobileBoardFit'
import {
  cycleAiSearchSurfacePreference,
  getAiSearchSurfacePreference,
} from '../chess/aiAsync'
import {
  cycleVisualQualityPreference,
  getVisualQualityPreference,
  refreshDocumentUiProfile,
} from './runtimeUiProfile'

const SFX_PREF_KEY = 'cok-sfx-enabled'
const MOVE_GUARD_PREF_KEY = 'cok-move-guard'
const MOTION_PREF_KEY = 'cok-reduce-motion'

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Preference toggles should still work for the current session when storage is unavailable.
  }
}

export function mountApp(app: HTMLDivElement) {
  app.innerHTML = getShellMarkup()
  const titleHonor = app.querySelector<HTMLElement>('#title-honor')
  paintTitleHonor(titleHonor)

  const shell = app.querySelector<HTMLElement>('#shell')!
  const topBar = app.querySelector<HTMLElement>('.top-bar')!
  const labOverlay = app.querySelector<HTMLDivElement>('#lab-overlay')!
  const playScreen = app.querySelector<HTMLElement>('#screen-play')!
  const screenTitle = app.querySelector('#screen-title')!
  const screenChapters = app.querySelector('#screen-chapters')!
  const screenDuel = app.querySelector('#screen-duel')!
  const boardPanel = app.querySelector<HTMLDivElement>('#board-panel')!
  const manuscriptPanel = app.querySelector<HTMLDivElement>('#manuscript-panel')!
  const boardStage = app.querySelector<HTMLDivElement>('#board-stage')!
  const btnResume = app.querySelector<HTMLButtonElement>('#btn-resume')!
  const btnNew = app.querySelector<HTMLButtonElement>('#btn-new')!
  const titleActionsSave = app.querySelector<HTMLDivElement>('#title-actions-save')!
  const titleActionsFresh = app.querySelector<HTMLDivElement>('#title-actions-fresh')!
  const btnEnterArchive = app.querySelector<HTMLButtonElement>('#btn-enter-archive')!
  const btnTitle = app.querySelector<HTMLButtonElement>('#btn-title')!
  const btnChapters = app.querySelector<HTMLButtonElement>('#btn-chapters')!
  const btnDuel = app.querySelector<HTMLButtonElement>('#btn-duel')!
  const btnChaptersBack = app.querySelector<HTMLButtonElement>('#btn-chapters-back')!
  const btnVestibule = app.querySelector<HTMLButtonElement>('#btn-vestibule')!
  const chapterList = app.querySelector<HTMLUListElement>('#chapter-list')!
  const chapterQuickActions = app.querySelector<HTMLDivElement>('#chapter-quick-actions')!
  const duelList = app.querySelector<HTMLDivElement>('#duel-list')!
  const duelPanel = app.querySelector<HTMLDivElement>('#duel-panel')!
  const btnNext = app.querySelector<HTMLButtonElement>('#btn-next')!
  const btnNextLabel = app.querySelector<HTMLSpanElement>('.btn-advance-label')!
  const btnNextHint = app.querySelector<HTMLSpanElement>('#btn-next-hint')!
  const btnSkipAhead = app.querySelector<HTMLButtonElement>('#btn-skip-ahead')!
  const btnUndo = app.querySelector<HTMLButtonElement>('#btn-undo')!
  const btnRunBack = app.querySelector<HTMLButtonElement>('#btn-run-back')!
  const btnReset = app.querySelector<HTMLButtonElement>('#btn-reset')!
  const btnHint = app.querySelector<HTMLButtonElement>('#btn-hint')!
  const narrativeBody = app.querySelector<HTMLDivElement>('#narrative-body')!
  const sceneTag = app.querySelector<HTMLParagraphElement>('#scene-tag')!
  const chapterRail = app.querySelector<HTMLDivElement>('#chapter-rail')!
  const sceneProgress = app.querySelector<HTMLSpanElement>('#scene-progress')!
  const boardStatus = app.querySelector<HTMLSpanElement>('#board-status')!
  const turnPulseEl = app.querySelector<HTMLSpanElement>('#turn-pulse')!
  const moveCounterEl = app.querySelector<HTMLSpanElement>('#move-counter')!
  const recoveryControls = app.querySelector<HTMLDivElement>('#recovery-controls')!
  const btnRecoveryDismiss = app.querySelector<HTMLButtonElement>('#btn-recovery-dismiss')!
  const aiPersonaEl = app.querySelector<HTMLParagraphElement>('#ai-persona')!
  const rivalFaceEl = app.querySelector<HTMLElement>('#rival-face')!
  const aiFlavorEl = app.querySelector<HTMLParagraphElement>('#ai-flavor')!
  const tacticalPulseEl = app.querySelector<HTMLParagraphElement>('#tactical-pulse')!
  const btnSfx = app.querySelector<HTMLButtonElement>('#btn-sfx')!
  const btnMoveGuard = app.querySelector<HTMLButtonElement>('#btn-move-guard')!
  const lessonNote = app.querySelector<HTMLParagraphElement>('#lesson-note')!
  const coachTipEl = app.querySelector<HTMLParagraphElement>('#coach-tip')!
  const mvpFlag = app.querySelector<HTMLParagraphElement>('#mvp-flag')!
  const titleRating = app.querySelector<HTMLParagraphElement>('#title-rating')!
  const dailyRibbon = app.querySelector<HTMLDivElement>('#daily-ribbon')!
  const announcer = createAnnouncer(app.querySelector<HTMLDivElement>('#live-announcer')!)
  const boardGuide = app.querySelector<HTMLParagraphElement>('#board-guide')!
  const moveLedger = app.querySelector<HTMLDivElement>('#move-ledger')!
  const calibrationRail = app.querySelector<HTMLDivElement>('#calibration-rail')!
  const calibrationTrack = app.querySelector<HTMLDivElement>('#calibration-track')!
  const labEraLabel = app.querySelector<HTMLSpanElement>('#lab-era-label')!
  const evalBarFill = app.querySelector<HTMLDivElement>('#eval-bar-fill')!
  const evalBarScore = app.querySelector<HTMLSpanElement>('#eval-bar-score')!
  const capturedTop = app.querySelector<HTMLDivElement>('#captured-top')!
  const capturedBot = app.querySelector<HTMLDivElement>('#captured-bot')!
  const evalBarWrap = app.querySelector<HTMLDivElement>('#eval-bar-wrap')!
  const rewardOverlay = app.querySelector<HTMLDivElement>('#reward-overlay')!
  const confirmOverlay = app.querySelector<HTMLDivElement>('#confirm-overlay')!
  const storageFailureBanner = app.querySelector<HTMLDivElement>('#storage-failure-banner')!
  const btnStorageBannerDismiss = app.querySelector<HTMLButtonElement>('#btn-storage-banner-dismiss')!
  const chapterProgressSlot = app.querySelector<HTMLDivElement>('#chapter-progress-slot')!
  const mobileBoardGuide = app.querySelector<HTMLParagraphElement>('#mobile-board-guide')!
  const btnTitleSfx = app.querySelector<HTMLButtonElement>('#btn-title-sfx')!
  const btnTitleMoveGuard = app.querySelector<HTMLButtonElement>('#btn-title-move-guard')!
  const btnTitleMotion = app.querySelector<HTMLButtonElement>('#btn-title-motion')!
  const btnTitleAiWorker = app.querySelector<HTMLButtonElement>('#btn-title-ai-worker')!
  const btnTitleVisual = app.querySelector<HTMLButtonElement>('#btn-title-visual')!
  const titleSkinField = app.querySelector<HTMLLabelElement>('#title-skin-field')!
  const titleSkinSelect = app.querySelector<HTMLSelectElement>('#title-skin')!
  const btnTitleKbdhelp = app.querySelector<HTMLButtonElement>('#btn-title-kbdhelp')!
  const titlePrivacyHits = [...app.querySelectorAll<HTMLElement>('.title-privacy__link')]
  const btnLabKbdhelp = app.querySelector<HTMLButtonElement>('#btn-lab-kbdhelp')!
  const liveAnnouncer = app.querySelector<HTMLDivElement>('#live-announcer')!
  const rewardInertRestore: HTMLElement[] = []
  const confirmInertRestore: HTMLElement[] = []
  const screenCtl = createScreenController({
    shell,
    screens: {
      title: screenTitle as HTMLElement,
      chapters: screenChapters as HTMLElement,
      duel: screenDuel as HTMLElement,
    },
    topBar,
    labOverlay,
    modalExempt: [rewardOverlay, confirmOverlay, liveAnnouncer],
  })
  const rewardOverlayCtl = createRewardOverlayController(rewardOverlay, {
    fallbackFocus: advanceFocusTarget,
    onOpenChange(open) {
      screenCtl.setShellBackdropInert(rewardInertRestore, open, [
        rewardOverlay,
        confirmOverlay,
        liveAnnouncer,
      ])
    },
  })
  const confirmDialogCtl = createConfirmDialogController(confirmOverlay, {
    onOpenChange(open) {
      screenCtl.setShellBackdropInert(confirmInertRestore, open, [confirmOverlay, liveAnnouncer])
    },
  })
  const mobileBoardFit = createMobileBoardFitController({
    playScreen,
    boardStage,
    labOverlay,
    syncLabNav: (open) => {
      setTopBarInertForLab(topBar, open)
      syncLabOverlayCaption(labEraLabel)
      syncPhonePuzzleLesson(narrativeBody)
    },
  })
  mobileBoardFit.attach()
  let storageFailureAnnounced = false
  function showStorageFailureBanner() {
    storageFailureBanner.classList.remove('hidden')
    if (!storageFailureAnnounced) {
      storageFailureAnnounced = true
      announcer.say(STORAGE_FAILURE_MESSAGE)
    }
  }
  const closeRewardOverlay = () => rewardOverlayCtl.close()
  /* The verdict sheet waits out a ~0.75 s landing beat. The beat can be
     skipped, never lost: every input that would act on the board or leave
     it opens the waiting sheet over this board at once and is consumed
     (revealPendingSheet), as Advance does. A new scene drops it. */
  const cancelPendingSheet = () => {
    window.clearTimeout(play.sheetTimer)
    play.sheetTimer = 0
    play.pendingSheet = null
  }
  /* Defensive only (unload, a route that skipped revealPendingSheet): the
     waiting sheet is kept, not run. openLab offers it again, and it opens
     only if the board still shows its own final position. */
  const leaveBoardOverlays = () => {
    window.clearTimeout(play.sheetTimer)
    play.sheetTimer = 0
    closeRewardOverlay()
  }
  const openRewardOverlay = (
    html: string,
    setup?: (root: HTMLDivElement) => void,
    cleanup?: () => void,
  ) => {
    rewardOverlayCtl.open(html, setup, cleanup)
  }

  let flowRef: GameFlow | null = null
  let currentSceneType: Scene['type'] | null = null
  let dialogueRevealDone = true
  let dialogueRevealTimer = 0
  const play = createMountPlayState()
  const mountDom: MountDomRefs = {
    app,
    playScreen,
    boardPanel,
    manuscriptPanel,
    boardStage,
    narrativeBody,
    sceneTag,
    chapterRail,
    sceneProgress,
    lessonNote,
    coachTipEl,
    btnReset,
    btnHint,
    btnNext,
    btnNextHint,
    btnSkipAhead,
    boardStatus,
    turnPulseEl,
    moveCounterEl,
    aiPersonaEl,
    rivalFaceEl,
    aiFlavorEl,
    tacticalPulseEl,
    boardGuide,
    mobileBoardGuide,
    recoveryControls,
    btnUndo,
    btnRunBack,
    moveLedger,
    calibrationRail,
    calibrationTrack,
    evalBarWrap,
    evalBarFill,
    evalBarScore,
    capturedTop,
    capturedBot,
    duelList,
    duelPanel,
    labEraLabel,
  }
  let pendingChapterPrompt: { completedTitle: string; nextTitle: string | null } | null = null
  let moveGuardEnabled = readPreference(MOVE_GUARD_PREF_KEY) === '1'
  let focusBeforeLab: HTMLElement | null = null
  const sfx = createSfxController({
    enabled: readPreference(SFX_PREF_KEY) !== '0',
  })
  const mountRuntime: MountRuntime = {
    dom: mountDom,
    play,
    getFlow: () => flowRef,
    sfx,
    announcer,
  }
  const unlockSfxFromUserGesture = (event: Event) => {
    if (!event.isTrusted) return
    if (sfx.enabled) sfx.unlock()
  }
  window.addEventListener('pointerdown', unlockSfxFromUserGesture, { once: true, capture: true })
  window.addEventListener('keydown', unlockSfxFromUserGesture, { once: true, capture: true })
  window.addEventListener('click', unlockSfxFromUserGesture, { once: true, capture: true })

  function focusWithoutScroll(el: HTMLElement | null | undefined) {
    if (!el) return
    try {
      el.focus({ preventScroll: true })
    } catch {
      el.focus()
    }
  }

  function syncPreferenceButtons() {
    const sfxLabel = sfx.enabled ? 'On' : 'Off'
    const guardLabel = moveGuardEnabled ? 'On' : 'Off'
    btnSfx.textContent = `Sound: ${sfxLabel}`
    btnSfx.setAttribute('aria-pressed', sfx.enabled ? 'true' : 'false')
    btnSfx.setAttribute('aria-label', sfx.enabled ? 'Sound on' : 'Sound off')
    btnMoveGuard.textContent = `Move Guard: ${guardLabel}`
    btnMoveGuard.setAttribute('aria-pressed', moveGuardEnabled ? 'true' : 'false')
    btnMoveGuard.setAttribute(
      'aria-label',
      moveGuardEnabled ? 'Move Guard on' : 'Move Guard off',
    )
    btnTitleSfx.textContent = `Sound: ${sfxLabel}`
    btnTitleSfx.setAttribute('aria-pressed', sfx.enabled ? 'true' : 'false')
    btnTitleMoveGuard.textContent = `Move Guard: ${guardLabel}`
    btnTitleMoveGuard.setAttribute('aria-pressed', moveGuardEnabled ? 'true' : 'false')
    const motionForced = readPreference(MOTION_PREF_KEY) === '1'
    btnTitleMotion.textContent = motionForced ? 'Motion: Reduced' : 'Motion: System'
    btnTitleMotion.setAttribute('aria-pressed', motionForced ? 'true' : 'false')
    const aiPref = getAiSearchSurfacePreference()
    const aiLabel = aiPref === 'worker' ? 'Worker' : aiPref === 'main' ? 'Main' : 'Auto'
    btnTitleAiWorker.textContent = `AI Thread: ${aiLabel}`
    btnTitleAiWorker.setAttribute('aria-pressed', aiPref === 'auto' ? 'false' : 'true')
    btnTitleAiWorker.setAttribute(
      'aria-label',
      aiPref === 'worker'
        ? 'AI search off main thread'
        : aiPref === 'main'
          ? 'AI search on main thread'
          : 'AI search auto',
    )
    const visualPref = getVisualQualityPreference()
    const visualLabel = visualPref === 'full' ? 'Full' : visualPref === 'lean' ? 'Lean' : 'Auto'
    btnTitleVisual.textContent = `Visual: ${visualLabel}`
    btnTitleVisual.setAttribute('aria-pressed', visualPref === 'auto' ? 'false' : 'true')
    btnTitleVisual.setAttribute(
      'aria-label',
      visualPref === 'full'
        ? 'Visual quality full'
        : visualPref === 'lean'
          ? 'Visual quality lean'
          : 'Visual quality auto',
    )
    syncPhoneHitTarget(btnTitleSfx, true)
    syncPhoneHitTarget(btnTitleMoveGuard, true)
    syncPhoneHitTarget(btnTitleMotion, true)
    syncPhoneHitTarget(btnTitleAiWorker, true)
    syncPhoneHitTarget(btnTitleVisual, true)
    for (const el of titlePrivacyHits) syncPhoneInlineHitTarget(el, true)
    syncPhoneTopNav()
    syncPhoneDossierFolds(app)
    syncPhoneTitleCtas()
    syncPhoneHitTarget(btnSkipAhead, !btnSkipAhead.classList.contains('hidden'))
    const matchTogglesOn = !app.querySelector('.instrument-toggles')?.classList.contains('hidden')
    syncPhoneHitTarget(btnSfx, matchTogglesOn)
    syncPhoneHitTarget(btnMoveGuard, matchTogglesOn)
    syncPhoneHitTarget(btnUndo, !btnUndo.hidden)
    syncPhoneHitTarget(btnRunBack, !btnRunBack.hidden)
    syncPhoneHitTarget(btnRecoveryDismiss, !recoveryControls.classList.contains('hidden'))
    for (const el of chapterQuickActions.querySelectorAll<HTMLElement>('.chapter-quick-actions__btn')) {
      syncPhoneHitTarget(el, !chapterQuickActions.classList.contains('hidden'))
    }
  }

  function syncPhoneTopNav() {
    if (isPhoneLabNav()) {
      topBar.style.height = '56px'
      topBar.style.minHeight = '56px'
    } else {
      topBar.style.height = ''
      topBar.style.minHeight = ''
    }
    syncPhoneHitTarget(btnTitle, true)
    syncPhoneHitTarget(btnChapters, true)
    syncPhoneHitTarget(btnDuel, true)
    syncPhoneHitTarget(btnChaptersBack, !btnChaptersBack.classList.contains('hidden'))
  }

  function applyMotionPreference() {
    const forced = readPreference(MOTION_PREF_KEY) === '1'
    document.documentElement.classList.toggle('force-reduced-motion', forced)
  }

  function syncTitleSkinSelect() {
    const skins = flowRef?.getUnlockedPieceSkins() ?? ['classic-royal']
    if (skins.length <= 1) {
      titleSkinField.classList.add('hidden')
      syncPhoneHitTarget(titleSkinSelect, false)
      return
    }
    titleSkinField.classList.remove('hidden')
    const selected = flowRef?.getSelectedPieceSkin() ?? 'classic-royal'
    titleSkinSelect.innerHTML = skins
      .map(
        (s) =>
          `<option value="${s}" ${s === selected ? 'selected' : ''}>${escapeHtml(PIECE_SKIN_LABEL[s])}</option>`,
      )
      .join('')
    syncPhoneHitTarget(titleSkinSelect, true)
  }

  /* ─── Chess UI updater ────────────────────────────────────────── */

  function applyChessUi(p: ChessUiPayload) {
    applyChessUiImpl(p, mountRuntime, {
      showRewardBundles,
      maybeShowPendingChapterPrompt,
      revealBoardScene,
      sheetBlocked: () => confirmDialogCtl.isOpen() || rewardOverlayCtl.isOpen(),
    })
  }

  /* ─── GameFlow setup ──────────────────────────────────────────── */

  const practice = createPracticeKeeper()
  const flow = new GameFlow(PLAYABLE_CHAPTERS, {
    onGameScored: (game) => practice.noteGame(game),
    onSceneChange(chapter, scene, sceneIndex) {
      cancelPendingSheet()
      flowRef = flow
      currentSceneType = scene.type
      renderScene(chapter, scene, sceneIndex)
      applyLabOverlayCaption(labEraLabel, `${chapter.title} · ${chapter.era}`, chapter.title)
    },
    onChessUpdate(p) {
      applyChessUi(p)
      updateAdvance(flow)
    },
    onChapterComplete(ch) {
      sceneTag.textContent = `${ch.title} — threshold crossed`
      sceneTag.style.fontSize = '0.7rem'
      const idx = PLAYABLE_CHAPTERS.findIndex((x) => x.id === ch.id)
      const next = idx >= 0 && idx < PLAYABLE_CHAPTERS.length - 1 ? PLAYABLE_CHAPTERS[idx + 1] : null
      pendingChapterPrompt = { completedTitle: ch.title, nextTitle: next?.title ?? null }
      window.setTimeout(() => maybeShowPendingChapterPrompt(), 0)
    },
    onCampaignFinished() {
      const pending = flow.consumePendingRewards()
      const C = CAMPAIGN_FINISHED_COPY
      const msg = flow.chapter9Complete
        ? C.ch9
        : flow.chapter8Complete
          ? C.ch8
          : flow.chapter7Complete
            ? C.ch7
            : flow.chapter6Complete
              ? C.ch6
              : flow.chapter5Complete
                ? C.ch5
                : flow.chapter4Complete
                  ? C.ch4
                  : flow.chapter3Complete
                    ? C.ch3
                    : flow.chapter2Complete
                      ? C.ch2
                      : flow.chapter1Complete === true
                        ? C.ch1
                        : C.other
      pendingChapterPrompt = { completedTitle: msg, nextTitle: null }
      closeLab()
      showTitle()
      if (pending.length) showRewardBundles(pending)
      maybeShowPendingChapterPrompt()
      syncMvpFlag()
    },
    onPersistFailure: () => showStorageFailureBanner(),
  })
  flowRef = flow

  function syncPhoneTitleCtas() {
    const saveVisible = !titleActionsSave.classList.contains('hidden')
    const freshVisible = !titleActionsFresh.classList.contains('hidden')
    syncPhoneHitTarget(btnResume, saveVisible)
    syncPhoneHitTarget(btnNew, saveVisible)
    syncPhoneHitTarget(btnEnterArchive, freshVisible)
  }

  function syncTitleButtons() {
    const saved = hasSave()
    syncTitleActionGroups(saved, {
      saveGroup: titleActionsSave,
      freshGroup: titleActionsFresh,
      resumeButton: btnResume,
      newButton: btnNew,
      enterButton: btnEnterArchive,
    })
    syncPhoneTitleCtas()
  }

  function syncMvpFlag() {
    const M = MVP_FLAG_COPY
    mvpFlag.textContent = flow.chapter9Complete ? M.c9
      : flow.chapter9ReflectionComplete ? M.c9r
      : flow.chapter8Complete ? M.c8
      : flow.chapter8ReflectionComplete ? M.c8r
      : flow.chapter7Complete ? M.c7
      : flow.chapter7ReflectionComplete ? M.c7r
      : flow.chapter6Complete ? M.c6
      : flow.chapter6ReflectionComplete ? M.c6r
      : flow.chapter5Complete ? M.c5
      : flow.chapter5ReflectionComplete ? M.c5r
      : flow.chapter4Complete ? M.c4
      : flow.chapter4ReflectionComplete ? M.c4r
      : flow.chapter3Complete ? M.c3
      : flow.chapter3ReflectionComplete ? M.c3r
      : flow.chapter2Complete ? M.c2
      : flow.chapter1Complete ? M.c1
      : ''
  }

  function syncTitleRating() {
    const ladder = flow.getLadderRating()
    if (ladder.rated <= 0) {
      titleRating.textContent = ''
      titleRating.classList.add('hidden')
      return
    }
    const peak = ladder.peak > ladder.rating ? ` · peak ${ladder.peak}` : ''
    titleRating.textContent = `Stratarch Rating ${ladder.rating}${peak}`
    titleRating.classList.remove('hidden')
  }

  /* ─── Session streak + Daily Calculus ribbon ─────────────────── */
  /* Recorded once per local day on app boot. The streak / daily pick
   * are stored in dedicated localStorage keys to keep them orthogonal
   * to the versioned SaveData and free of migrations. The daily pick
   * is only shown when the player has the chapter unlocked, so the
   * call-to-action never appears as a button that does nothing. */
  const streakBoot = recordStreakToday()

  /** The way into "Practice your mistakes", or '' while there is nothing to practice. */
  function practiceButtonHtml(): string {
    practice.notePast(flow.getMatchHistory())
    if (!practice.hasAny()) return ''
    const due = practice.due()
    const kept = practice.state.mistakes.length
    const line = due
      ? `${due} position${due === 1 ? '' : 's'} from your own games`
      : kept
        ? 'Nothing due today. Practice ahead?'
        : 'Positions from your own games'
    return `<button type="button" class="ghost daily-ribbon__cta" data-practice>
        <span class="daily-ribbon__label">Practice your mistakes</span>
        <span class="daily-ribbon__title">${line}</span>
        <span class="daily-ribbon__chapter">Find what you missed</span>
      </button>`
  }
  const chapterPractice = app.querySelector<HTMLDivElement>('#chapter-practice')!
  function syncChapterPractice() {
    chapterPractice.innerHTML = practiceButtonHtml()
    wirePractice(chapterPractice, syncChapterPractice)
  }
  function wirePractice(holder: HTMLElement, refresh: () => void) {
    holder.querySelector<HTMLButtonElement>('[data-practice]')?.addEventListener('click', async () => {
      try {
        const { openPractice } = await import('./practice/practiceScreen')
        if (rewardOverlayCtl.isOpen() || confirmDialogCtl.isOpen()) return
        openPractice({
          overlay: rewardOverlayCtl,
          keeper: practice,
          announcer,
          sfx,
          skin: flow.getSelectedPieceSkin(),
          moveGuard: moveGuardEnabled,
          onClose: () => {
            refresh()
            /* The button is gone once nothing is left to practice: any control beside it will do. */
            const back = () =>
              holder.querySelector<HTMLElement>('[data-practice]') ??
              [...(holder.closest('section')?.querySelectorAll('button') ?? [])].find((b) => !b.disabled && b.getClientRects().length > 0)
            queueMicrotask(() => queueMicrotask(() => back()?.focus({ preventScroll: true })))
          },
        })
      } catch {
        announcer.say('Practice needs one visit online before it works offline.')
        holder.querySelector('[data-practice] .daily-ribbon__chapter')!.textContent = 'Go online once to load practice'
      }
    })
  }
  function syncDailyRibbon() {
    const streak = readStreak()
    const dailyRaw = pickDailyCalculus(PLAYABLE_CHAPTERS)
    const daily =
      dailyRaw && dailyRaw.chapterIndex <= flow.highestUnlockedChapter ? dailyRaw : null
    const persistNote =
      streakBoot.persistOk === false
        ? `<span class="daily-ribbon__warn" role="status">Streak could not be saved in this browser (private mode or storage full).</span>`
        : ''
    const streakBadge =
      streak.count > 1
        ? `<span class="daily-ribbon__streak"><strong>${streak.count}</strong> ${RIBBON_LABELS.dayStreakSuffix}</span>${persistNote}`
        : streak.count === 1
          ? `<span class="daily-ribbon__streak"><strong>${RIBBON_LABELS.newStreak}</strong></span>${persistNote}`
          : persistNote
    const dailyBlock = daily
      ? `<button type="button" class="ghost daily-ribbon__cta" id="btn-daily-calculus"
            aria-label="Play Daily Calculus: ${escapeHtml(daily.title)}">
            <span class="daily-ribbon__label">${RIBBON_LABELS.dailyCalculus}</span>
            <span class="daily-ribbon__title">${escapeHtml(daily.title)}</span>
            <span class="daily-ribbon__chapter">${escapeHtml(daily.chapterTitle)} · ${escapeHtml(daily.dayKey)}</span>
          </button>`
      : ''
    const practiceBlock = practiceButtonHtml()
    if (!streakBadge && !dailyBlock && !practiceBlock) {
      dailyRibbon.classList.add('hidden')
      dailyRibbon.innerHTML = ''
      return
    }
    dailyRibbon.innerHTML = `${streakBadge}${dailyBlock}${practiceBlock}`
    wirePractice(dailyRibbon, syncDailyRibbon)
    dailyRibbon.classList.remove('hidden')
    if (daily) {
      dailyRibbon.querySelector<HTMLButtonElement>('#btn-daily-calculus')?.addEventListener('click', async () => {
        const mustConfirm = flow.hasRecoverableSession() || flow.hasUnsavedPassageProgress()
        if (mustConfirm) {
          const ok = await confirmDialogCtl.open(CONFIRM_COPY.dailyCalculus)
          if (!ok) return
        }
        flow.jumpToScene(daily.chapterIndex, daily.sceneIndex)
        openLab()
      })
    }
  }

  /** Opens a verdict sheet still waiting out the landing beat, over the board
   *  it belongs to. True when the caller's input is spent on that (the sheet
   *  opened, or waits for an open dialog to close). */
  function revealPendingSheet(): boolean {
    return play.pendingSheet?.() === true
  }

  function openLab() {
    leaveBoardOverlays()
    flow.setLastScreen('play')
    focusBeforeLab = document.activeElement instanceof HTMLElement ? document.activeElement : null
    screenCtl.setLabOpen(true)
    setNavActive(null)
    shell.classList.add('shell--lab')
    labOverlay.classList.add('lab-overlay--active')
    labOverlay.setAttribute('aria-hidden', 'false')
    labOverlay.setAttribute('role', 'dialog')
    labOverlay.setAttribute('aria-modal', 'true')
    labOverlay.setAttribute('aria-label', 'Archive simulation')
    const chessRoot = app.querySelector<HTMLDivElement>('#chess-root')!
    if (!flow.board) flow.mountBoard(chessRoot)
    renderActiveDuelLabBrief()
    flow.board?.setMoveGuard(moveGuardEnabled)
    syncTitleButtons()
    /* A passage opens on its text: Enter reads on, arrows scroll. On "Chapters" it would leave (KS9). */
    focusPassage()
    mobileBoardFit.apply()
    /* Defensive: a sheet kept by leaveBoardOverlays opens only over its own
       final position; on any other board it drops itself. */
    play.pendingSheet?.()
  }

  function closeLab() {
    leaveBoardOverlays()
    screenCtl.setLabOpen(false)
    labOverlay.classList.remove('lab-overlay--active')
    labOverlay.setAttribute('aria-hidden', 'true')
    labOverlay.removeAttribute('aria-modal')
    labOverlay.removeAttribute('role')
    labOverlay.removeAttribute('aria-label')
    shell.classList.remove('shell--lab')
    flow.stopDuel()
    flow.setLastScreen('chapters')
    mobileBoardFit.apply()
  }

  /**
   * Returns a boolean immediately when no dialog is needed so top-nav / vestibule
   * stay synchronous. Only returns a Promise when a confirm dialog is open.
   */
  function confirmLeaveLabIfNeeded(dest: LabExitDest): boolean | Promise<boolean> {
    const labOpen = labOverlay.classList.contains('lab-overlay--active')
    if (!labOpen) return true
    const mustConfirm =
      flow.isInDuelMode() || flow.hasUnsavedPassageProgress() || flow.hasRecoverableSession()
    if (!mustConfirm) return true
    return confirmDialogCtl.open(confirmCopyForLabExit(dest, flow.isInDuelMode()))
  }

  function closeLabIfActive(dest: LabExitDest): boolean | Promise<boolean> {
    if (!labOverlay.classList.contains('lab-overlay--active')) return true
    if (revealPendingSheet()) return false
    const ok = confirmLeaveLabIfNeeded(dest)
    if (ok === false) return false
    if (ok === true) {
      closeLab()
      return true
    }
    return ok.then((confirmed) => {
      /* A verdict that landed while the confirm was open is shown first. */
      if (!confirmed || revealPendingSheet()) return false
      closeLab()
      return true
    })
  }

  function afterLeaveLab(next: () => void, dest: LabExitDest = 'chapters'): void {
    const result = closeLabIfActive(dest)
    if (typeof result === 'boolean') {
      if (result) next()
      return
    }
    void result.then((ok) => {
      if (ok) next()
    })
  }

  function setNavActive(active: 'title' | 'chapters' | 'duel' | null) {
    const nav = [
      { key: 'title' as const, el: btnTitle },
      { key: 'chapters' as const, el: btnChapters },
      { key: 'duel' as const, el: btnDuel },
    ]
    for (const item of nav) {
      const on = active === item.key
      item.el.classList.toggle('ghost--nav-active', on)
      if (on) item.el.setAttribute('aria-current', 'page')
      else item.el.removeAttribute('aria-current')
    }
  }

  function focusTitleEntry() {
    if (
      focusBeforeLab &&
      document.contains(focusBeforeLab) &&
      !focusBeforeLab.closest('[aria-hidden="true"], .hidden')
    ) {
      focusWithoutScroll(focusBeforeLab)
      focusBeforeLab = null
      return
    }
    focusBeforeLab = null
    if (!btnResume.disabled) focusWithoutScroll(btnResume)
    else focusWithoutScroll(btnEnterArchive)
  }

  function showTitle() {
    leaveBoardOverlays()
    if (hasSave()) flow.setLastScreen('title')
    screenCtl.setLabOpen(false)
    labOverlay.classList.remove('lab-overlay--active')
    labOverlay.setAttribute('aria-hidden', 'true')
    labOverlay.removeAttribute('aria-modal')
    labOverlay.removeAttribute('role')
    labOverlay.removeAttribute('aria-label')
    shell.classList.remove('shell--lab')
    screenCtl.setTopLevelScreen('title')
    setNavActive('title')
    syncTitleButtons()
    syncMvpFlag()
    syncTitleRating()
    syncDailyRibbon()
    syncTitleSkinSelect()
    syncPreferenceButtons()
    focusTitleEntry()
  }

  /** Open a chapter from its start; asks first when that would replace a session in progress. */
  async function enterChapter(index: number) {
    if (index < 0) return
    if (flow.hasRecoverableSession() || flow.hasUnsavedPassageProgress()) {
      if (!(await confirmDialogCtl.open(CONFIRM_COPY.replaceRecoveredSession))) return
    }
    flow.jumpToChapter(index)
    openLab()
  }

  function showChapters() {
    leaveBoardOverlays()
    screenCtl.setLabOpen(false)
    flow.setLastScreen('chapters')
    screenCtl.setTopLevelScreen('chapters')
    setNavActive('chapters')
    btnChaptersBack.classList.remove('hidden')
    btnChaptersBack.textContent = '← Return to title'
    syncPhoneTopNav()
    chapterProgressSlot.innerHTML =
      renderChapterProgressHtml(flow.highestUnlockedChapter) +
      buildHonorsHtml(flow.getUnlockedTitles(), flow.getArchiveNotes())
    syncPhoneDossierFolds(chapterProgressSlot)
    syncChapterPractice()
    chapterList.innerHTML = ''

    const plateau = flow.chapter9Complete
    /* Which chapter waits: opened (sealed predecessor, not begun) or pending (reflection read, rehearsal owed). */
    const waiting = HUB_STAGES.filter(
      ({ chapter: n }) => !flow[`chapter${n}Complete`] && (n === 3 || flow[`chapter${(n - 1) as 3 | 4 | 5 | 6 | 7 | 8}Complete`]),
    ).reverse()
    const opened = waiting.filter((stage) => 'opened' in stage && !flow[`chapter${stage.chapter}ReflectionComplete`])
    const pending = waiting.find((stage) => flow[`chapter${stage.chapter}ReflectionComplete`])
    const recoverable = flow.hasRecoverableSession()
    const dailyRaw = pickDailyCalculus(PLAYABLE_CHAPTERS)
    const daily =
      dailyRaw && dailyRaw.chapterIndex <= flow.highestUnlockedChapter ? dailyRaw : null
    const hub = plateau
      ? PLATEAU_COPY
      : opened[0]
        ? { heading: HUB_OPENED_HEADING, lede: 'opened' in opened[0] ? opened[0].opened : '' }
        : pending
          ? { heading: HUB_PENDING_HEADING, lede: pending.pending }
          : null

    if (hub || recoverable) {
      const resumeBtn = recoverable
        ? `<button type="button" class="primary chapter-quick-actions__btn" id="btn-resume-recovered">
            ${escapeHtml(PLATEAU_COPY.resumeCta)}
          </button>`
        : ''
      const enterBtns = opened
        .map((stage) =>
          'btn' in stage
            ? `<button type="button" class="primary chapter-quick-actions__btn" id="btn-plateau-${stage.btn}" data-chapter="ch${stage.chapter}">
                ${escapeHtml(stage.enterCta)}
              </button>`
            : '',
        )
        .join('')
      const plateauBlock = hub
        ? `<div class="plateau-hub" role="region" aria-label="${escapeHtml(hub.heading)}">
            <p class="plateau-hub__eyebrow">${escapeHtml(hub.heading)}</p>
            <p class="plateau-hub__lede">${escapeHtml(hub.lede)}</p>
            <div class="plateau-hub__actions">
              ${enterBtns}
              ${daily
                ? `<button type="button" class="secondary chapter-quick-actions__btn" id="btn-plateau-daily"
                    aria-label="${escapeHtml(PLATEAU_COPY.dailyCta)}: ${escapeHtml(daily.title)}">
                    ${escapeHtml(PLATEAU_COPY.dailyCta)}
                    <span class="plateau-hub__meta">${escapeHtml(daily.title)}</span>
                  </button>`
                : ''}
              <button type="button" class="secondary chapter-quick-actions__btn" id="btn-plateau-duel">
                ${escapeHtml(PLATEAU_COPY.duelCta)}
              </button>
            </div>
          </div>`
        : ''
      chapterQuickActions.innerHTML = `${resumeBtn}${plateauBlock}`
      chapterQuickActions.classList.remove('hidden')
      for (const el of chapterQuickActions.querySelectorAll<HTMLElement>('.chapter-quick-actions__btn')) {
        syncPhoneHitTarget(el, true)
      }
      chapterQuickActions.querySelector<HTMLButtonElement>('#btn-resume-recovered')?.addEventListener('click', () => {
        const ok = flow.resumeRecoverableSession()
        if (ok) {
          openLab()
          updateAdvance(flow)
        }
      })
      chapterQuickActions.querySelector<HTMLButtonElement>('#btn-plateau-daily')?.addEventListener('click', async () => {
        if (!daily) return
        const mustConfirm = flow.hasRecoverableSession() || flow.hasUnsavedPassageProgress()
        if (mustConfirm) {
          const ok = await confirmDialogCtl.open(CONFIRM_COPY.dailyCalculus)
          if (!ok) return
        }
        flow.jumpToScene(daily.chapterIndex, daily.sceneIndex)
        openLab()
      })
      chapterQuickActions.querySelector<HTMLButtonElement>('#btn-plateau-duel')?.addEventListener('click', () => {
        showDuel()
      })
      for (const btn of chapterQuickActions.querySelectorAll<HTMLButtonElement>('[data-chapter]')) {
        btn.addEventListener('click', () => {
          void enterChapter(PLAYABLE_CHAPTERS.findIndex((chapter) => chapter.id === btn.dataset.chapter))
        })
      }
    } else {
      chapterQuickActions.classList.add('hidden')
      chapterQuickActions.innerHTML = ''
    }

    PLAYABLE_CHAPTERS.forEach((ch, i) => {
      const locked = i > flow.highestUnlockedChapter
      const beaten = rivalsBeaten(ch, flow.completedSceneIds)
      const li = document.createElement('li')
      li.className = `chapter-row ${locked ? 'chapter-row--locked' : ''}`
      li.dataset.chapter = ch.id
      li.innerHTML = locked
        ? `<div class="chapter-locked">
            <span class="ch-idx" style="font-size:0.7rem">${escapeHtml(ch.title)}</span>
            <span class="ch-name">${escapeHtml(ch.subtitle)}</span>
            <span class="ch-era">${escapeHtml(ch.era)}</span>
            ${buildRivalFaces(ch, flow.completedSceneIds)}
            <span class="lock-badge" style="font-size:0.7rem">Locked</span>
          </div>`
        : `<button type="button" class="chapter-btn" data-idx="${i}" aria-label="${i === flow.chapterIndex && flow.sceneIndex > 0 ? 'Resume' : 'Enter'} ${escapeHtml(ch.title)}: ${escapeHtml(ch.subtitle)}${beaten && `, ${beaten}`}">
            <span class="chapter-btn__main">
              <span class="ch-idx" style="font-size:0.7rem">${escapeHtml(ch.title)}</span>
              <span class="ch-name">${escapeHtml(ch.subtitle)}</span>
              <span class="ch-era">${escapeHtml(ch.era)}</span>
            </span>
            <span class="chapter-btn__state" style="font-size:0.7rem">${i === flow.chapterIndex && flow.sceneIndex > 0 ? 'Resume' : i === flow.chapterIndex ? 'Current' : 'Open'}</span>
            <span class="chapter-btn__arrow" aria-hidden="true">→</span>
            ${buildRivalFaces(ch, flow.completedSceneIds)}
          </button>`
      if (!locked) {
        li.querySelector('button')?.addEventListener('click', () => {
          if (i === flow.chapterIndex) openLab()
          else void enterChapter(i)
        })
      }
      chapterList.appendChild(li)
    })

    LOCKED_ROADMAP.forEach((row) => {
      const li = document.createElement('li')
      li.className = 'chapter-row chapter-row--locked'
      li.innerHTML = `<div class="chapter-locked">
        <span class="ch-idx">${escapeHtml(row.listTitle)}</span>
        <span class="ch-name">${escapeHtml(row.subtitle)}</span>
        <span class="ch-era">${escapeHtml(row.era)}</span>
        <span class="roadmap-teaser">${escapeHtml(row.teaser)}</span>
        <span class="lock-badge">Future archive</span>
      </div>`
      chapterList.appendChild(li)
    })
    hangPlaces()
    focusWithoutScroll(btnChaptersBack)
  }

  function showRewardBundles(bundles: RewardBundle[]) {
    showRewardBundlesUi(bundles, flow, play.latestResolvedForRecap, sfx, announcer, {
      openRewardOverlay,
      closeRewardOverlay,
      openLab,
      updateAdvance,
      maybeShowPendingChapterPrompt,
      clearLatestRecap: () => {
        play.latestResolvedForRecap = null
      },
      advanceScene: () => {
        if (pendingChapterPrompt || rewardOverlayCtl.isOpen()) return
        if (flow.isInDuelMode?.() || !flow.canAdvance()) return
        advanceOrReveal()
      },
      openReview: async (onBack, onStudy) => {
        const sheet = rewardOverlay.firstElementChild
        try {
          const { openReview } = await import('./practice/reviewScreen')
          const game = flow.reviewGame()
          if (!game || rewardOverlay.firstElementChild !== sheet) return
          const shown = openReview({
            overlay: rewardOverlayCtl,
            keeper: practice,
            announcer,
            sfx,
            skin: flow.getSelectedPieceSkin(),
            game,
            chapter: playScreen.dataset.chapter,
            onBack,
            onStudy,
          })
          if (!shown) throw new Error('unreadable game')
        } catch {
          const button = rewardOverlay.querySelector('#btn-reward-review')
          if (button) button.textContent = 'The review could not be loaded'
          announcer.say('The review could not be loaded. It needs one visit online before it works offline.')
        }
      },
    })
  }

  function maybeShowPendingChapterPrompt() {
    if (!pendingChapterPrompt || rewardOverlayCtl.isOpen()) return
    const pending = pendingChapterPrompt
    const body = pending.nextTitle
      ? `<p class="chapters-lede">You sealed <strong>${escapeHtml(pending.completedTitle)}</strong>. Advance to <strong>${escapeHtml(pending.nextTitle)}</strong>, or return to the main menu.</p>
         <div class="echo-controls">
           <button type="button" class="primary" id="btn-chapter-advance">Advance To Next Chapter</button>
           <button type="button" class="ghost" id="btn-chapter-menu">Main Menu</button>
         </div>`
      : `<p class="chapters-lede"><strong>${escapeHtml(pending.completedTitle)}</strong></p>
         <div class="echo-controls">
           <button type="button" class="primary" id="btn-chapter-menu">Main Menu</button>
         </div>`
    openRewardOverlay(
      `<div class="reward-sheet">
         <div class="reward-hero">
           <span class="reward-hero__sigil" aria-hidden="true">✦</span>
           <div>
             <p class="section-heading">Chapter Threshold Crossed</p>
             <p class="reward-hero__copy">A new seal has been added to the chronicle.</p>
           </div>
         </div>
         ${body}
       </div>`,
      (root) => {
        const early = openedJustNow()
        root.querySelector<HTMLButtonElement>('#btn-chapter-advance')?.addEventListener('click', () => {
          if (early()) return
          pendingChapterPrompt = null
          closeRewardOverlay()
          openLab()
          updateAdvance(flow)
        })
        root.querySelector<HTMLButtonElement>('#btn-chapter-menu')?.addEventListener('click', () => {
          if (early()) return
          pendingChapterPrompt = null
          closeRewardOverlay()
          closeLab()
          showTitle()
        })
      },
    )
  }

  function renderDuelUi() {
    renderDuelUiUi({
      flow,
      duelList,
      duelPanel,
      rewardOverlayCtl,
      closeRewardOverlay,
      openRewardOverlay,
      openLab,
      updateAdvance,
      confirmReplaceSession: (copy) => confirmDialogCtl.open(copy),
      renderDuelLabBrief,
    })
  }

  function showDuel() {
    leaveBoardOverlays()
    screenCtl.setLabOpen(false)
    flow.setLastScreen('chapters')
    screenCtl.setTopLevelScreen('duel')
    setNavActive('duel')
    renderDuelUi()
    focusWithoutScroll(duelList.querySelector<HTMLButtonElement>('.duel-row'))
  }

  function setBoardVisible(on: boolean) {
    boardPanel.classList.toggle('instrument-column--hidden', !on)
  }

  function renderActiveDuelLabBrief() {
    const active = flow.getActiveDuelBrief()
    if (!active) return
    renderDuelLabBrief(active.rival, active.variant, active.playerColor, active.difficulty)
    updateAdvance(flow)
  }

  function renderDuelLabBrief(
    rival: DuelRosterEntry,
    variant: DuelVariant,
    playerColor: 'w' | 'b',
    difficulty: 'novice' | 'balanced' | 'relentless',
  ) {
    const colorLabel = playerColor === 'w' ? 'White' : 'Black'
    const difficultyLabel =
      difficulty === 'novice'
        ? 'Novice'
        : difficulty === 'relentless'
          ? 'Relentless'
          : 'Balanced'
    const variantProfile = AI_PROFILES[variant.profileId]
    currentSceneType = null
    play.lastAdvanceSig = ''
    play.advanceWasReady = false
    play.lastLedgerKey = ''
    play.lastCalKey = ''
    play.lastCapturedFen = ''
    play.lastEvalScore = Number.NaN
    play.announcedOutcomeKey = ''
  play.recapShownForKey = ''

    const chapterLabel = app.querySelector<HTMLElement>('#play-chapter-label')!
    chapterLabel.textContent = `Duel Archive · ${rival.era}`
    chapterLabel.style.fontSize = '0.7rem'
    app.querySelector('#play-chapter-title')!.textContent = rival.opponentName
    app.querySelector('#play-chapter-sub')!.textContent = variant.label
    app.querySelector('#play-philosophy')!.textContent = rival.quote
    for (const el of app.querySelectorAll('#play-chapter-label, #play-philosophy')) el.classList.remove('hidden')
    playScreen.classList.add('screen-play--slim')
    applyLabOverlayCaption(labEraLabel, `Duel Archive · ${rival.era}`, 'Duel Archive')
    playScreen.setAttribute('data-theme', 'theme-ancient')
    /* The rival brings the board of their own chapter. */
    playScreen.dataset.chapter =
      PLAYABLE_CHAPTERS.find((c) => c.scenes.some((s) => s.type === 'match' && s.opponentName === rival.opponentName))?.id ?? 'ch1'
    playScreen.classList.add('screen-play--board-scene')
    document.getElementById('play-atelier')?.classList.toggle('play-atelier--solo', false)
    sceneProgress.textContent = `Duel · ${colorLabel}`
    sceneProgress.style.fontSize = '0.7rem'
    sceneTag.textContent = `${variant.label} duel`
    sceneTag.style.fontSize = '0.7rem'

    narrativeBody.classList.remove('narrative-body--dialogue', 'narrative-body--interlude', 'narrative-body--no-fade')
    narrativeBody.scrollTop = 0
    clearPhoneLessonMarkers(narrativeBody)
    syncPhonePuzzleLesson(narrativeBody)
    app.querySelector('.play-crawl')?.classList.remove('hidden')
    delete btnSkipAhead.dataset.target
    btnSkipAhead.classList.add('hidden')
    syncPhoneHitTarget(btnSkipAhead, false)
    chapterRail.classList.add('hidden')
    chapterRail.innerHTML = ''
    manuscriptPanel.classList.remove('manuscript-panel--with-rail')
    /* A duel is a full rated game vs a rival, same as a campaign match —
       show the engine-truthful eval bar and captured material so the
       learning feedback is consistent across both. */
    play.showEvalBar = true
    evalBarWrap.classList.remove('hidden')
    syncEvalBarScale(evalBarWrap, evalBarScore, true)
    capturedTop.classList.remove('hidden')
    capturedBot.classList.remove('hidden')
    capturedTop.innerHTML = ''
    capturedBot.innerHTML = ''
    calibrationRail.classList.add('hidden')
    moveLedger.innerHTML = ''
    boardStage.classList.remove('board-stage--victory', 'board-stage--loss')
    setBoardVisible(true)
    play.pendingBoardReveal = true
    btnReset.disabled = false
    btnNext.disabled = true
    btnNext.classList.remove('primary--ready')
    btnNext.classList.add('hidden')
    btnNextHint.textContent = ''
    lessonNote.textContent = 'Duel results are recorded in the archive and shape future rival memory.'

    narrativeBody.innerHTML = `
      <div class="match-card">
        <div class="match-card__top">
          ${cameoSvg(rival.opponentId)}
          <div class="match-card__header">
            <span class="match-card__vs">Duel</span>
            <strong class="match-card__name">${escapeHtml(rival.opponentName)}</strong>
          </div>
          <div class="match-card__meta">
            <span>${escapeHtml(difficultyLabel)}</span>
            <span>${escapeHtml(colorLabel)} pieces</span>
          </div>
        </div>
        <p class="opponent-note dossier-quote">"${escapeHtml(rival.quote)}"</p>
        <p class="opponent-note">${escapeHtml(variant.bio)}</p>
        ${variantProfile ? aiTraitBars(variantProfile) : ''}
        <p class="match-mandate">No move cap. Play until checkmate, a resignation, or a true dead draw.</p>
        <div class="reward-card">
          <h4>Counter-Prep Briefing</h4>
          <ul>
            <li><strong>Strengths:</strong> ${escapeHtml(rival.strengths)}</li>
            <li><strong>Weaknesses:</strong> ${escapeHtml(rival.weaknesses)}</li>
            <li><strong>Style:</strong> ${rival.styleTags.map((tag) => escapeHtml(tag)).join(' · ')}</li>
          </ul>
        </div>
      </div>`
    window.requestAnimationFrame(syncNarrativeFade)
    revealBoardScene()
  }

  /* ─── renderScene ─────────────────────────────────────────────── */
  function renderScene(chapter: Chapter, scene: Scene, sceneIndex: number) {
    renderSceneUi(chapter, scene, sceneIndex, mountDom, play, flow, {
      setBoardVisible,
      updateAdvance,
      syncNarrativeFade,
      revealBoardScene,
    })
    hangPlaces()
    scheduleDialogueReveal(scene)
  }

  /** Pictures of the places, after the screen itself is up. Offline before the first visit is over: none. */
  function hangPlaces() {
    void import('./ui/places').then((m) => m.hangPlaces(app), () => {})
  }

  function clearDialogueRevealTimer() {
    if (!dialogueRevealTimer) return
    window.clearTimeout(dialogueRevealTimer)
    dialogueRevealTimer = 0
  }

  function prefersInstantDialogue(): boolean {
    const html = document.documentElement
    return (
      html.classList.contains('perf-lean') || reducedMotion()
    )
  }

  function msFromStyle(value: string): number {
    const n = Number(value.trim().replace(/ms$/i, ''))
    return Number.isFinite(n) ? n : 0
  }

  function currentDialogueRevealMs(): number {
    let longest = 0
    for (const line of [...narrativeBody.querySelectorAll<HTMLElement>('.line')]) {
      const authoredDuration = Number(line.dataset.spokenDurationMs)
      if (Number.isFinite(authoredDuration) && authoredDuration > 0) {
        longest = Math.max(longest, authoredDuration)
        continue
      }
      const lineDelay = msFromStyle(line.style.getPropertyValue('--line-delay'))
      const charCount = line.querySelectorAll('.spoken-char').length
      if (charCount <= 0) continue
      longest = Math.max(longest, lineDelay + Math.max(0, charCount - 1) * 6 + 220)
    }
    return Math.min(6000, Math.max(0, longest))
  }

  function scheduleDialogueReveal(scene: Scene) {
    clearDialogueRevealTimer()
    narrativeBody.classList.remove('narrative-body--revealed')
    const hasAnimatedText = scene.type === 'dialogue' && narrativeBody.querySelector('.spoken-char') !== null
    dialogueRevealDone = !hasAnimatedText || prefersInstantDialogue()
    narrativeBody.classList.toggle('narrative-body--revealed', dialogueRevealDone)
    if (!dialogueRevealDone) {
      dialogueRevealTimer = window.setTimeout(() => {
        dialogueRevealTimer = 0
        revealDialogueNow(false)
      }, currentDialogueRevealMs())
    }
    updateAdvance(flow)
  }

  function revealDialogueNow(announce = true) {
    clearDialogueRevealTimer()
    dialogueRevealDone = true
    narrativeBody.classList.add('narrative-body--revealed')
    for (const el of [...narrativeBody.querySelectorAll<HTMLElement>('.spoken-char, .line--stagger')]) {
      el.style.animation = 'none'
      el.style.opacity = '1'
      el.style.transform = 'none'
    }
    updateAdvance(flow)
    if (announce) announcer.say('Passage fully revealed. Advance when ready.')
  }

  /* A double tap must not skip the passage the first tap opened (BI-2): ignore
     Advance for a moment after it changed the scene or revealed its text.
     performance.now() is monotonic: a wall-clock step back must not lock Advance. */
  let advanceAt = -1e9
  /* Advance keeps focus; when the new scene disables it (a proof to make), the
     scene heading takes focus instead of <body> (KS9-1). */
  function playHeading() {
    const h = app.querySelector<HTMLElement>('#play-chapter-title')
    h?.setAttribute('tabindex', '-1')
    return h
  }
  /** The heading, or (landscape phones hide it) the board the passage is about. */
  function focusHeading() {
    playHeading()?.focus({ preventScroll: true })
    if (document.activeElement === document.body) focusBoard()
  }
  function focusPassage() {
    if (isNarrativeScene()) focusWithoutScroll(narrativeBody)
    else {
      ;(document.activeElement as HTMLElement | null)?.blur()
      focusHeading()
    }
  }
  function advanceFocusTarget() {
    if (!btnNext.disabled && !btnNext.closest('.hidden')) return btnNext
    return playHeading()
  }
  function advanceOrReveal() {
    const now = performance.now()
    if (!flow.canAdvance() || now - advanceAt < 400) return
    advanceAt = now
    /* The recap is owed: Advance during the landing beat opens it now, never skips it. */
    if (revealPendingSheet()) return
    if (currentSceneType === 'dialogue' && !dialogueRevealDone) {
      revealDialogueNow()
      return
    }
    if (unreadBelow()) {
      /* A page less two lines, so the reader keeps their place. */
      const page = Math.max(48, narrativeBody.clientHeight - 56)
      narrativeBody.scrollBy({ top: page, behavior: reducedMotion() ? 'auto' : 'smooth' })
      return
    }
    sfx.playEventSfx('advance')
    const had = document.activeElement === btnNext
    /* Phones hide the text panel on a board scene: focus must not go with it. */
    const hadText = document.activeElement === narrativeBody
    flow.advanceScene()
    updateAdvance(flow)
    if (hadText) focusPassage()
    if (had && (btnNext.disabled || document.activeElement !== btnNext)) {
      const target = advanceFocusTarget()
      if (target === btnNext) btnNext.focus({ preventScroll: true })
      else focusHeading()
    }
  }

  function revealBoardScene() {
    window.requestAnimationFrame(() => {
      const brass = boardStage.querySelector<HTMLElement>('.board-brass') ?? boardStage
      /* Compact: size the marble first, then reveal the marble itself (not the
         stage, whose captured rows outgrew landscape bands). On desktop the
         ledger stands beside the board; narrower ones stack it below, and there
         its end is brought to the fold (the Hint row sits just below it). The rival
         dossier stays under the lab bar while the board still fits: always on
         phones, and on desktop in a relief game, so a rematch-relief handicap
         is seen (elsewhere the ledger-end reveal is kept as it was). */
      const relief = aiPersonaEl.classList.contains('ai-persona--relief')
      if (!window.matchMedia?.(COMPACT_MEDIA_QUERY).matches) {
        playScreen.scrollTop = 0
        const stacked = moveLedger.getBoundingClientRect().left < brass.getBoundingClientRect().right
        revealBoardIn(playScreen, brass, relief ? aiPersonaEl : null, stacked ? moveLedger : undefined)
        window.requestAnimationFrame(() => mobileBoardFit.apply())
        return
      }
      /* Trial coach-up: Hint/Take back and the tip lifted under the board must
         fit too; in a relief game the dossier (the surfaced handicap) outranks
         the tip, so only the tools row must. */
      const foot =
        coachTipEl.parentElement !== boardStage
          ? brass
          : relief
            ? (coachTipEl.previousElementSibling as HTMLElement)
            : coachTipEl
      mobileBoardFit.apply(() => revealBoardIn(playScreen, brass, aiPersonaEl, undefined, foot))
    })
  }

  function nextSceneHint(): string {
    if (!flowRef) return ''
    const ch = flowRef.currentChapter()
    const nextIdx = flowRef.sceneIndex + 1
    if (nextIdx < ch.scenes.length) {
      return sceneTypeLabel(ch.scenes[nextIdx]!)
    }
    return 'Complete'
  }

  function isNarrativeScene() {
    return (
      currentSceneType === 'dialogue' ||
      currentSceneType === 'interlude' ||
      currentSceneType === 'codex'
    )
  }

  const reducedMotion = () =>
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) ||
    document.documentElement.classList.contains('force-reduced-motion')

  /** Text of a passage not read before that still waits below the fold: the button pages before it advances. */
  function unreadBelow(): boolean {
    return (
      isNarrativeScene() &&
      !flow.completedSceneIds.includes(flow.currentScene().id) &&
      narrativeBody.scrollHeight - narrativeBody.clientHeight - narrativeBody.scrollTop > 24
    )
  }

  function updateAdvance(g: GameFlow) {
    const ok = g.canAdvance()
    const narrative = isNarrativeScene()
    const revealPending = ok && currentSceneType === 'dialogue' && !dialogueRevealDone
    const readOn = ok && !revealPending && unreadBelow()
    const hint = ok && !narrative ? nextSceneHint() : ''
    const sig = `${ok}|${currentSceneType ?? ''}|${hint}|${revealPending}|${readOn}`
    if (sig === play.lastAdvanceSig) return
    const becameReady = ok && !play.advanceWasReady
    play.advanceWasReady = ok
    play.lastAdvanceSig = sig
    btnNext.disabled = !ok
    btnNext.classList.toggle('primary--ready', ok)
    if (ok || narrative) btnNextHint.textContent = ok && !narrative && hint ? `→ ${hint}` : ''
    const blockedProof = !ok && !narrative
    btnNextLabel.textContent = revealPending ? 'Reveal' : readOn ? 'Read on' : blockedProof ? 'Prove' : 'Advance'
    /* A blocked proof is named by label and reason ("Prove Requires victory"), also
       where the docked phone button has no room to show the reason (KS9-7). */
    if (blockedProof) btnNext.setAttribute('aria-labelledby', 'btn-next-label btn-next-hint')
    else btnNext.removeAttribute('aria-labelledby')
    if (blockedProof) btnNext.removeAttribute('aria-label')
    else btnNext.setAttribute('aria-label', revealPending ? 'Reveal dialogue' : readOn ? 'Read on: more text below' : 'Advance')
    if (revealPending) btnNextHint.textContent = 'then Advance'
    /* Objective met on a board scene. Stacked layouts dock the ready button at
       the foot of the screen (style.css), so nothing scrolls; beside a board it
       may still sit below the fold. A verdict sheet carries its own Advance:
       never scroll the page behind it. */
    if (becameReady && !narrative) {
      const reveal = () => {
        if (typeof btnNext.scrollIntoView !== 'function' || btnNext.disabled) return
        if (rewardOverlayCtl.isOpen() || play.pendingSheet) return
        try {
          btnNext.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })
        } catch {
          btnNext.scrollIntoView(false)
        }
      }
      /* Let the winning move land first, so the board is not scrolled away
         mid-flight (the verdict sheet waits the same beat). */
      const wait = landedBeatMs(g.board)
      if (wait) window.setTimeout(reveal, wait)
      else window.requestAnimationFrame(reveal)
    }
  }

  /* Toggles the bottom scroll-fade on the bounded narrative body so players
   * can tell when dialogue continues below the fold (mobile no-board scenes). */
  function syncNarrativeFade() {
    if (!isNarrativeScene()) return
    const overflowing = narrativeBody.scrollHeight > narrativeBody.clientHeight + 4
    const atBottom =
      narrativeBody.scrollTop + narrativeBody.clientHeight >= narrativeBody.scrollHeight - 4
    narrativeBody.classList.toggle('narrative-body--no-fade', !overflowing || atBottom)
    updateAdvance(flow)
  }
  narrativeBody.addEventListener('scroll', syncNarrativeFade, { passive: true })
  window.addEventListener('resize', () => window.requestAnimationFrame(() => {
    syncNarrativeFade()
    syncTitleSkinSelect()
    syncPreferenceButtons()
    syncTitleHonorScale(titleHonor)
  }), {
    passive: true,
  })

  /* ─── Keyboard shortcuts ─────────────────────────────────────── */
  let keyboardHelpOpen = false
  function showKeyboardHelp() {
    keyboardHelpOpen = true
    openRewardOverlay(
      KEYBOARD_HELP_HTML,
      (root) => {
        root.querySelector<HTMLButtonElement>('#btn-kbdhelp-close')?.addEventListener('click', () => {
          keyboardHelpOpen = false
          closeRewardOverlay()
        })
      },
      () => {
        keyboardHelpOpen = false
      },
    )
  }
  function toggleKeyboardHelp() {
    if (keyboardHelpOpen) {
      keyboardHelpOpen = false
      closeRewardOverlay()
    } else if (!rewardOverlayCtl.isOpen()) {
      showKeyboardHelp()
    }
  }

  const clearSelection = () => {
    if (!flow.board?.hasSelection()) return false
    flow.board.clearSelection()
    return true
  }
  const labActive = () => labOverlay.classList.contains('lab-overlay--active')
  attachBackButton(window, {
    isOpen: () => confirmDialogCtl.isOpen() || rewardOverlayCtl.isOpen() || labActive(),
    dismiss: () => {
      if (confirmDialogCtl.isOpen()) confirmDialogCtl.close()
      else if (rewardOverlayCtl.isOpen()) rewardOverlayCtl.dismiss()
      else if (!clearSelection()) afterLeaveLab(showChapters, 'chapters')
    },
  })
  attachGlobalShortcuts(window, {
    isConfirmOpen: () => confirmDialogCtl.isOpen(),
    closeConfirm: () => confirmDialogCtl.close(),
    isRewardOverlayOpen: () => rewardOverlayCtl.isOpen(),
    rewardOverlayJustOpened: () => rewardOverlayCtl.openedJustNow(),
    isLabActive: labActive,
    clearSelection,
    closeRewardOverlay: () => rewardOverlayCtl.dismiss(),
    exitLab: () => {
      afterLeaveLab(showChapters, 'chapters')
    },
    canAdvance: () => flow.canAdvance(),
    advance: advanceOrReveal,
    toggleKeyboardHelp,
  })

  /* ─── Event listeners ────────────────────────────────────────── */
  btnResume.addEventListener('click', () => {
    if (!hasSave()) return
    showChapters()
  })
  btnEnterArchive.addEventListener('click', () => { showChapters() })
  btnNew.addEventListener('click', async () => {
    if (hasSave()) {
      const ok = await confirmDialogCtl.open(CONFIRM_COPY.newChronicle)
      if (!ok) return
    }
    clearSave()
    practice.clear()
    flow.newGame()
    syncTitleSkinSelect()
    syncTitleRating()
    showChapters()
  })
  btnTitle.addEventListener('click', () => {
    afterLeaveLab(showTitle, 'title')
  })
  btnChapters.addEventListener('click', () => {
    afterLeaveLab(showChapters, 'chapters')
  })
  btnDuel.addEventListener('click', () => {
    afterLeaveLab(showDuel, 'duel')
  })
  btnChaptersBack.addEventListener('click', () => {
    showTitle()
  })
  btnVestibule.addEventListener('click', () => {
    afterLeaveLab(showChapters, 'chapters')
  })
  btnSfx.addEventListener('click', () => {
    sfx.setEnabled(!sfx.enabled)
    writePreference(SFX_PREF_KEY, sfx.enabled ? '1' : '0')
    syncPreferenceButtons()
    if (sfx.enabled) sfx.unlock()
  })
  btnMoveGuard.addEventListener('click', () => {
    moveGuardEnabled = !moveGuardEnabled
    writePreference(MOVE_GUARD_PREF_KEY, moveGuardEnabled ? '1' : '0')
    syncPreferenceButtons()
    flow.board?.setMoveGuard(moveGuardEnabled)
  })
  btnTitleSfx.addEventListener('click', () => {
    sfx.setEnabled(!sfx.enabled)
    writePreference(SFX_PREF_KEY, sfx.enabled ? '1' : '0')
    syncPreferenceButtons()
    if (sfx.enabled) sfx.unlock()
  })
  btnTitleMoveGuard.addEventListener('click', () => {
    moveGuardEnabled = !moveGuardEnabled
    writePreference(MOVE_GUARD_PREF_KEY, moveGuardEnabled ? '1' : '0')
    syncPreferenceButtons()
    flow.board?.setMoveGuard(moveGuardEnabled)
  })
  btnTitleMotion.addEventListener('click', () => {
    const forced = readPreference(MOTION_PREF_KEY) === '1'
    writePreference(MOTION_PREF_KEY, forced ? '0' : '1')
    applyMotionPreference()
    refreshDocumentUiProfile()
    syncPreferenceButtons()
  })
  btnTitleAiWorker.addEventListener('click', () => {
    cycleAiSearchSurfacePreference()
    syncPreferenceButtons()
  })
  btnTitleVisual.addEventListener('click', () => {
    cycleVisualQualityPreference()
    refreshDocumentUiProfile()
    syncPreferenceButtons()
  })
  titleSkinSelect.addEventListener('change', () => {
    const val = (titleSkinSelect.value ?? 'classic-royal') as PieceSkinId
    flow.setPieceSkin(val)
  })
  btnTitleKbdhelp.addEventListener('click', () => showKeyboardHelp())
  btnLabKbdhelp.addEventListener('click', () => showKeyboardHelp())
  btnStorageBannerDismiss.addEventListener('click', () => {
    storageFailureBanner.classList.add('hidden')
  })
  if (streakBoot.persistOk === false) showStorageFailureBanner()
  /* A button that hides itself must not drop focus to <body>: hand it to the board. */
  const focusBoard = () =>
    boardStage.querySelector<HTMLElement>('[data-square][tabindex="0"]')?.focus({ preventScroll: true })
  btnRecoveryDismiss.addEventListener('click', () => {
    flow.dismissSessionRecoveredNotice()
    focusBoard()
    revealBoardScene()
  })
  btnNext.addEventListener('click', advanceOrReveal)
  btnSkipAhead.addEventListener('click', async () => {
    if (revealPendingSheet()) return
    const target = Number(btnSkipAhead.dataset.target)
    if (!Number.isInteger(target)) return
    const mustConfirm = flow.hasRecoverableSession() || flow.hasUnsavedPassageProgress()
    if (mustConfirm) {
      const ok = await confirmDialogCtl.open(CONFIRM_COPY.replaceRecoveredSession)
      if (!ok) return
    }
    sfx.playEventSfx('advance')
    flow.jumpToScene(flow.chapterIndex, target)
    window.requestAnimationFrame(() => mobileBoardFit.apply())
  })
  btnUndo.addEventListener('click', () => {
    if (revealPendingSheet()) return
    sfx.playEventSfx('undo')
    flow.undo()
    updateAdvance(flow)
  })
  btnRunBack.addEventListener('click', () => {
    if (revealPendingSheet()) return
    sfx.playEventSfx('advance')
    if (flow.retryCurrentBattle()) updateAdvance(flow)
  })
  btnReset.addEventListener('click', async () => {
    /* A finished game never asks, so a Reset in the landing beat lands here at
       once; a verdict that landed while the confirm was open is shown first too. */
    if (flow.resetNeedsConfirm() && !(await confirmDialogCtl.open(CONFIRM_COPY.resetBoard))) {
      btnReset.focus()
      return
    }
    if (revealPendingSheet()) return
    flow.resetChessScene()
    updateAdvance(flow)
    focusBoard() /* Reset hides on the empty board */
  })
  btnHint.addEventListener('click', () => {
    if (revealPendingSheet()) return
    sfx.playEventSfx('advance')
    flow.requestHint()
  })
  /* A square tapped (or pressed) during the landing beat opens the waiting
     verdict sheet; the board never sees that press. A finished grid takes no
     pointer events (.chess-grid--locked), so a tap lands on the brass frame. */
  boardStage.addEventListener(
    'click',
    (e) => {
      if (!(e.target instanceof Element) || !e.target.closest('.board-brass, [data-square]')) return
      if (!revealPendingSheet()) return
      e.preventDefault()
      e.stopPropagation()
    },
    true,
  )

  let advanceTicker = 0
  const scheduleAdvanceTick = () => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return
    if (advanceTicker) window.clearTimeout(advanceTicker)
    const delay = document.hidden ? 2500 : 350
    advanceTicker = window.setTimeout(runAdvanceTick, delay)
  }
  const runAdvanceTick = () => {
    advanceTicker = 0
    if (typeof document === 'undefined') return
    if (!document.hidden) updateAdvance(flow)
    scheduleAdvanceTick()
  }
  runAdvanceTick()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flow.flushDeferredIO()
    else updateAdvance(flow)
  })
  window.addEventListener('beforeunload', () => {
    clearDialogueRevealTimer()
    if (advanceTicker) window.clearTimeout(advanceTicker)
    leaveBoardOverlays()
    flow.flushDeferredIO()
  })
  window.addEventListener('pagehide', () => {
    flow.flushDeferredIO()
  })
  syncPreferenceButtons()
  applyMotionPreference()

  syncTitleButtons()
  syncMvpFlag()
  syncTitleRating()
  syncDailyRibbon()
  hangPlaces()

  if (hasSave()) {
    if (flow.lastScreen === 'play') {
      showChapters()
      openLab()
    } else if (flow.lastScreen === 'chapters') {
      showChapters()
    } else {
      showTitle()
    }
  } else {
    showTitle()
  }
}
