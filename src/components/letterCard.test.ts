import { describe, expect, it } from 'vitest'
import { base, kidLetter } from '../../shared/testkit.ts'
import type { Letter } from '../../shared/types.ts'
import { t, type Key, type Vars } from '../i18n/t.ts'
import { letterFromLine } from './LetterCard.tsx'

const EN = (key: Key, vars?: Vars) => t('en', key, vars)
const PL = (key: Key, vars?: Vars) => t('pl', key, vars)
const family = (personId: string): Letter => ({
  id: 'L9', from: { kind: 'person', personId }, items: [{ toy: 'car', packed: false, surprise: false }],
  status: 'written', elfDeviceId: null, createdAt: 0, round: null, reindeer: 1, thanks: null,
})

describe('letterFromLine', () => {
  it("names who wrote the letter on the elf's envelope", () => {
    const w = kidLetter(base(), 'daan', 'written')
    expect(letterFromLine(w.letters[0], w, EN)).toBe('Letter from Daan')
    expect(letterFromLine(family('p_ania01'), w, PL)).toBe('Od: Ania')
  })
  it('gives the demo player "Your letter", not "Letter from You"', () => {
    const w = base()
    w.demo = true
    w.people.push({ id: 'p_demoyou', name: 'You', avatar: 'penguin' })
    expect(letterFromLine(family('p_demoyou'), w, EN)).toBe('Your letter')
    expect(letterFromLine(family('p_demoyou'), w, PL)).toBe('Twój list')
  })
})
