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

  it("reads a kid letter in Polish, with a Polish voice, in a Polish workshop; the greeting stays the kid's own", () => {
    const w = kidLetter(base(), 'mateo', 'written', {
      items: [{ toy: 'car', packed: false, surprise: false }, { toy: 'teddy', packed: false, surprise: false }],
    })
    const sayPl = (key: Parameters<typeof t>[1], vars?: Parameters<typeof t>[2]) => t('pl', key, vars)
    const s = letterSpeech(w.letters[0], w, sayPl, 'pl')
    expect(s.text).toBe('Mateo, 6 lat, Meksyk. Mateo chce: Autko, Miś.')
    expect(s.lang).toBe('pl-PL')
    expect(s.greeting).toEqual({ text: '¡Feliz Navidad!', lang: 'es-MX' })
  })
})
