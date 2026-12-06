import { describe, expect, it } from 'vitest'
import { base } from '../../shared/testkit.ts'
import type { Lang } from '../../shared/types.ts'
import { LANG_CODES, LANG_KEY, browserLang, deviceLangOf, langButtonName, readStoredLang, screenLang, watchStoredLang, writeStoredLang } from './deviceLang.ts'
import { t } from './t.ts'

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k),
    clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size },
  }
}
const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } } as unknown as Storage

describe('device language', () => {
  it('is unset at first and remembers either choice, English too', () => {
    const s = memory()
    expect(readStoredLang(s)).toBeNull()
    writeStoredLang(s, 'pl')
    expect(s.getItem(LANG_KEY)).toBe('pl')
    expect(readStoredLang(s)).toBe('pl')
    writeStoredLang(s, 'en')
    expect(s.getItem(LANG_KEY)).toBe('en')
    expect(readStoredLang(s)).toBe('en')
  })

  it('ignores anything else in storage, and storage that throws', () => {
    const s = memory()
    s.setItem(LANG_KEY, 'de')
    expect(readStoredLang(s)).toBeNull()
    expect(readStoredLang(broken)).toBeNull()
    expect(() => writeStoredLang(broken, 'pl')).not.toThrow()
    expect(() => writeStoredLang(broken, 'en')).not.toThrow()
  })

  it('keeps an explicit English choice on a Polish browser', () => {
    const s = memory()
    writeStoredLang(s, 'en')
    expect(deviceLangOf(readStoredLang(s), 'pl-PL')).toBe('en')
  })

  it('keeps an explicit Polish choice on any other browser', () => {
    const s = memory()
    writeStoredLang(s, 'pl')
    expect(deviceLangOf(readStoredLang(s), 'en-US')).toBe('pl')
    expect(deviceLangOf(readStoredLang(s), undefined)).toBe('pl')
  })

  it('uses the browser language when nothing was chosen', () => {
    expect(deviceLangOf(null, 'pl')).toBe('pl')
    expect(deviceLangOf(null, 'de-DE')).toBe('en')
    expect(deviceLangOf(null, undefined)).toBe('en')
  })

  it('reads a browser as Polish only for a pl tag', () => {
    for (const tag of ['pl', 'pl-PL', 'PL-pl', 'pl_PL']) expect(browserLang(tag), tag).toBe('pl')
    for (const tag of ['en-US', 'en', 'plk', 'de-PL', '', undefined]) expect(browserLang(tag), String(tag)).toBe('en')
  })
})

describe('watchStoredLang', () => {
  const storageEvent = (key: string | null) => Object.assign(new Event('storage'), { key })

  it('follows a change made in another tab or frame', () => {
    const target = new EventTarget()
    let stored: Lang | null = 'pl'
    const seen: (Lang | null)[] = []
    const stop = watchStoredLang(target, () => stored, (lang) => seen.push(lang))

    target.dispatchEvent(storageEvent('sw:device'))
    target.dispatchEvent(storageEvent('sw:seat:d1:PINE-42'))
    expect(seen).toEqual([])

    stored = 'en'
    target.dispatchEvent(storageEvent(LANG_KEY))
    expect(seen).toEqual(['en'])

    stored = 'pl'
    target.dispatchEvent(storageEvent('sw:lang'))
    expect(seen).toEqual(['en', 'pl'])
    stop()
  })

  it('reads again when another tab clears the whole storage', () => {
    const target = new EventTarget()
    const seen: (Lang | null)[] = []
    const stop = watchStoredLang(target, () => null, (lang) => seen.push(lang))
    target.dispatchEvent(storageEvent(null))
    expect(seen).toEqual([null])
    stop()
  })

  it('stops listening when asked to', () => {
    const target = new EventTarget()
    const seen: (Lang | null)[] = []
    const stop = watchStoredLang(target, () => 'pl', (lang) => seen.push(lang))
    stop()
    target.dispatchEvent(storageEvent(LANG_KEY))
    expect(seen).toEqual([])
  })
})

describe('screenLang', () => {
  it('ignores the workshop language', () => {
    const w = base()
    w.settings.lang = 'pl'
    expect(screenLang({ workshop: w, device: 'en' })).toBe('en')
    w.settings.lang = 'en'
    expect(screenLang({ workshop: w, device: 'pl' })).toBe('pl')
  })

  it('is the device language with no workshop state yet (full, still connecting)', () => {
    expect(screenLang({ workshop: null, device: 'pl' })).toBe('pl')
    expect(screenLang({ workshop: null, device: 'en' })).toBe('en')
  })
})

describe('langButtonName', () => {
  it('starts with the code printed on the button, then names the language in itself, on a screen in either language', () => {
    expect(LANG_CODES).toEqual({ pl: 'PL', en: 'EN' })
    for (const screen of ['pl', 'en'] as Lang[]) {
      expect(langButtonName('pl', t(screen, 'lang.pl'))).toBe('PL, Polski')
      expect(langButtonName('en', t(screen, 'lang.en'))).toBe('EN, English')
    }
  })
})
