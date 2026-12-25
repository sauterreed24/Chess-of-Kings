/**
 * Game review: step through the game just finished. Every move of the player's is judged in
 * the background; where one slipped, the board shows the better move. Loaded on demand; it
 * takes the verdict sheet's place in the overlay, and Back or Escape returns to that sheet.
 */
import './practice.css'
import './review.css'
import { Chess } from 'chess.js'
import type { Move } from 'chess.js'
import { BoardView } from '../../chess/boardView'
import type { Judgement } from '../../chess/judgeMoves'
import { cameoIdFor, cameoSvg } from '../../data/art/cameos'
import type { PieceSkinId } from '../../types'
import type { Announcer } from '../a11y/announcer'
import type { SfxController } from '../audio/sfx'
import { escapeHtml } from '../htmlEscape'
import { buildEvalArcSvg } from '../recap/evalArc'
import { plyMoveLabel } from '../recap/costliestMoment'
import type { RewardOverlayController } from '../rewardOverlayController'
import type { PracticeKeeper } from './practiceKeeper'
import { isMistake, movesToJudge, noteFor, replayMoves, reviewOrder, standingWords, studyPly } from './reviewGame'
import type { MoveNote, ReviewGame } from './reviewGame'

export interface ReviewScreenDeps {
  overlay: RewardOverlayController
  keeper: PracticeKeeper
  announcer: Announcer
  sfx: SfxController
  skin: PieceSkinId
  game: ReviewGame
  /** The chapter whose colours the board wears. */
  chapter: string | undefined
  /** Back to the verdict sheet. */
  onBack(): void
  /** Play on from `history[ply]` as a study line. */
  onStudy(ply: number, lesson: string | null): void
}

/** The better move waits this long after the board has gone back, so both steps are seen. */
const SHOW_MOVE_MS = 380
/** Without a worker the page itself must judge: only the likeliest moves, not all of them. */
const NO_WORKER_CHECKS = 4

/** Judgements outlive the screen: reopening the same review asks nothing twice. */
const judged = new Map<string, Judgement>()

export function openReview(deps: ReviewScreenDeps): boolean {
  const { overlay, keeper, announcer, sfx, game } = deps
  const { sanLog, history, playerColor, rival } = game
  const moves = replayMoves(game)
  if (!moves?.length) return false
  const last = moves.length
  let open = true
  let leave = () => {}
  let timer = 0

  /* Enter steps on until the player picks something else: no other button is safe to press twice unread. */
  const button = (id: string, label: string, text: string) =>
    `<button type="button" class="ghost"${id === 'next' ? ' data-autofocus' : ''} id="review-${id}" aria-label="${label}">${text}</button>`
  overlay.open(
    `<div class="reward-sheet practice review"${deps.chapter ? ` data-chapter="${escapeHtml(deps.chapter)}"` : ''}>
      <header class="practice__head">
        <div class="practice__face" aria-hidden="true">${cameoSvg(cameoIdFor(rival) ?? '', 'calm')}</div>
        <div>
          <p class="practice__count" id="review-count"></p>
          <h2 class="practice__title">Game with ${escapeHtml(rival)}</h2>
        </div>
        <button type="button" class="ghost" id="review-back">Back</button>
      </header>
      <div class="review__arc" id="review-arc">
        <input type="range" id="review-at" min="0" max="${last}" step="1" value="0" aria-label="Position in the game">
      </div>
      <div class="board-brass practice__board">
        <div id="review-board" role="region" aria-label="Chess board" aria-describedby="review-say"></div>
      </div>
      <p class="practice__say review__say" id="review-say"></p>
      <div class="review__steps" role="group" aria-label="Step through the game">
        ${button('first', 'First position', '⇤')}${button('prev', 'Previous move', '←')}${button('next', 'Next move', '→')}${button('last', 'Last position', '⇥')}
      </div>
      <div class="reward-actions practice__actions">
        <button type="button" class="primary" id="review-slip">Next mistake</button>
        <button type="button" class="ghost" id="review-better">Better move</button>
        <button type="button" class="ghost" id="review-study"${game.canStudy ? '' : ' hidden'}>Play from here</button>
      </div>
    </div>`,
    setup,
    () => {
      open = false
      window.clearTimeout(timer)
      leave()
      keeper.rest()
    },
  )
  return true

  function setup(root: HTMLElement) {
    const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#review-${id}`)!
    const say = $('say')
    const range = $<HTMLInputElement>('at')
    const arc = $('arc')
    const better = $<HTMLButtonElement>('better')
    const slip = $<HTMLButtonElement>('slip')
    const study = $<HTMLButtonElement>('study')

    overlay.onBack(deps.onBack)
    const overlayName = root.getAttribute('aria-label')
    root.setAttribute('aria-label', 'Game review')
    leave = () => {
      if (overlayName) root.setAttribute('aria-label', overlayName)
      document.removeEventListener('keydown', onKey)
    }

    const board = new BoardView({ root: $('board'), onMove: () => {}, orientation: playerColor })
    board.setSkin(deps.skin)
    board.setInteraction(false)

    const curve = buildEvalArcSvg({
      sanLog: ['', ...sanLog],
      evalTrace: [0, ...game.evalTrace],
      playerColor,
    })
    arc.insertAdjacentHTML('afterbegin', `<div aria-hidden="true">${curve ?? ''}</div>`)

    const mine = reviewOrder(game)
    const notes = new Map<number, MoveNote>()
    /** The board shows `history[at]`; the move that led there is `at - 1`. */
    let at = 0
    let showing = false

    const mistakes = () => [...notes].filter(([, n]) => isMistake(n)).map(([ply]) => ply).sort((a, b) => a - b)
    /** `aria-disabled`, not `disabled`: a button that switches off under the player must not drop the focus. */
    const allow = (b: HTMLElement, on: boolean) => b.setAttribute('aria-disabled', String(!on))
    const isMine = (ply: number) => history[ply]?.split(' ')[1] === playerColor

    /** Put a position on the board; `glide` is the move that is seen being made. */
    function place(chess: Chess, glide: Move | null, lastMove: Move | null) {
      board.draw(chess, glide, { mode: 'solo', soloColor: playerColor })
      if (!glide && lastMove) board.markLast(lastMove)
      board.setCheckSquare(chess.isCheck() ? (chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null) : null)
    }

    function describe(): [text: string, tone: string] {
      if (at === 0) return [`The first position. ${playerColor === 'w' ? 'You' : rival} had White.`, '']
      const ply = at - 1
      const end = at === last ? ` ${game.result}` : ''
      if (!isMine(ply)) return [`${plyMoveLabel(ply)} ${rival} played ${sanLog[ply]}.${end}`, '']
      const note = notes.get(ply)
      /* The sheet's line names the move itself. */
      if (note && note.text === game.lesson?.line) return [`${note.text}${end}`, note.tone]
      const head = `${plyMoveLabel(ply)} You played ${sanLog[ply]}.`
      return [`${head} ${note ? note.text : checking ? 'Looking at this move…' : 'This move was not checked.'}${end}`, note?.tone ?? '']
    }

    /** Words, buttons and marks for where the board stands. */
    function sync() {
      const note = at > 0 ? notes.get(at - 1) : undefined
      if (!showing) {
        const [text, tone] = describe()
        say.textContent = text
        say.dataset.tone = tone
      }
      range.value = String(at)
      range.setAttribute('aria-valuetext', `${at === 0 ? 'Start' : `${plyMoveLabel(at - 1)} ${sanLog[at - 1]}`}, ${standingWords(game, at)}`)
      arc.style.setProperty('--at', String(at / last))
      allow(better, Boolean(note?.better))
      better.textContent = showing ? 'Back to game' : 'Better move'
      const found = mistakes()
      allow(slip, found.some((ply) => ply + 1 !== at || showing))
      const from = studyPly(game, at)
      allow(study, from !== null)
      study.textContent = from === null ? 'Play from here' : `Play from move ${Math.floor(from / 2) + 1}`
      $('count').textContent = checking
        ? `Checked ${notes.size} of ${mine.length} moves`
        : `${found.length || 'No'} costly ${found.length === 1 ? 'move' : 'moves'}${notes.size < mine.length ? `, ${notes.size} of ${mine.length} checked` : ''}`
      for (const [id, off] of [['first', at === 0], ['prev', at === 0], ['next', at === last], ['last', at === last]] as const) {
        allow($(id), !off)
      }
    }

    function go(to: number, speak = true) {
      const next = Math.max(0, Math.min(last, to))
      if (next === at && !showing) return
      const step = next === at + 1 && !showing
      window.clearTimeout(timer)
      showing = false
      at = next
      const move = at > 0 ? moves![at - 1]! : null
      place(new Chess(history[at]), step ? move : null, move)
      if (step && move) sfx.playMoveSfx(move.san, null)
      sync()
      if (speak) announcer.say(say.textContent!)
    }

    function onKey(e: KeyboardEvent) {
      const { key, target, altKey, ctrlKey, metaKey } = e
      /* The shell leaves the keys of a form field alone, Escape too. */
      if (key === 'Escape' && target === range) {
        e.preventDefault()
        e.stopPropagation()
        return overlay.dismiss()
      }
      if (altKey || ctrlKey || metaKey || target === range || (target as HTMLElement).closest?.('#review-board')) return
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[key]
      if (to === undefined) return
      e.preventDefault()
      go(to)
    }

    function toggleBetter() {
      const ply = at - 1
      const find = notes.get(ply)?.better
      if (!find) return
      if (showing) return go(at)
      showing = true
      const chess = new Chess(history[ply])
      place(chess, null, moves![ply - 1] ?? null)
      say.textContent = `${find.san} instead of ${sanLog[ply]}.${find.reply ? ` ${rival}’s best answer is ${find.reply}.` : ''}`
      say.dataset.tone = 'best'
      announcer.say(say.textContent)
      sync()
      timer = window.setTimeout(() => {
        const move = chess.move(find.san)
        place(chess, move, move)
        sfx.playMoveSfx(move.san, null)
      }, SHOW_MOVE_MS)
    }

    function nextMistake() {
      const found = mistakes()
      const ply = found.find((p) => p + 1 > at) ?? found[0]
      if (ply !== undefined) go(ply + 1)
    }

    slip.addEventListener('click', nextMistake)
    better.addEventListener('click', toggleBetter)
    study.addEventListener('click', () => {
      const from = studyPly(game, at)
      if (from !== null && !overlay.openedJustNow()) deps.onStudy(from, notes.get(from)?.lesson ?? null)
    })
    $('back').addEventListener('click', () => overlay.dismiss())
    $('first').addEventListener('click', () => go(0))
    $('prev').addEventListener('click', () => go(at - 1))
    $('next').addEventListener('click', () => go(at + 1))
    $('last').addEventListener('click', () => go(last))
    /* The slider speaks its own value. */
    range.addEventListener('input', () => go(Number(range.value), false))
    /* On the document: a click on the words takes the focus out of the sheet, and the arrows must go on working. */
    document.addEventListener('keydown', onKey)
    /* A finger on the curve moves through the game; the slider under it is for keys and screen readers. */
    const follow = (e: PointerEvent) => {
      const box = arc.getBoundingClientRect()
      go(Math.round(((e.clientX - box.left) / box.width) * last), false)
    }
    arc.addEventListener('pointerdown', (e) => {
      if (e.button) return
      e.preventDefault()
      arc.setPointerCapture?.(e.pointerId)
      range.focus({ preventScroll: true })
      follow(e)
    })
    /* The press must not take the focus back from the slider. */
    arc.addEventListener('mousedown', (e) => e.preventDefault())
    arc.addEventListener('pointermove', (e) => {
      if (arc.hasPointerCapture?.(e.pointerId)) follow(e)
    })

    const keyOf = (ply: number) => `${history[ply]}|${movesToJudge(game, ply).join()}`
    const learn = (ply: number) => {
      const note = noteFor(game, ply, judged.get(keyOf(ply)))
      if (!note) return
      const fresh = !notes.has(ply)
      notes.set(ply, note)
      if (fresh && isMistake(note)) {
        arc.insertAdjacentHTML('beforeend', `<i class="review__mark" data-tone="${note.tone}" style="--at:${(ply + 1) / last}" aria-hidden="true"></i>`)
      }
    }
    mine.forEach(learn)
    const wanted = (ply: number) => !judged.has(keyOf(ply))
    let checking = mine.some(wanted)

    const start = game.lesson ? game.lesson.ply + 1 : 0
    at = start
    place(new Chess(history[at]), null, at > 0 ? moves![at - 1]! : null)
    sync()
    announcer.say(say.textContent!)

    void (async () => {
      const queue = keeper.offThread ? mine : mine.slice(0, NO_WORKER_CHECKS)
      while (open) {
        /* The move being looked at goes first. */
        const ply = queue.includes(at - 1) && wanted(at - 1) ? at - 1 : queue.find(wanted)
        if (ply === undefined) break
        const result = await keeper.judge(history[ply]!, movesToJudge(game, ply), true)
        /* Stopped, or it could not be judged: leave the move without a verdict. */
        if (!open) return
        judged.set(keyOf(ply), result)
        if (judged.size > 400) judged.delete(judged.keys().next().value!)
        learn(ply)
        const here = at - 1 === ply && !showing
        sync()
        if (here) announcer.say(say.textContent!)
      }
      checking = false
      if (open) sync()
    })()
  }
}
