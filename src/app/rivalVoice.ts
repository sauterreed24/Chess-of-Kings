/**
 * Trial `rival-voice`: the rival speaks during the game, not only after it.
 *
 * After a rival reply, pick one of the rival's own talk lines when something
 * happened worth a reaction — the rival just won material, or the player just
 * blundered (an "audacious" line), or the player just won material the reply
 * did not win back (a "punished" line). At most one line every
 * MIN_GAP_PLIES plies and never the same line twice in a game, so the rival
 * stays a voice, not a ticker. Pure and deterministic (seeded by ply).
 */
import type { Move } from 'chess.js'
import type { RivalProfile } from '../data/rivals'
import type { MoveQuality } from './gameFlow'

const VALUE: Record<string, number> = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 }
/** A minor piece or more, net, changes hands. */
const SWING = 250
const MIN_GAP_PLIES = 6

export interface RivalVoiceInput {
  profile: RivalProfile
  /** The rival's reply just played. */
  rivalMove: Pick<Move, 'captured'>
  /** The player's move before it (null at the start). */
  playerMove: Pick<Move, 'captured'> | null
  playerQuality: MoveQuality | null
  /** Plies played so far (after the reply). */
  ply: number
  /** Ply of the last spoken line this game (-Infinity if none). */
  lastSpokenPly: number
  /** Lines already spoken this game. */
  used: ReadonlySet<string>
}

export function rivalVoiceLine(input: RivalVoiceInput): string | null {
  if (input.ply - input.lastSpokenPly < MIN_GAP_PLIES) return null
  const won = VALUE[input.rivalMove.captured ?? ''] ?? 0
  const lost = VALUE[input.playerMove?.captured ?? ''] ?? 0
  const blunder = input.playerQuality === 'blunder'
  const bucket =
    won - lost >= SWING || blunder
      ? input.profile.talk.audacious
      : lost - won >= SWING
        ? input.profile.talk.punished
        : null
  if (!bucket?.length) return null
  const fresh = bucket.filter((line) => !input.used.has(line))
  if (!fresh.length) return null
  return fresh[input.ply % fresh.length]!
}
