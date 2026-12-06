import { describe, expect, it } from 'vitest'
import { base, kidLetter } from '../../shared/testkit.ts'
import type { Letter } from '../../shared/types.ts'
import { t } from '../i18n/t.ts'
import { letterSpeech } from './letterSpeech.ts'

const say = (key: Parameters<typeof t>[1], vars?: Parameters<typeof t>[2]) => t('en', key, vars)

describe('letterSpeech', () => {
  it('reads a kid letter in English, then offers the greeting in the kid\'s own language', () => {
    const w = kidLetter(base(), 'mateo', 'written', {
      items: [{ toy: 'car', packed: false, surprise: false }, { toy: 'teddy', packed: false, surprise: false }],
    })
    const s = letterSpeech(w.letters[0], w, say, 'en')
    expect(s.text).toBe('Mateo, age 6, from Mexico. Mateo wants: Car, Teddy bear.')
    expect(s.lang).toBe('en-US')
    expect(s.greeting).toEqual({ text: '¡Feliz Navidad!', lang: 'es-MX' })
  })

  it('says "the" before the Netherlands in English', () => {
    const w = kidLetter(base(), 'daan', 'written')
    expect(letterSpeech(w.letters[0], w, say, 'en').text).toBe('Daan, age 8, from the Netherlands. Daan wants: Car.')
  })

  it('says the native script for the greeting when the kid has one', () => {
    const w = kidLetter(base(), 'yuki', 'written')
    expect(letterSpeech(w.letters[0], w, say, 'en').greeting).toEqual({ text: 'メリークリスマス', lang: 'ja-JP' })
  })

  it('reads a family letter with no greeting, and a surprise as "Surprise"', () => {
    const w = base()
    const letter: Letter = {
      id: 'L1', from: { kind: 'person', personId: 'p_ania01' }, items: [{ toy: 'ball', packed: false, surprise: true }],
      status: 'written', elfDeviceId: null, createdAt: 0, round: null, reindeer: 1, thanks: null,
    }
    const s = letterSpeech(letter, w, say, 'en')
    expect(s.text).toBe('A letter from Ania. Ania wants: Surprise.')
    expect(s.greeting).toBeNull()
  })

  it("reads the demo player's own letter to them, never \"A letter from You. You wants\"", () => {
    const w = base()
    w.demo = true
    w.people.push({ id: 'p_demoyou', name: 'You', avatar: 'penguin' })
    const letter: Letter = {
      id: 'L1', from: { kind: 'person', personId: 'p_demoyou' },
      items: [{ toy: 'teddy', packed: false, surprise: false }, { toy: 'train', packed: false, surprise: false }],
      status: 'written', elfDeviceId: null, createdAt: 0, round: null, reindeer: 1, thanks: null,
    }
    expect(letterSpeech(letter, w, say, 'en').text).toBe('Your letter to Santa. You want: Teddy bear, Train.')
    const sayPl = (key: Parameters<typeof t>[1], vars?: Parameters<typeof t>[2]) => t('pl', key, vars)
    expect(letterSpeech(letter, w, sayPl, 'pl').text).toBe('Twój list do Mikołaja. Chcesz: Miś, Pociąg.')
  })

  it('speech uses the device language', () => {
    // A Polish device in a workshop whose old `settings.lang` says English: the device's language speaks,
    // and the kid's greeting stays in the kid's own language.
    const w = kidLetter(base(), 'mateo', 'written', {
      items: [{ toy: 'car', packed: false, surprise: false }, { toy: 'teddy', packed: false, surprise: false }],
    })
    w.settings.lang = 'en'
    const sayPl = (key: Parameters<typeof t>[1], vars?: Parameters<typeof t>[2]) => t('pl', key, vars)
    const s = letterSpeech(w.letters[0], w, sayPl, 'pl')
    expect(s.text).toBe('Mateo, 6 lat, Meksyk. Mateo chce: Autko, Miś.')
    expect(s.lang).toBe('pl-PL')
    expect(s.greeting).toEqual({ text: '¡Feliz Navidad!', lang: 'es-MX' })

    // And the other way round: an English device in a workshop that once was Polish.
    w.settings.lang = 'pl'
    const e = letterSpeech(w.letters[0], w, say, 'en')
    expect(e.text).toBe('Mateo, age 6, from Mexico. Mateo wants: Car, Teddy bear.')
    expect(e.lang).toBe('en-US')
    expect(e.greeting).toEqual({ text: '¡Feliz Navidad!', lang: 'es-MX' })
  })
})
