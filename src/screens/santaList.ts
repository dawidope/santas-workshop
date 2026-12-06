import type { Letter, Workshop } from '../../shared/types.ts'
import { isDemoYou, personName } from '../i18n/personName.ts'
import type { Key, Vars } from '../i18n/t.ts'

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

/** What a gift's tag on Santa's list says. The demo's own player is spoken to: "Deliver your own gift!", not "Deliver to You". */
export function deliverLine(letter: Letter, w: Workshop, t: (key: Key, vars?: Vars) => string): string {
  const from = letter.from
  const person = from.kind === 'person' ? w.people.find((p) => p.id === from.personId) : undefined
  if (person && isDemoYou(person)) return t('santa.deliverYou')
  return t('santa.deliver', { name: person ? personName(person, t) : '' })
}
