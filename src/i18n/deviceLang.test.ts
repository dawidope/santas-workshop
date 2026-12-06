import { describe, expect, it } from 'vitest'
import { FRESH_SENDS_MAX, LANG_KEY, forgetFresh, freshLang, freshStep, offerPolish, readStoredLang, screenLang, startInLang, writeStoredLang } from './deviceLang.ts'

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

describe('screenLang', () => {
  it('is the workshop\u2019s own language once it is in', () => {
    expect(screenLang({ workshop: 'pl', fresh: null, device: null })).toBe('pl')
    expect(screenLang({ workshop: 'en', fresh: null, device: 'pl' })).toBe('en')
  })
  it('is the language a new workshop was opened in, until the server has it too', () => {
    expect(screenLang({ workshop: 'en', fresh: 'pl', device: null })).toBe('pl')
    expect(screenLang({ workshop: null, fresh: 'pl', device: null })).toBe('pl')
  })
  it('is the device\u2019s choice, else English, when there is no workshop state (full, not connected yet)', () => {
    expect(screenLang({ workshop: null, fresh: null, device: 'pl' })).toBe('pl')
    expect(screenLang({ workshop: null, fresh: null, device: null })).toBe('en')
  })
})

describe('freshStep', () => {
  const at = { fresh: 'pl', server: 'en', connected: true, sentHere: false, sends: 0 } as const
  it('has nothing to do for a workshop that was not just opened here', () => {
    expect(freshStep({ ...at, fresh: null })).toBe('none')
  })
  it('waits for the first state and for the connection', () => {
    expect(freshStep({ ...at, server: null })).toBe('wait')
    expect(freshStep({ ...at, connected: false })).toBe('wait')
  })
  it('sends the language once per connection', () => {
    expect(freshStep(at)).toBe('send')
    expect(freshStep({ ...at, sentHere: true, sends: 1 })).toBe('wait')
  })
  it('is confirmed only by the server state, and only then forgets the marker', () => {
    expect(freshStep({ ...at, sentHere: true, sends: 1, server: 'pl' })).toBe('confirm')
    expect(freshStep({ ...at, server: 'pl' })).toBe('confirm')
    // Not connected, but the state already says so.
    expect(freshStep({ ...at, connected: false, server: 'pl' })).toBe('confirm')
  })
  it('sends it once more after a reconnect when it was not applied, then gives up', () => {
    expect(FRESH_SENDS_MAX).toBe(2)
    expect(freshStep({ ...at, sentHere: false, sends: 1 })).toBe('send')
    expect(freshStep({ ...at, sentHere: true, sends: 2 })).toBe('wait')
    expect(freshStep({ ...at, sentHere: false, sends: 2 })).toBe('giveUp')
  })
})
