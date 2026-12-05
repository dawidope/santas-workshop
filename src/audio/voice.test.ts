import { afterEach, describe, expect, it, vi } from 'vitest'
import { canSpeak, pickVoice, speak, voiceLang } from './voice.ts'

const vs = [{ lang: 'es-ES', name: 'A' }, { lang: 'es-MX', name: 'B' }, { lang: 'en-US', name: 'C' }]

describe('pickVoice', () => {
  it('prefers the exact tag, then the language, then null', () => {
    expect(pickVoice(vs, 'es-MX')!.name).toBe('B')
    expect(pickVoice(vs, 'es-AR')!.name).toBe('A')
    expect(pickVoice(vs, 'ja-JP')).toBeNull()
  })
  it('finds nothing in an empty list', () => {
    expect(pickVoice([], 'en-US')).toBeNull()
  })
  it('compares tags without case, and with an underscore as on Android', () => {
    expect(pickVoice([{ lang: 'ES-mx', name: 'B' }], 'es-MX')!.name).toBe('B')
    expect(pickVoice([{ lang: 'es_MX', name: 'B' }, { lang: 'es-ES', name: 'A' }], 'es-mx')!.name).toBe('B')
  })
})

describe('canSpeak', () => {
  it('is false where there is no speech synthesis', () => {
    expect(canSpeak()).toBe(false)
  })
})

describe('speak', () => {
  const fake = (busy: boolean) => {
    const calls: string[] = []
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} })
    vi.stubGlobal('speechSynthesis', {
      speaking: busy, pending: false, getVoices: () => [{ lang: 'en-US', name: 'En' }],
      cancel: () => calls.push('cancel'), resume: () => calls.push('resume'),
      speak: (u: { text: string }) => calls.push('speak:' + u.text),
    })
    return calls
  }
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('speaks at once, without cancelling, when nothing is speaking', () => {
    const calls = fake(false)
    speak('Hi', 'en-US')
    expect(calls).toEqual(['speak:Hi'])
  })

  it('cancels what is speaking, then still speaks the new text', () => {
    vi.useFakeTimers()
    const calls = fake(true)
    speak('Hi', 'en-US')
    expect(calls).toEqual(['cancel', 'resume'])
    vi.runAllTimers()
    expect(calls).toEqual(['cancel', 'resume', 'speak:Hi'])
  })
})

describe('voiceLang', () => {
  it("says the screen's own words in Polish for a Polish workshop, else in English", () => {
    expect(voiceLang('pl')).toBe('pl-PL')
    expect(voiceLang('en')).toBe('en-US')
  })
})
