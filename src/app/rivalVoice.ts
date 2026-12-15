/**
 * Trial `rival-voice`: the rival speaks during the game, not only after it.
 *
 * After a rival reply, pick one of the rival's own talk lines when something
 * happened worth a reaction: across the player's move and the reply, the rival
 * came out a minor piece or more ahead, or the player blundered (an
 * "audacious" line); or the player came out ahead (a "punished" line). Net
 * material over both plies, so an even trade draws no comment. At most one line every
 * MIN_GAP_PLIES plies and never the same line twice in a game, so the rival
 * stays a voice, not a ticker. Pure and deterministic (seeded by ply).
 */
import type { RivalProfile } from '../data/rivals'
import type { MoveQuality } from './gameFlow'

/** A minor piece or more, net, changes hands. */
const SWING = 250
const MIN_GAP_PLIES = 6

export interface RivalVoiceInput {
  profile: RivalProfile
  /** Player-POV material balance (centipawns) before the player's last move. */
  materialBefore: number
  /** Player-POV material balance after the rival's reply. */
  materialAfter: number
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
  const swing = input.materialAfter - input.materialBefore
  const bucket =
    swing <= -SWING || input.playerQuality === 'blunder'
      ? input.profile.talk.audacious
      : swing >= SWING
        ? input.profile.talk.punished
        : null
  if (!bucket?.length) return null
  const fresh = bucket.filter((line) => !input.used.has(line))
  if (!fresh.length) return null
  return fresh[input.ply % fresh.length]!
}

const VALUE: Record<string, number> = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 }

/** Material balance of a FEN's placement, from `color`'s point of view. */
export function materialBalance(fen: string, color: 'w' | 'b'): number {
  let total = 0
  for (const ch of fen.split(' ')[0] ?? '') {
    const v = VALUE[ch.toLowerCase()]
    if (v === undefined) continue
    total += (ch === ch.toUpperCase()) === (color === 'w') ? v : -v
  }
  return total
}
