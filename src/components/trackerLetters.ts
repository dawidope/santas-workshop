import type { Letter, Person, Workshop } from '../../shared/types.ts'

/** Letters written by this person, newest first. */
export function lettersOf(w: Workshop, personId: string): Letter[] {
  return w.letters
    .filter((l) => l.from.kind === 'person' && l.from.personId === personId)
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id, undefined, { numeric: true }))
}

/** A letter that waits for the child: its gift has arrived ("Got it!") or is here to thank Santa for. */
const needsChild = (l: Letter) => l.status === 'flown' || l.status === 'delivered'

/**
 * The letters the tracker shows: every letter that waits for the child first, then the newest of the rest
 * up to `max` in all. A letter that waits for the child is never left out, even past `max`.
 */
export function trackerLetters(w: Workshop, personId: string, max: number): Letter[] {
  const all = lettersOf(w, personId)
  const first = all.filter(needsChild)
  return [...first, ...all.filter((l) => !needsChild(l)).slice(0, Math.max(0, max - first.length))]
}

/** One row of the tracker: a letter of this child, or the call for another child of this phone whose gift is here. */
export type TrackerRow = { kind: 'letter'; letter: Letter } | { kind: 'callback'; person: Person }

/**
 * The tracker top to bottom: this child's letters that wait for them first (from `trackerLetters`), then one call
 * for each other child of this phone whose gift has arrived, then this child's other letters. A small phone keeps
 * the child's own "Got it!" in view; the call is one short row under it.
 */
export function trackerRows(letters: Letter[], others: Person[]): TrackerRow[] {
  const row = (letter: Letter): TrackerRow => ({ kind: 'letter', letter })
  return [
    ...letters.filter(needsChild).map(row),
    ...others.map((person): TrackerRow => ({ kind: 'callback', person })),
    ...letters.filter((l) => !needsChild(l)).map(row),
  ]
}

/** The sleigh with this letter's gift has landed and the child has not said "Got it!" yet. */
const landed = (l: Letter, w: Workshop) => l.status === 'flown' && !(w.flight !== null && w.flight.round === l.round)

/** This person's gift has arrived and nobody has pressed "Got it!" for it: the tracker says "your gift has arrived". */
export function giftArrived(w: Workshop, personId: string): boolean {
  return lettersOf(w, personId).some((l) => landed(l, w))
}

/**
 * This person has a gift that has arrived and that Santa has not been thanked for. It is what the pink gift badge
 * on a face means: come back to this phone, something waits for you.
 */
export function giftWaiting(w: Workshop, personId: string): boolean {
  return lettersOf(w, personId).some((l) => landed(l, w) || l.status === 'delivered')
}

/**
 * Who has written on this phone. The workshop only knows who is writing now, so the phone keeps the list itself
 * (in its storage, per workshop): a gift for a child who wrote here earlier can then call that child back.
 */
export function parseWriters(raw: string | null): string[] {
  if (!raw) return []
  try {
    const list: unknown = JSON.parse(raw)
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function addWriter(writers: string[], personId: string): string[] {
  return writers.includes(personId) ? writers : [...writers, personId]
}

/** The other writers of this phone whose gift has arrived, in the order they first wrote here. */
export function othersArrived(w: Workshop, writers: string[], selectedId: string): Person[] {
  return writers
    .filter((id) => id !== selectedId)
    .map((id) => w.people.find((p) => p.id === id))
    .filter((p): p is Person => p !== undefined && giftArrived(w, p.id))
}
