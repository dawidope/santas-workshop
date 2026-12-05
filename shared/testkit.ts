import { expect } from 'vitest'
import { createWorkshop } from './reducer.ts'
import type { Result } from './reducer.ts'
import type { ErrorReason } from './protocol.ts'
import type { Letter, LetterStatus, Workshop } from './types.ts'

// Workshop PINE-42 at now 0: devices d1 (elf) and d2 (letters), person p_ania01 on d2.
export function base(): Workshop {
  const w = createWorkshop({ code: 'PINE-42', demo: false, country: 'PL', homeSpot: null, now: 0 })
  w.devices = [
    { id: 'd1', role: 'elf', personId: null, online: true, lastSeen: 0 },
    { id: 'd2', role: 'letters', personId: 'p_ania01', online: true, lastSeen: 0 },
  ]
  w.people = [{ id: 'p_ania01', name: 'Ania', avatar: 'fox' }]
  return w
}

// Inserts a letter from a virtual kid, using the next seq id. Mutates and returns `w`.
export function kidLetter(w: Workshop, kidId: string, status: LetterStatus, overrides: Partial<Letter> = {}): Workshop {
  w.seq += 1
  w.letters.push({
    id: 'L' + w.seq,
    from: { kind: 'kid', kidId },
    items: [{ toy: 'car', packed: false, surprise: false }],
    status,
    elfDeviceId: null,
    createdAt: 0,
    round: null,
    reindeer: 1 + (w.seq % 3),
    thanks: null,
    ...overrides,
  })
  return w
}

export function ok(r: Result): Extract<Result, { ok: true }> {
  expect(r.ok).toBe(true)
  return r as Extract<Result, { ok: true }>
}

export function why(r: Result): ErrorReason {
  expect(r.ok).toBe(false)
  return (r as Extract<Result, { ok: false }>).reason
}
