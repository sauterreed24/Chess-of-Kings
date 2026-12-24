/**
 * "Practice your mistakes": positions from the player's own games, one at a time. The rival's
 * move is played, the player finds something better than last time, and a weak answer is met
 * by the reply that punishes it. Loaded on demand; lives in the reward overlay (focus trap,
 * Escape and Back already work there).
 */
import './practice.css'
import { Chess } from 'chess.js'
import type { Move, PieceSymbol, Square } from 'chess.js'
import { BoardView } from '../../chess/boardView'
import { cameoIdFor, cameoSvg } from '../../data/art/cameos'
import type { CameoMood } from '../../data/art/cameos'
import type { PieceSkinId } from '../../types'
import type { Announcer } from '../a11y/announcer'
import type { SfxController } from '../audio/sfx'
import { escapeHtml } from '../htmlEscape'
import { describeHint } from '../play/hintReason'
import type { RewardOverlayController } from '../rewardOverlayController'
import type { PracticeKeeper } from './practiceKeeper'
import { CLOSE_CP, MATE_BOUND, practiceQueue } from './practiceStore'
import type { Mistake } from './practiceStore'

export interface PracticeScreenDeps {
  overlay: RewardOverlayController
  keeper: PracticeKeeper
  announcer: Announcer
  sfx: SfxController
  skin: PieceSkinId
  moveGuard: boolean
  onClose(): void
}

/** The rival's move is shown this long after a position opens; its punishing reply after the player's move lands. */
const SHOW_MOVE_MS = 450
const REPLY_MS = 520
/** Positions in one sitting. */
const SITTING = 8

type Step = 'watch' | 'think' | 'judge' | 'wrong' | 'done'

/** What a move costs (or cost), in words. */
export function costWords(bestCp: number, cp: number, past = false): string {
  if (cp <= -MATE_BOUND) return past ? 'allowed a forced mate' : 'allows a forced mate'
  if (bestCp >= MATE_BOUND) return past ? 'missed a forced mate' : 'misses a forced mate'
  const pawns = Math.max(1, Math.round((bestCp - cp) / 100))
  return `${past ? 'cost' : 'costs'} about ${pawns >= 9 ? 'a queen' : pawns === 1 ? 'a pawn' : `${pawns} pawns`}`
}

export function openPractice(deps: PracticeScreenDeps): void {
  const { overlay, keeper, announcer, sfx } = deps
  let open = true
  let leave = () => {}
  const timers = new Set<number>()
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id)
      if (open) fn()
    }, ms)
    timers.add(id)
  }

  overlay.open(
    `<div class="reward-sheet practice" data-chapter="practice">
      <header class="practice__head">
        <div class="practice__face" id="practice-face" aria-hidden="true"></div>
        <div>
          <p class="practice__count" id="practice-count">Practice your mistakes</p>
          <h2 class="practice__title" id="practice-title" tabindex="-1">Reading your games…</h2>
        </div>
        <button type="button" class="ghost" id="practice-close" data-autofocus>Close</button>
      </header>
      <p class="practice__ask" id="practice-ask">Looking for the moves that cost you most.</p>
      <div class="board-brass practice__board" id="practice-frame" hidden>
        <div id="practice-board" role="region" aria-label="Chess board" aria-describedby="practice-ask"></div>
      </div>
      <p class="practice__say" id="practice-say"></p>
      <div class="reward-actions practice__actions">
        <button type="button" class="ghost" id="practice-hint" hidden>Hint</button>
        <button type="button" class="ghost" id="practice-show" hidden>Show the answer</button>
        <button type="button" class="primary" id="practice-go" hidden></button>
      </div>
    </div>`,
    setup,
    () => {
      open = false
      leave()
      for (const id of timers) window.clearTimeout(id)
      keeper.rest()
      deps.onClose()
    },
  )

  function setup(root: HTMLElement) {
    const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#practice-${id}`)!
    const face = $('face')
    const count = $('count')
    const title = $('title')
    const ask = $('ask')
    const say = $('say')
    const hint = $<HTMLButtonElement>('hint')
    const show = $<HTMLButtonElement>('show')
    const go = $<HTMLButtonElement>('go')

    let queue: Mistake[] = []
    let at = 0
    let firstTry = 0
    /** Different positions in this sitting. */
    let total = 0
    /** Positions already missed once in this sitting; they come back once more at the end. */
    const again = new Set<Mistake>()
    let current: Mistake | null = null
    let chess = new Chess()
    let step: Step = 'watch'
    /** A wrong try, a hint or the answer has been used on this position. */
    let helped = false
    /** The board follows no position left behind by Next or Close. */
    let turn = 0
    let onGo = () => {}

    /* The overlay is shared: it is named for rewards the rest of the time. */
    const overlayName = root.getAttribute('aria-label')
    root.setAttribute('aria-label', 'Practice your mistakes')

    const board = new BoardView({ root: $('board'), onMove: tryMove, orientation: 'w' })
    board.setSkin(deps.skin)
    board.setMoveGuard(deps.moveGuard)
    leave = () => {
      if (overlayName) root.setAttribute('aria-label', overlayName)
      /* The promotion picker is not inside the overlay. */
      board.clearSelection()
    }

    const draw = (last: Move | null) => {
      board.draw(chess, last, { mode: 'solo', soloColor: chess.turn() })
      board.setCheckSquare(chess.isCheck() ? (chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null) : null)
    }
    const tell = (message: string, tone = '') => {
      say.textContent = message
      say.dataset.tone = tone
      announcer.say(message)
    }
    const offer = (label: string, action: () => void) => {
      go.textContent = label
      go.hidden = false
      onGo = action
      go.focus({ preventScroll: true })
    }
    const showRival = (mood: CameoMood) => {
      face.innerHTML = cameoSvg(cameoIdFor(current!.rival) ?? '', mood)
    }
    const setStep = (next: Step) => {
      step = next
      board.setInteraction(step === 'think')
      hint.hidden = step === 'wrong' || step === 'done'
      show.hidden = step === 'done'
      hint.disabled = step !== 'think'
      show.disabled = step !== 'think' && step !== 'wrong'
      /* The board first: a button that hides would drop the focus. */
      if (step === 'think') $('board').querySelector<HTMLElement>('.sq[tabindex="0"]')?.focus({ preventScroll: true })
      if (step !== 'wrong' && step !== 'done') go.hidden = true
    }

    function showCount() {
      count.textContent = `${at < total ? 'Position' : 'Once more:'} ${at + 1} of ${queue.length}`
    }

    function begin() {
      queue = practiceQueue(keeper.state, Date.now(), SITTING)
      at = firstTry = 0
      total = queue.length
      again.clear()
      if (queue.length) askNext()
      else {
        title.textContent = 'Nothing to practice now'
        ask.textContent = 'No costly mistakes found in your games so far. New ones will wait for you here.'
        announcer.say(ask.textContent)
      }
    }

    function askNext() {
      const m = queue[at]!
      current = m
      const mine = ++turn
      helped = false
      const player = m.fen.split(' ')[1] === 'b' ? 'b' : 'w'
      showRival('calm')
      showCount()
      title.textContent = m.moveNo ? `${m.rival}, move ${m.moveNo}` : `Against ${m.rival}`
      ask.innerHTML = `You played <strong>${escapeHtml(m.played)}</strong> here. It ${costWords(m.bestCp, m.playedCp, true)}. Find a better move for ${player === 'w' ? 'White' : 'Black'}.`
      say.textContent = ''
      say.dataset.tone = ''
      $('frame').hidden = false
      board.setOrientation(player)
      chess = new Chess(m.before?.fen ?? m.fen)
      draw(null)
      title.focus({ preventScroll: true })
      setStep('watch')
      announcer.say(`${title.textContent}. ${ask.textContent}`)
      const ready = () => {
        if (mine !== turn) return
        if (m.before) {
          const move = chess.move(m.before.san)
          draw(move)
          sfx.playMoveSfx(move.san, null)
          /* Counters differ when the two positions were saved apart. */
          if (chess.fen() !== m.fen) chess = new Chess(m.fen)
        }
        setStep('think')
      }
      if (m.before) later(ready, SHOW_MOVE_MS)
      else ready()
    }

    function reset() {
      chess = new Chess(current!.fen)
      draw(null)
      showRival('calm')
      setStep('think')
      say.textContent = ''
    }

    function miss() {
      if (helped) return
      helped = true
      if (again.has(current!)) return
      keeper.record(current!, false)
      again.add(current!)
      queue.push(current!)
      showCount()
    }

    function solved(message: string) {
      const m = current!
      if (!helped && !again.has(m)) {
        firstTry++
        keeper.record(m, true)
      }
      showRival('grim')
      finishPosition(message, 'good')
    }

    const nextLabel = () => (at + 1 < queue.length ? 'Next position' : 'Finish')
    function finishPosition(message: string, tone: string) {
      setStep('done')
      tell(message, tone)
      offer(nextLabel(), () => {
        at++
        if (at < queue.length) askNext()
        else summary()
      })
    }

    async function tryMove(from: Square, to: Square, promotion?: PieceSymbol) {
      if (!open || step !== 'think' || !current) return
      const m = current
      const mine = turn
      let move: Move
      try {
        move = chess.move({ from, to, promotion })
      } catch {
        return
      }
      draw(move)
      sfx.playMoveSfx(move.san, null)
      setStep('judge')
      if (move.san === m.best) return solved(`${move.san}. The strongest move here.`)
      const started = performance.now()
      const { moves } = await keeper.judge(m.fen, [move.san])
      if (!open || mine !== turn) return
      const judged = moves[0]
      if (!judged) return reset()
      const mates = judged.cp >= MATE_BOUND
      /* The game's own move was already found wanting: a second look does not clear it. */
      if (move.san !== m.played && (mates || (m.bestCp < MATE_BOUND && m.bestCp - judged.cp <= CLOSE_CP))) {
        return solved(`${move.san} works. ${mates ? 'It is mate all the same.' : `${m.best} is as good.`}`)
      }
      later(
        () => {
          if (mine !== turn) return
          const cost = costWords(m.bestCp, judged.cp)
          if (judged.reply) {
            const reply = chess.move(judged.reply)
            draw(reply)
            sfx.playMoveSfx(reply.san, null)
          }
          sfx.playEventSfx('slip')
          setStep('wrong')
          showRival('glad')
          miss()
          tell(`${move.san} ${cost}: ${judged.reply ? `${m.rival} answers ${judged.reply}` : chess.isStalemate() ? 'stalemate, a draw' : 'the game is drawn'}.`, 'bad')
          offer('Try again', reset)
        },
        Math.max(0, REPLY_MS - (performance.now() - started)),
      )
    }

    function summary() {
      turn++
      current = null
      face.innerHTML = ''
      $('frame').hidden = true
      hint.hidden = show.hidden = go.hidden = true
      say.textContent = ''
      count.textContent = 'Practice your mistakes'
      title.textContent = firstTry === total ? 'All found at the first try' : `${firstTry} of ${total} found at the first try`
      const waiting = keeper.due()
      ask.textContent = again.size
        ? 'The ones you missed come back tomorrow. The ones you found return in a few days, until you have found them three times.'
        : 'They return in a few days, to see if they stuck. After three clean finds a position is retired.'
      sfx.playEventSfx('solved')
      if (waiting) {
        offer(waiting === 1 ? '1 more position' : `${waiting} more positions`, () => {
          begin()
        })
      } else $('close').focus({ preventScroll: true })
      announcer.say(`${title.textContent}. ${ask.textContent}`)
    }

    hint.addEventListener('click', () => {
      if (step !== 'think' || !current) return
      miss()
      const best = new Chess(current.fen).move(current.best)
      tell(describeHint(best, chess.isAttacked(best.from, chess.turn() === 'w' ? 'b' : 'w')))
      board.showLegalFrom(chess, best.from)
    })
    show.addEventListener('click', () => {
      if (!current) return
      miss()
      chess = new Chess(current.fen)
      if (step === 'wrong') draw(null)
      const move = chess.move(current.best)
      draw(move)
      sfx.playMoveSfx(move.san, null)
      finishPosition(`${move.san} was the move.`, '')
    })
    go.addEventListener('click', () => onGo())
    $('close').addEventListener('click', () => overlay.close())
    root.querySelector('.practice')!.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key !== 'Escape' || !board.hasSelection()) return
      e.preventDefault()
      e.stopPropagation()
      board.clearSelection()
    })

    if (keeper.state.mistakes.length || !keeper.state.suspects.length) begin()
    let started = keeper.state.mistakes.length > 0
    const start = () => {
      if (started || !open) return
      started = true
      begin()
    }
    const found = () => {
      if (!started) return start()
      const fresh = keeper.state.mistakes.at(-1)!
      /* In the "once more" round it is too late to slip one in: the summary offers it. */
      if (!current || at >= total || total >= SITTING || queue.includes(fresh)) return
      queue.splice(total++, 0, fresh)
      showCount()
      if (step === 'done') go.textContent = nextLabel()
    }
    /* Start on the first proven position; the rest are checked while the player thinks. */
    void keeper.check(() => open, found).then(start)
  }
}
