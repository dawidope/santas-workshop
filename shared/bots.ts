import { TOYS } from './catalog.ts'
import { KIDS } from './kids.ts'
import type { Fx } from './protocol.ts'
import { prune } from './reducer.ts'
import type { Result } from './reducer.ts'
import { FAMILY_ACTIVE_MS, KID_DELAY, KID_QUEUE_MAX, RECENT_KIDS } from './rules.ts'
import { queueCount } from './reducer.ts'
import type { Letter, Workshop } from './types.ts'

// Pure: returns null when nothing changed, otherwise a new workshop (version + 1) and fx.
export function botTick(w: Workshop, now: number, random: () => number): Result | null {
  const next = structuredClone(w)
  const fx: Fx[] = []
  let changed = false

  // 1. Landing
  if (next.flight && now >= next.flight.endsAt) {
    const round = next.flight.round
    const thanked: Fx[] = []
    for (const l of next.letters) {
      if (l.from.kind === 'kid' && l.round === round && l.status === 'flown') {
        l.status = 'thanked'
        l.thanks = { cookies: l.items.length, carrots: l.reindeer }
        thanked.push({ kind: 'thanked', letterId: l.id })
      }
    }
    fx.push({ kind: 'landed' }, ...thanked)
    next.flight = null
    changed = true
  }

  // 2. Scheduling
  if (next.settings.worldLetters === 'off') {
    if (next.nextKidAt !== null) {
      next.nextKidAt = null
      changed = true
    }
  } else {
    if (queueCount(next) < KID_QUEUE_MAX && next.nextKidAt === null) {
      const family = next.lastFamilyLetterAt !== null && now - next.lastFamilyLetterAt < FAMILY_ACTIVE_MS
      const many = next.settings.worldLetters === 'many'
      const [lo, hi] = family
        ? (many ? KID_DELAY.familyMany : KID_DELAY.familyFew)
        : (many ? KID_DELAY.many : KID_DELAY.few)
      next.nextKidAt = now + lo + Math.floor(random() * (hi - lo))
      changed = true
    }

    // 3. Arrival
    if (next.nextKidAt !== null && now >= next.nextKidAt) {
      next.nextKidAt = null
      changed = true
      if (queueCount(next) < KID_QUEUE_MAX) {
        const pool = KIDS.filter((k) => !next.recentKids.includes(k.id))
        const kid = pool[Math.floor(random() * pool.length)]
        const toys = TOYS.map((t) => t.id)
        const count = 1 + Math.floor(random() * 3)
        const items: Letter['items'] = []
        for (let i = 0; i < count; i++) {
          const toy = toys.splice(Math.floor(random() * toys.length), 1)[0]
          items.push({ toy, packed: false, surprise: false })
        }
        const reindeer = 1 + Math.floor(random() * 3)
        next.seq += 1
        const letter: Letter = {
          id: 'L' + next.seq, from: { kind: 'kid', kidId: kid.id }, items,
          status: 'written', elfDeviceId: null, createdAt: now, round: null, reindeer, thanks: null,
        }
        next.letters.push(letter)
        next.recentKids = [kid.id, ...next.recentKids].slice(0, RECENT_KIDS)
        fx.push({ kind: 'newLetter', letterId: letter.id })
        prune(next)
      }
    }
  }

  if (!changed) return null
  next.version += 1
  next.updatedAt = now
  return { ok: true, workshop: next, fx }
}
