import { describe, expect, it } from 'vitest'
import { base, kidLetter } from '../../shared/testkit.ts'
import type { Letter, LetterStatus, Workshop } from '../../shared/types.ts'
import { desk, deskHeadline, emptyDeskLine, takeoffLook } from './elfDesk.ts'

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

describe('takeoffLook', () => {
  it('is not full until every slot has a gift, and says how many are left', () => {
    expect(takeoffLook(1, 4)).toEqual({ full: false, left: 3 })
    expect(takeoffLook(0, 3)).toEqual({ full: false, left: 3 })
    expect(takeoffLook(2, 3)).toEqual({ full: false, left: 1 })
  })

  it('is full at the sleigh size, whatever the size', () => {
    expect(takeoffLook(4, 4)).toEqual({ full: true, left: 0 })
    expect(takeoffLook(3, 3)).toEqual({ full: true, left: 0 })
  })

  it('never counts below zero when the sleigh was made smaller after loading', () => {
    expect(takeoffLook(5, 4)).toEqual({ full: true, left: 0 })
  })
})

describe('deskHeadline', () => {
  const quiet = { sleighFull: false, flying: false, hasNext: false, worldLetters: 'few' as const, heldByOthers: 0 }

  it("calls for the takeoff when the sleigh is full, whatever is on the desk", () => {
    expect(deskHeadline({ ...quiet, sleighFull: true })).toBe('sleighFull')
    expect(deskHeadline({ ...quiet, sleighFull: true, hasNext: true })).toBe('sleighFull')
    expect(deskHeadline({ ...quiet, sleighFull: true, heldByOthers: 1 })).toBe('sleighFull')
  })

  it('does not call while a flight is in the air: the button cannot be pressed then', () => {
    expect(deskHeadline({ ...quiet, sleighFull: true, flying: true, hasNext: true })).toBe('arrived')
  })

  it('otherwise says what the desk said before', () => {
    expect(deskHeadline({ ...quiet, hasNext: true })).toBe('arrived')
    expect(deskHeadline(quiet)).toBe('worldComing')
    expect(deskHeadline({ ...quiet, worldLetters: 'off' })).toBe('askLetter')
    expect(deskHeadline({ ...quiet, heldByOthers: 1 })).toBeNull()
  })
})
