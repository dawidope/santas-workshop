import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSoundId, playSound, setSoundSink, soundSink } from './sfx.ts'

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

  it('says where the sounds go now', () => {
    expect(soundSink()).toBe('local')
    setSoundSink('off')
    expect(soundSink()).toBe('off')
    setSoundSink('parent')
    expect(soundSink()).toBe('parent')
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

/** Enough of an AudioContext for unlocking: a state, resume() and the statechange event. */
class FakeAC {
  static made: FakeAC[] = []
  state = 'suspended'
  resumes = 0
  private fns: (() => void)[] = []
  constructor() { FakeAC.made.push(this) }
  resume() { this.resumes += 1; return Promise.resolve() }
  addEventListener(_type: 'statechange', fn: () => void) { this.fns.push(fn) }
  /** The browser moves the context on its own (resumed, or suspended when an iPad sleeps). */
  become(state: string) { this.state = state; for (const fn of this.fns) fn() }
}

/** A fresh copy of the module: its context lives at module level. */
async function freshSfx(withAudio = true) {
  vi.resetModules()
  FakeAC.made = []
  vi.stubGlobal('window', withAudio ? { AudioContext: FakeAC } : {})
  return import('./sfx.ts')
}

describe('unlocking audio', () => {
  it('resumes the context at every tap while it is suspended or interrupted, not only at the first', async () => {
    const sfx = await freshSfx()
    sfx.unlockAudio()
    const ac = FakeAC.made[0]
    expect(ac.resumes).toBe(1)
    ac.become('running')
    sfx.unlockAudio()
    expect(ac.resumes).toBe(1)
    // iOS after the iPad slept
    ac.become('interrupted')
    sfx.unlockAudio()
    expect(ac.resumes).toBe(2)
    ac.become('suspended')
    sfx.unlockAudio()
    expect(ac.resumes).toBe(3)
    expect(FakeAC.made).toHaveLength(1)
  })

  it('asks for a tap until the context runs, and tells its subscribers each time that changes', async () => {
    const sfx = await freshSfx()
    const heard = vi.fn()
    const off = sfx.subscribeAudio(heard)
    expect(sfx.audioNeedsTap()).toBe(true)
    sfx.unlockAudio()
    expect(sfx.audioNeedsTap()).toBe(true)
    const calls = heard.mock.calls.length
    FakeAC.made[0].become('running')
    expect(heard.mock.calls.length).toBeGreaterThan(calls)
    expect(sfx.audioNeedsTap()).toBe(false)
    FakeAC.made[0].become('suspended')
    expect(sfx.audioNeedsTap()).toBe(true)
    off()
    const after = heard.mock.calls.length
    FakeAC.made[0].become('running')
    expect(heard.mock.calls.length).toBe(after)
  })

  it('never asks for a tap in a frame whose sounds go to the page around it, or are off', async () => {
    const sfx = await freshSfx()
    const heard = vi.fn()
    sfx.subscribeAudio(heard)
    sfx.setSoundSink('parent')
    expect(sfx.audioNeedsTap()).toBe(false)
    expect(heard).toHaveBeenCalled()
    sfx.setSoundSink('off')
    expect(sfx.audioNeedsTap()).toBe(false)
    sfx.setSoundSink('local')
    expect(sfx.audioNeedsTap()).toBe(true)
  })

  it('does not ask for a tap where there is no Web Audio at all', async () => {
    const sfx = await freshSfx(false)
    expect(sfx.audioNeedsTap()).toBe(false)
    sfx.unlockAudio()
    expect(sfx.audioNeedsTap()).toBe(false)
  })
})
