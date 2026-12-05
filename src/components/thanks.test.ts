import { describe, expect, it } from 'vitest'
import type { Letter } from '../../shared/types.ts'
import { en } from '../i18n/en.ts'
import { hintKey, hintNeeds, plateKey, thanksHint } from './thanksHint.ts'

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
