import { describe, expect, it } from 'vitest'
import { LANG_KEY, forgetFresh, freshLang, offerPolish, readStoredLang, startInLang, writeStoredLang } from './deviceLang.ts'

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k),
    clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size },
  }
}
const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } } as unknown as Storage

describe('device language', () => {
  it('is unset at first, remembers Polish, and forgets the choice for English', () => {
    const s = memory()
    expect(readStoredLang(s)).toBeNull()
    writeStoredLang(s, 'pl')
    expect(s.getItem(LANG_KEY)).toBe('pl')
    expect(readStoredLang(s)).toBe('pl')
    writeStoredLang(s, 'en')
    expect(s.getItem(LANG_KEY)).toBeNull()
    expect(readStoredLang(s)).toBeNull()
  })

  it('ignores anything else in storage, and storage that throws', () => {
    const s = memory()
    s.setItem(LANG_KEY, 'de')
    expect(readStoredLang(s)).toBeNull()
    expect(readStoredLang(broken)).toBeNull()
    expect(() => writeStoredLang(broken, 'pl')).not.toThrow()
  })

  it('offers Polish only to a Polish browser that has not chosen', () => {
    expect(offerPolish('pl', null)).toBe(true)
    expect(offerPolish('pl-PL', null)).toBe(true)
    expect(offerPolish('PL-pl', null)).toBe(true)
    expect(offerPolish('pl-PL', 'pl')).toBe(false)
    expect(offerPolish('pl-PL', 'en')).toBe(false)
    expect(offerPolish('en-US', null)).toBe(false)
    expect(offerPolish('plk', null)).toBe(false)
    expect(offerPolish(undefined, null)).toBe(false)
  })

  it('hands a fresh workshop its starting language until it is used', () => {
    startInLang('pine-42', 'pl')
    expect(freshLang('PINE-42')).toBe('pl')
    expect(freshLang('PINE-42')).toBe('pl')
    forgetFresh('PINE-42')
    expect(freshLang('PINE-42')).toBeNull()
    startInLang('STAR-23', 'en')
    expect(freshLang('STAR-23')).toBeNull()
  })
})
