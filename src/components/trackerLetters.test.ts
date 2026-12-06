import { describe, expect, it } from 'vitest'
import { base } from '../../shared/testkit.ts'
import type { LetterStatus, Workshop } from '../../shared/types.ts'
import { trackerLetters } from './trackerLetters.ts'

/** Ania's letters, oldest first: L1 written at 100, L2 at 200 and so on. */
function withLetters(...statuses: LetterStatus[]): Workshop {
  const w = base()
  statuses.forEach((status, i) => {
    w.seq += 1
    w.letters.push({
      id: 'L' + w.seq, from: { kind: 'person', personId: 'p_ania01' }, items: [{ toy: 'car', packed: false, surprise: false }],
      status, elfDeviceId: null, createdAt: (i + 1) * 100, round: status === 'flown' ? 1 : null, reindeer: 1, thanks: null,
    })
  })
  return w
}

const ids = (w: Workshop, max = 4) => trackerLetters(w, 'p_ania01', max).map((l) => l.id)

describe('trackerLetters', () => {
  it('shows the newest letters when none needs the child', () => {
    expect(ids(withLetters('thanked', 'thanked', 'written', 'written', 'packing', 'in_sleigh'))).toEqual(['L6', 'L5', 'L4', 'L3'])
  })

  it('puts arrived and delivered letters first and never drops them for newer ones', () => {
    const w = withLetters('flown', 'delivered', 'thanked', 'written', 'written', 'packing')
    expect(ids(w)).toEqual(['L2', 'L1', 'L6', 'L5'])
  })

  it('shows every letter that needs the child, even past the cap', () => {
    const w = withLetters('flown', 'delivered', 'flown', 'delivered', 'flown', 'written')
    expect(ids(w)).toEqual(['L5', 'L4', 'L3', 'L2', 'L1'])
  })

  it('leaves out other people\'s letters', () => {
    const w = withLetters('flown', 'written')
    w.letters[0].from = { kind: 'person', personId: 'p_other01' }
    expect(ids(w)).toEqual(['L2'])
  })
})
