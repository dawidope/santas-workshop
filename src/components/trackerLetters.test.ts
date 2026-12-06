import { describe, expect, it } from 'vitest'
import { base } from '../../shared/testkit.ts'
import type { LetterStatus, Workshop } from '../../shared/types.ts'
import { applyCommand } from '../../shared/reducer.ts'
import { ok } from '../../shared/testkit.ts'
import { addWriter, giftArrived, giftWaiting, othersArrived, parseWriters, trackerLetters, trackerRows } from './trackerLetters.ts'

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

describe('giftWaiting', () => {
  it('is true only for the person whose gift has arrived', () => {
    const w = withLetters('flown', 'written')
    w.people.push({ id: 'p_tomek1', name: 'Tomek', avatar: 'owl' })
    w.letters[1].from = { kind: 'person', personId: 'p_tomek1' }
    expect(giftWaiting(w, 'p_ania01')).toBe(true)
    expect(giftWaiting(w, 'p_tomek1')).toBe(false)
    expect(giftArrived(w, 'p_ania01')).toBe(true)
  })

  it('is false while the sleigh with the gift is still in the air', () => {
    const w = withLetters('flown')
    w.flight = { round: 1, startsAt: 0, endsAt: 9000, stops: ['home'] }
    expect(giftWaiting(w, 'p_ania01')).toBe(false)
    w.flight = null
    expect(giftWaiting(w, 'p_ania01')).toBe(true)
  })

  it('stays true after "Got it!" and is false after `thank`', () => {
    let w = withLetters('flown')
    w = ok(applyCommand(w, 'd2', { type: 'deliver', letterId: 'L1' }, 10)).workshop
    expect(giftWaiting(w, 'p_ania01')).toBe(true)
    expect(giftArrived(w, 'p_ania01')).toBe(false)
    w = ok(applyCommand(w, 'd2', { type: 'thank', letterId: 'L1', cookies: 1, carrots: 1 }, 20)).workshop
    expect(w.letters[0].status).toBe('thanked')
    expect(giftWaiting(w, 'p_ania01')).toBe(false)
  })
})

describe('the writers of one phone', () => {
  it('remembers each writer once, and reads back only a list of ids', () => {
    expect(addWriter([], 'a')).toEqual(['a'])
    expect(addWriter(['a'], 'b')).toEqual(['a', 'b'])
    expect(addWriter(['a', 'b'], 'a')).toEqual(['a', 'b'])
    expect(parseWriters('["a","b"]')).toEqual(['a', 'b'])
    expect(parseWriters(null)).toEqual([])
    expect(parseWriters('{"a":1}')).toEqual([])
    expect(parseWriters('nonsense')).toEqual([])
    expect(parseWriters('["a",3]')).toEqual(['a'])
  })

  it('finds the other writers of this phone whose gift has arrived', () => {
    const w = withLetters('flown', 'flown', 'flown')
    w.people.push({ id: 'p_tomek1', name: 'Tomek', avatar: 'owl' }, { id: 'p_ola0001', name: 'Ola', avatar: 'seal' })
    w.letters[1].from = { kind: 'person', personId: 'p_tomek1' }
    w.letters[2].from = { kind: 'person', personId: 'p_ola0001' }
    // Ola never wrote on this phone; Ania is the one selected; a writer who was removed is skipped.
    expect(othersArrived(w, ['p_ania01', 'p_tomek1', 'p_gone'], 'p_ania01').map((p) => p.id)).toEqual(['p_tomek1'])
    expect(othersArrived(w, ['p_ania01', 'p_tomek1'], 'p_tomek1').map((p) => p.id)).toEqual(['p_ania01'])
  })
})

describe('trackerRows', () => {
  const tomek = { id: 'p_tomek1', name: 'Tomek', avatar: 'owl' as const }
  const rows = (w: Workshop, others = [tomek]) =>
    trackerRows(trackerLetters(w, 'p_ania01', 4), others).map((r) => (r.kind === 'letter' ? r.letter.id : `call ${r.person.id}`))

  it("puts the child's own waiting gifts first, the call for another child of this phone under them (T2)", () => {
    // Ania's gift has arrived (L1) and her next letter is being packed (L2); Tomek's gift has arrived too.
    expect(rows(withLetters('flown', 'packing'))).toEqual(['L1', 'call p_tomek1', 'L2'])
    expect(rows(withLetters('delivered', 'flown', 'written'))).toEqual(['L2', 'L1', 'call p_tomek1', 'L3'])
  })

  it('calls the other child first when nothing of this child waits for them', () => {
    expect(rows(withLetters('written', 'thanked'))).toEqual(['call p_tomek1', 'L2', 'L1'])
  })

  it('is just the letters with nobody else to call', () => {
    expect(rows(withLetters('flown', 'written'), [])).toEqual(['L1', 'L2'])
  })
})
