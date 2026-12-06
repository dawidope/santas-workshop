import { describe, expect, it } from 'vitest'
import { base, kidLetter } from '../../shared/testkit.ts'
import type { Letter, LetterStatus, Workshop } from '../../shared/types.ts'
import { deliveries, deliveryList } from './santaList.ts'

function familyLetter(w: Workshop, status: LetterStatus, overrides: Partial<Letter> = {}): Workshop {
  w.seq += 1
  w.letters.push({
    id: 'L' + w.seq, from: { kind: 'person', personId: 'p_ania01' }, items: [{ toy: 'car', packed: false, surprise: false }],
    status, elfDeviceId: null, createdAt: w.seq, round: null, reindeer: 1, thanks: null, ...overrides,
  })
  return w
}

const ids = (letters: Letter[]) => letters.map((l) => l.id)

describe('deliveryList', () => {
  it('keeps a gift that was handed over on the list while its round still has one to carry', () => {
    const w = base()
    familyLetter(w, 'delivered', { round: 1 }) // L1
    familyLetter(w, 'flown', { round: 1 }) // L2
    familyLetter(w, 'thanked', { round: 1 }) // L3
    expect(ids(deliveries(w))).toEqual(['L2'])
    expect(ids(deliveryList(w))).toEqual(['L1', 'L2', 'L3'])
  })

  it('is empty once every gift is handed over', () => {
    const w = base()
    familyLetter(w, 'delivered', { round: 1 })
    familyLetter(w, 'thanked', { round: 1 })
    expect(deliveryList(w)).toEqual([])
  })

  it('leaves out finished rounds, world letters, and the round that is in the air', () => {
    const w = base()
    familyLetter(w, 'delivered', { round: 1 }) // L1: round 1 is done
    familyLetter(w, 'flown', { round: 2 }) // L2
    kidLetter(w, 'mateo', 'flown', { round: 2 }) // L3
    familyLetter(w, 'flown', { round: 3 }) // L4: still flying
    familyLetter(w, 'in_sleigh') // L5
    w.flight = { round: 3, startsAt: 0, endsAt: 5000, stops: ['home'] }
    expect(ids(deliveryList(w))).toEqual(['L2'])
  })
})
