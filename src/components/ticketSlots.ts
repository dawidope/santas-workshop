import type { AvatarId } from '../../shared/types.ts'
import type { Sender } from './LetterCard.tsx'

/**
 * Where each ticket hangs on the TV. A ticket keeps the slot it first took for as long as it is shown;
 * a new one takes the first free slot (the oldest newcomer first). So a letter arriving or leaving never
 * makes the other tickets move. `ids` are the letters to show, newest first; at most `size` are seated.
 */
export function seatTickets(prev: readonly (string | null)[], ids: readonly string[], size: number): (string | null)[] {
  const want = new Set(ids)
  const slots = Array.from({ length: size }, (_, i) => {
    const id = prev[i] ?? null
    return id !== null && want.has(id) ? id : null
  })
  const seated = new Set(slots)
  for (let i = ids.length - 1; i >= 0; i--) {
    if (seated.has(ids[i])) continue
    const free = slots.indexOf(null)
    if (free < 0) break
    slots[free] = ids[i]
  }
  return slots
}

/** The same tickets in the same order with the free slots moved to the end. */
export function closeGaps(slots: readonly (string | null)[]): (string | null)[] {
  const taken = slots.filter((id) => id !== null)
  return [...taken, ...Array.from({ length: slots.length - taken.length }, () => null)]
}

/**
 * Roomy tickets for up to `roomyMax` letters, short ones above that. Once short they stay short until
 * there are fewer than `roomyMax`, so a board hovering around the limit does not keep changing its form.
 */
export function ticketForm(wasCompact: boolean, count: number, roomyMax: number): boolean {
  if (count > roomyMax) return true
  if (count < roomyMax) return false
  return wasCompact
}

/**
 * What a ticket shows beside the name. Someone at home is known by their animal (`avatar`), with the house as a
 * small badge, and has no greeting line: every family ticket would say the same. A child far away has the flag
 * and how they say Merry Christmas there. `flag` is what `Flag` draws: a country code or 'home'.
 */
export function ticketFace(from: Sender): { avatar: AvatarId | null; flag: string; line: boolean } {
  if (from.kind === 'kid') return { avatar: null, flag: from.country, line: true }
  return { avatar: from.avatar, flag: 'home', line: false }
}
