import type { Letter, Workshop } from '../../shared/types.ts'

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
