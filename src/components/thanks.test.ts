import { describe, expect, it } from 'vitest'
import type { Letter } from '../../shared/types.ts'
import { en } from '../i18n/en.ts'
import { t, type Key, type Vars } from '../i18n/t.ts'
import { hintKey, hintNeeds, plateKey, plateWords, thanksBubbleLine, thanksCardLine, thanksHint } from './thanksHint.ts'

const toy = (t: 'car' | 'ball' | 'teddy') => ({ toy: t, packed: true, surprise: false })
const letter3toys2deer: Letter = {
  id: 'L1', from: { kind: 'person', personId: 'p_ania01' }, items: [toy('car'), toy('ball'), toy('teddy')],
  status: 'delivered', elfDeviceId: null, createdAt: 0, round: 1, reindeer: 2, thanks: null,
}

describe('thanksHint', () => {
  it('accepts the exact numbers', () => expect(thanksHint(letter3toys2deer, 3, 2)).toBeNull())
  it('asks for more cookies first, then carrots', () => {
    expect(thanksHint(letter3toys2deer, 2, 2)).toBe('thanks.moreCookies')
    expect(thanksHint(letter3toys2deer, 3, 3)).toBe('thanks.fewerCarrots')
  })
  it('names each of the four ways the plate can be off', () => {
    expect(thanksHint(letter3toys2deer, 0, 2)).toBe('thanks.moreCookies')
    expect(thanksHint(letter3toys2deer, 4, 2)).toBe('thanks.fewerCookies')
    expect(thanksHint(letter3toys2deer, 3, 1)).toBe('thanks.moreCarrots')
    expect(thanksHint(letter3toys2deer, 3, 9)).toBe('thanks.fewerCarrots')
  })
  it('sorts the cookies out before the carrots', () => {
    expect(thanksHint(letter3toys2deer, 2, 5)).toBe('thanks.moreCookies')
    expect(thanksHint(letter3toys2deer, 5, 0)).toBe('thanks.fewerCookies')
  })
  it('counts a surprise as a toy', () => {
    const l: Letter = { ...letter3toys2deer, items: [toy('car'), { toy: 'ball', packed: true, surprise: true }] }
    expect(thanksHint(l, 2, 2)).toBeNull()
  })
})

describe('plate wording', () => {
  it('says how many the hint is about', () => {
    expect(hintNeeds(letter3toys2deer, 'thanks.fewerCookies')).toBe(3)
    expect(hintNeeds(letter3toys2deer, 'thanks.moreCarrots')).toBe(2)
  })
  it('has a singular for every hint', () => {
    for (const k of ['thanks.moreCookies', 'thanks.fewerCookies', 'thanks.moreCarrots', 'thanks.fewerCarrots'] as const) {
      expect(hintKey(k, 2)).toBe(k)
      expect(en).toHaveProperty(hintKey(k, 1))
      expect(en[hintKey(k, 1)]).not.toMatch(/1 (cookies|carrots)/)
    }
  })
  it('keeps the pinned hint word for word', () => expect(en['thanks.moreCookies']).toBe('Santa needs {n} cookies — count with me!'))
  it('picks the count line by number', () => {
    expect(plateKey('thanks.count', 3, 2)).toBe('thanks.count')
    expect(plateKey('thanks.count', 1, 2)).toBe('thanks.countOneCookie')
    expect(plateKey('santa.plateLeft', 3, 1)).toBe('santa.plateLeftOneCarrot')
    expect(plateKey('santa.plateLeft', 1, 1)).toBe('santa.plateLeftOneEach')
    for (const base of ['thanks.count', 'santa.plateLeft'] as const)
      for (const [c, k] of [[0, 0], [1, 3], [3, 1], [1, 1]]) expect(en).toHaveProperty(plateKey(base, c, k))
  })
})

describe('the thank-you sentences', () => {
  const EN = (key: Key, vars?: Vars) => t('en', key, vars)
  const PL = (key: Key, vars?: Vars) => t('pl', key, vars)
  const ania = { id: 'p_ania01', name: 'Ania' }
  const you = { id: 'p_demoyou', name: 'You' }

  it('counts the treats in the right number', () => {
    expect(plateWords(EN, 2, 1)).toEqual({ cookies: '2 cookies', carrots: '1 carrot for the reindeer' })
    expect(plateWords(PL, 1, 3)).toEqual({ cookies: '1 ciasteczko', carrots: '3 marchewki dla reniferów' })
  })

  it("puts the child's name on the TV's bubble, as before", () => {
    expect(thanksBubbleLine(EN, { name: 'Ania', you: false, cookies: 3, carrots: 2 })).toBe('Ania left 3 cookies and 2 carrots!')
    expect(thanksBubbleLine(PL, { name: 'Ania', you: false, cookies: 1, carrots: 1 })).toBe('Ania częstuje Mikołaja! Ciasteczka: 1, marchewki: 1')
    expect(thanksBubbleLine(EN, { name: 'Mateo', you: false, cookies: 1, carrots: null })).toBe('Mateo left 1 cookie for Santa!')
    expect(thanksBubbleLine(PL, { name: 'Mateo', you: false, cookies: 2, carrots: null })).toBe('Mateo zostawia Mikołajowi 2 ciasteczka!')
  })

  it('speaks to the demo player on the TV: "You left …", "Zostawiasz …", never "Ty częstuje"', () => {
    expect(thanksBubbleLine(EN, { name: 'You', you: true, cookies: 2, carrots: 1 })).toBe('You left 2 cookies and 1 carrot for the reindeer!')
    expect(thanksBubbleLine(PL, { name: 'Ty', you: true, cookies: 2, carrots: 1 })).toBe('Zostawiasz 2 ciasteczka i 1 marchewkę dla renifera!')
    expect(thanksBubbleLine(PL, { name: 'Ty', you: true, cookies: 5, carrots: 3 })).toBe('Zostawiasz 5 ciasteczek i 3 marchewki dla reniferów!')
    // A thank-you of cookies only is a far-away kid's, but the demo player would be spoken to there too.
    expect(thanksBubbleLine(EN, { name: 'You', you: true, cookies: 1, carrots: null })).toBe('You left 1 cookie for Santa!')
    expect(thanksBubbleLine(PL, { name: 'Ty', you: true, cookies: 2, carrots: null })).toBe('Zostawiasz Mikołajowi 2 ciasteczka!')
  })

  it("Santa's card names the child, and gives the demo player their own thank-you", () => {
    expect(thanksCardLine(EN, ania, 3, 2)).toBe('Ania left you 3 cookies and 2 carrots for the reindeer!')
    expect(thanksCardLine(EN, you, 2, 3)).toBe('Your thank-you: 2 cookies and 3 carrots for the reindeer!')
    expect(thanksCardLine(EN, you, 1, 1)).toBe('Your thank-you: 1 cookie and 1 carrot for the reindeer!')
    expect(thanksCardLine(PL, you, 2, 1)).toBe('Twoje podziękowanie: zostawiasz 2 ciasteczka i 1 marchewkę dla renifera!')
    for (const lang of [EN, PL]) expect(thanksCardLine(lang, you, 2, 2)).not.toMatch(/^(You|Ty) /)
  })
})
