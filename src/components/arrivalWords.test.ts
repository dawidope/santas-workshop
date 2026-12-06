import { describe, expect, it } from 'vitest'
import { base } from '../../shared/testkit.ts'
import { t, type Key, type Vars } from '../i18n/t.ts'
import { arrivalWords } from './LetterTracker.tsx'

const en = (key: Key, vars?: Vars) => t('en', key, vars)
const pl = (key: Key, vars?: Vars) => t('pl', key, vars)

describe('arrivalWords', () => {
  it('sends the child to the sleigh box when no Santa is playing', () => {
    expect(arrivalWords(en, 'Mia', base())).toBe('Mia, your gift has arrived! Find it in the sleigh box')
    expect(arrivalWords(pl, 'Zosia', base())).toBe(pl('santa.arrived', { name: 'Zosia' }))
    expect(arrivalWords(pl, 'Zosia', base())).toContain('Zosia, Twój prezent już jest!')
  })
  it('a demo has no sleigh box: only the first sentence', () => {
    const w = base()
    w.demo = true
    expect(arrivalWords(en, 'Mia', w)).toBe('Mia, your gift has arrived!')
    expect(arrivalWords(pl, 'Zosia', w)).toBe('Zosia, Twój prezent już jest!')
  })
  it('with a Santa online, Santa is bringing it', () => {
    const w = base()
    w.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
    expect(arrivalWords(en, 'Mia', w)).toBe('Mia, your gift has arrived! Santa is bringing your gift!')
  })
})
