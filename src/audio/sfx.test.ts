import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSoundId, playSound, setSoundSink } from './sfx.ts'

afterEach(() => {
  setSoundSink('local')
  vi.unstubAllGlobals()
})

describe('sound sink', () => {
  it('posts the sound to the page around the frame when the sink is parent', () => {
    const postMessage = vi.fn()
    vi.stubGlobal('window', { parent: { postMessage }, location: { origin: 'https://demo.test' } })
    setSoundSink('parent')
    playSound('whoosh')
    playSound('tick')
    expect(postMessage.mock.calls).toEqual([
      [{ type: 'sw-sound', id: 'whoosh' }, 'https://demo.test'],
      [{ type: 'sw-sound', id: 'tick' }, 'https://demo.test'],
    ])
  })

  it('posts nothing while the sink is local', () => {
    const postMessage = vi.fn()
    vi.stubGlobal('window', { parent: { postMessage }, location: { origin: 'https://demo.test' } })
    playSound('bell')
    expect(postMessage).not.toHaveBeenCalled()
  })

  it('posts nothing when the sink is off', () => {
    const postMessage = vi.fn()
    vi.stubGlobal('window', { parent: { postMessage }, location: { origin: 'https://demo.test' } })
    setSoundSink('off')
    playSound('tick')
    expect(postMessage).not.toHaveBeenCalled()
  })

  it('knows its own sound ids and nothing else', () => {
    expect(isSoundId('jingle')).toBe(true)
    expect(isSoundId('constructor')).toBe(false)
    expect(isSoundId(7)).toBe(false)
  })
})
