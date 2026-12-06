import { describe, expect, it } from 'vitest'
import { base, kidLetter } from '../../shared/testkit.ts'
import type { Letter, LetterStatus, Workshop } from '../../shared/types.ts'
import { desk, emptyDeskLine } from './elfDesk.ts'

function familyLetter(w: Workshop, status: LetterStatus, overrides: Partial<Letter> = {}): Workshop {
  w.seq += 1
  w.letters.push({
    id: 'L' + w.seq, from: { kind: 'person', personId: 'p_ania01' }, items: [{ toy: 'car', packed: false, surprise: false }],
    status, elfDeviceId: null, createdAt: 0, round: null, reindeer: 1, thanks: null, ...overrides,
  })
  return w
}

const ids = (letters: Letter[]) => letters.map((l) => l.id)

describe('desk', () => {
  it('puts family letters before world letters, oldest first within each', () => {
    const w = base()
    kidLetter(w, 'mateo', 'written', { createdAt: 100 }) // L1
    kidLetter(w, 'yuki', 'written', { createdAt: 200 }) // L2
    familyLetter(w, 'written', { createdAt: 400 }) // L3
    familyLetter(w, 'written', { createdAt: 300 }) // L4
    expect(ids(desk(w, 'd1').free)).toEqual(['L4', 'L3', 'L1', 'L2'])
  })

  it('keeps the letter this elf already holds in its hands, whoever wrote it', () => {
    const w = base()
    kidLetter(w, 'mateo', 'packing', { createdAt: 100, elfDeviceId: 'd1' }) // L1
    familyLetter(w, 'written', { createdAt: 200 }) // L2
    const { mine, free } = desk(w, 'd1')
    expect(mine?.id).toBe('L1')
    expect(ids(free)).toEqual(['L2'])
  })

  it('offers a family letter left behind by an elf who went away before a newer world letter', () => {
    const w = base()
    kidLetter(w, 'mateo', 'written', { createdAt: 100 }) // L1
    familyLetter(w, 'packing', { createdAt: 300, elfDeviceId: 'gone' }) // L2
    expect(ids(desk(w, 'd1').free)).toEqual(['L2', 'L1'])
  })
})

describe('emptyDeskLine', () => {
  it("asks for a letter, or says the world's are coming", () => {
    expect(emptyDeskLine('off', 0)).toBe('elf.askLetter')
    expect(emptyDeskLine('few', 0)).toBe('elf.worldComing')
    expect(emptyDeskLine('many', 0)).toBe('elf.worldComing')
  })

  it('says nothing while another elf is packing: there is a letter, it is just taken', () => {
    expect(emptyDeskLine('off', 1)).toBeNull()
    expect(emptyDeskLine('many', 2)).toBeNull()
  })
})
