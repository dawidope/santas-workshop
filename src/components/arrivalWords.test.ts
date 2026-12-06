import { describe, expect, it } from 'vitest'
import { base } from '../../shared/testkit.ts'
import { t, type Key, type Vars } from '../i18n/t.ts'
import { arrivalWords, arrivedLine, speaksArrival } from './LetterTracker.tsx'

const en = (key: Key, vars?: Vars) => t('en', key, vars)
const pl = (key: Key, vars?: Vars) => t('pl', key, vars)

const mia = { id: 'p_mia00001', name: 'Mia' }
const zosia = { id: 'p_zosia001', name: 'Zosia' }
// The demo's own player, as every demo workshop makes it.
const you = { id: 'p_demoyou', name: 'You' }

describe('arrivalWords', () => {
  it('sends the child to the sleigh box when no Santa is playing', () => {
    expect(arrivalWords(en, mia, base())).toBe('Mia, your gift has arrived! Find it in the sleigh box')
    expect(arrivalWords(pl, zosia, base())).toBe(pl('santa.arrived', { name: 'Zosia' }))
    expect(arrivalWords(pl, zosia, base())).toContain('Zosia, Twój prezent już jest!')
  })
  it('a demo has no sleigh box: only the first sentence', () => {
    const w = base()
    w.demo = true
    expect(arrivalWords(en, mia, w)).toBe('Mia, your gift has arrived!')
    expect(arrivalWords(pl, zosia, w)).toBe('Zosia, Twój prezent już jest!')
  })
  it('with a Santa online, Santa is bringing it', () => {
    const w = base()
    w.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
    expect(arrivalWords(en, mia, w)).toBe('Mia, your gift has arrived! Santa is bringing your gift!')
  })
  it('speaks to the demo player, never "You, your gift has arrived!"', () => {
    const w = base()
    w.demo = true
    expect(arrivalWords(en, you, w)).toBe('Your gift has arrived!')
    expect(arrivalWords(pl, you, w)).toBe('Twój prezent już jest!')
    w.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
    expect(arrivalWords(en, you, w)).toBe('Your gift has arrived! Santa is bringing your gift!')
    expect(arrivalWords(pl, you, w)).toBe('Twój prezent już jest! Mikołaj niesie Twój prezent!')
    // Whatever the workshop says it is, the demo player is never "You, …" or "Ty, …".
    for (const lang of [en, pl]) expect(arrivalWords(lang, you, base())).not.toMatch(/^(You|Ty),/)
  })
})

describe('arrivedLine', () => {
  it('is the card\'s "{name}, your gift has arrived!", and "Your gift has arrived!" for the demo player', () => {
    expect(arrivedLine(en, mia)).toBe('Mia, your gift has arrived!')
    expect(arrivedLine(pl, zosia)).toBe('Zosia, Twój prezent już jest!')
    expect(arrivedLine(en, you)).toBe('Your gift has arrived!')
    expect(arrivedLine(pl, you)).toBe('Twój prezent już jest!')
  })
})

describe('speaksArrival', () => {
  it('keeps quiet on its own in a demo frame whose sounds are off, as the sound sink does', () => {
    expect(speaksArrival(true, 'off')).toBe(false)
  })
  it('speaks everywhere else: a family phone, a frame that plays its sounds or hands them to the page', () => {
    expect(speaksArrival(false, 'local')).toBe(true)
    expect(speaksArrival(true, 'local')).toBe(true)
    expect(speaksArrival(true, 'parent')).toBe(true)
    expect(speaksArrival(false, 'off')).toBe(true)
  })
})
