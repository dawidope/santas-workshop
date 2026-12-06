import { afterEach, describe, expect, it, vi } from 'vitest'
import { canSpeak, pickVoice, SAY_GAP_MS, sayNow, speak, speakAll, voiceLang } from './voice.ts'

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

describe('speakAll without a matching voice', () => {
  interface Said { text: string; lang?: string; voice?: { lang: string } }
  const fake = (voices: { lang: string; name: string }[]) => {
    const said: Said[] = []
    vi.stubGlobal('SpeechSynthesisUtterance', class { lang?: string; voice?: unknown; constructor(public text: string) {} })
    vi.stubGlobal('speechSynthesis', {
      speaking: false, pending: false, getVoices: () => voices,
      cancel: () => {}, resume: () => {}, speak: (u: Said) => said.push(u),
    })
    return said
  }
  afterEach(() => vi.unstubAllGlobals())

  it('never reads Polish with an English voice: it asks for pl-PL and lets the engine try', () => {
    const said = fake([{ lang: 'en-US', name: 'En' }])
    speakAll([{ text: 'Znajdź 3 zabawki', lang: 'pl-PL' }])
    expect(said).toHaveLength(1)
    expect(said[0].lang).toBe('pl-PL')
    expect(said[0].voice).toBeUndefined()
  })

  it('uses a Polish voice when there is one', () => {
    const said = fake([{ lang: 'en-US', name: 'En' }, { lang: 'pl-PL', name: 'Pl' }])
    speakAll([{ text: 'Znajdź 3 zabawki', lang: 'pl-PL' }])
    expect(said[0].voice).toEqual({ lang: 'pl-PL', name: 'Pl' })
  })

  it('still skips an optional greeting the device cannot say', () => {
    const said = fake([{ lang: 'en-US', name: 'En' }])
    speakAll([{ text: 'Hi', lang: 'en-US' }, { text: 'Hyvää joulua!', lang: 'fi-FI', optional: true }])
    expect(said.map((u) => u.text)).toEqual(['Hi'])
  })
})

describe('voiceLang', () => {
  it("says the screen's own words in Polish on a Polish device, else in English", () => {
    expect(voiceLang('pl')).toBe('pl-PL')
    expect(voiceLang('en')).toBe('en-US')
  })
})

describe('sayNow', () => {
  // A synth that behaves: it is speaking from `speak` until `cancel`. The silent utterance that primes iOS is left out.
  const fake = () => {
    const calls: string[] = []
    const synth = {
      speaking: false, pending: false, getVoices: () => [{ lang: 'en-US', name: 'En' }, { lang: 'pl-PL', name: 'Pl' }],
      cancel: () => { calls.push('cancel'); synth.speaking = false },
      resume: () => {},
      speak: (u: { text: string; lang: string }) => { if (u.text === '') return; calls.push(`speak:${u.text}:${u.lang}`); synth.speaking = true },
    }
    vi.stubGlobal('SpeechSynthesisUtterance', class { lang = ''; volume = 1; constructor(public text: string) {} })
    vi.stubGlobal('speechSynthesis', synth)
    return calls
  }
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('cancels at once, then speaks a moment later, in the language of the screen', () => {
    vi.useFakeTimers()
    const calls = fake()
    sayNow('Samochód', 'pl')
    expect(calls).toEqual(['cancel'])
    vi.advanceTimersByTime(SAY_GAP_MS - 1)
    expect(calls).toEqual(['cancel'])
    vi.advanceTimersByTime(1)
    expect(calls).toEqual(['cancel', 'speak:Samochód:pl-PL'])
  })

  it('three rapid taps never queue: only the last phrase is spoken, after a cancel', () => {
    vi.useFakeTimers()
    const calls = fake()
    sayNow('Car', 'en')
    vi.advanceTimersByTime(10)
    sayNow('Rocket', 'en')
    vi.advanceTimersByTime(10)
    sayNow('Puzzle', 'en')
    vi.runAllTimers()
    expect(calls).toEqual(['cancel', 'cancel', 'cancel', 'speak:Puzzle:en-US'])
  })

  it('a phrase that had started is cut off by the next one', () => {
    vi.useFakeTimers()
    const calls = fake()
    sayNow('Car', 'en')
    vi.runAllTimers()
    sayNow('Rocket', 'en')
    vi.runAllTimers()
    expect(calls).toEqual(['cancel', 'speak:Car:en-US', 'cancel', 'speak:Rocket:en-US'])
  })

  it('does nothing where the browser cannot speak', () => {
    expect(() => sayNow('Car', 'en')).not.toThrow()
  })

  it('a slower `speak` asked for earlier does not talk over it', () => {
    vi.useFakeTimers()
    const calls = fake()
    speak('Pick up to 3 toys', 'en-US')
    speak('Pick up to 3 toys', 'en-US') // busy: waits 60 ms after its cancel
    sayNow('Car', 'en')
    vi.runAllTimers()
    expect(calls.filter((c) => c.startsWith('speak:'))).toEqual(['speak:Pick up to 3 toys:en-US', 'speak:Car:en-US'])
  })
})
