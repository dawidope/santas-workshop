import { describe, expect, it } from 'vitest'
import { canSpeak, pickVoice } from './voice.ts'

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
