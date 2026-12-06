import type { Letter, Workshop } from '../../shared/types.ts'

const oldestFirst = (a: Letter, b: Letter) => a.createdAt - b.createdAt || a.id.localeCompare(b.id, undefined, { numeric: true })
export const family = (l: Letter) => l.from.kind === 'person'

/** Gifts for the family that have landed and are waiting in the sleigh box, oldest first. */
export function deliveries(w: Workshop): Letter[] {
  const inAir = w.flight?.round ?? null
  return w.letters.filter((l) => family(l) && l.status === 'flown' && l.round !== inAir).sort(oldestFirst)
}

/**
 * Santa's list: every family gift of a landed round that still has one to carry, oldest first.
 * A gift already handed over stays on the list until the whole round is done, so the tags that are left
 * never slide up under Santa's thumb. Empty once nothing is left to carry.
 */
export function deliveryList(w: Workshop): Letter[] {
  const rounds = new Set(deliveries(w).map((l) => l.round))
  if (rounds.size === 0) return []
  const landed = (l: Letter) => l.status === 'flown' || l.status === 'delivered' || l.status === 'thanked'
  return w.letters.filter((l) => family(l) && rounds.has(l.round) && landed(l)).sort(oldestFirst)
}
