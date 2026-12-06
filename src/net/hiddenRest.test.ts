import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HIDDEN_REST_MS, embeddedFrame, hiddenRest, mayRest } from './hiddenRest.ts'

let visible: boolean
let allowed: boolean
let calls: string[]

function make() {
  return hiddenRest({
    visible: () => visible,
    mayRest: () => allowed,
    rest: () => calls.push('rest'),
    wake: () => calls.push('wake'),
  })
}
/** The page shows or hides, and the browser says so. */
function show(r: ReturnType<typeof make>, v: boolean) {
  visible = v
  r.change()
}

beforeEach(() => { vi.useFakeTimers(); visible = true; allowed = true; calls = [] })
afterEach(() => { vi.useRealTimers() })

describe('hiddenRest', () => {
  it('lets go of the socket after 5 minutes hidden, and comes back the moment the page shows', () => {
    const r = make()
    r.start()
    show(r, false)
    vi.advanceTimersByTime(HIDDEN_REST_MS - 1)
    expect(calls).toEqual([])
    vi.advanceTimersByTime(1)
    expect(calls).toEqual(['rest'])
    show(r, true)
    expect(calls).toEqual(['rest', 'wake'])
    r.stop()
  })

  it('a short look away changes nothing, and the 5 minutes start again from the next hide', () => {
    const r = make()
    r.start()
    show(r, false)
    vi.advanceTimersByTime(HIDDEN_REST_MS - 1000)
    show(r, true)
    show(r, false)
    vi.advanceTimersByTime(HIDDEN_REST_MS - 1)
    expect(calls).toEqual(['wake'])
    vi.advanceTimersByTime(1)
    expect(calls).toEqual(['wake', 'rest'])
    r.stop()
  })

  it('a page that opens hidden starts counting at once', () => {
    visible = false
    const r = make()
    r.start()
    vi.advanceTimersByTime(HIDDEN_REST_MS)
    expect(calls).toEqual(['rest'])
    r.stop()
  })

  it('keeps the socket of a screen that may not rest (the TV board)', () => {
    allowed = false
    const r = make()
    r.start()
    show(r, false)
    vi.advanceTimersByTime(HIDDEN_REST_MS * 10)
    expect(calls).toEqual([])
    r.stop()
  })

  it('a second hidden event does not restart the count', () => {
    const r = make()
    r.start()
    show(r, false)
    vi.advanceTimersByTime(HIDDEN_REST_MS - 1)
    show(r, false)
    vi.advanceTimersByTime(1)
    expect(calls).toEqual(['rest'])
    r.stop()
  })

  it('stop() leaves no timer behind', () => {
    const r = make()
    r.start()
    show(r, false)
    r.stop()
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(HIDDEN_REST_MS)
    expect(calls).toEqual([])
  })
})

describe('mayRest', () => {
  it('lets every screen rest but the board, which may be a background tab on the TV laptop', () => {
    expect(mayRest('letters', false)).toBe(true)
    expect(mayRest('elf', false)).toBe(true)
    expect(mayRest('santa', false)).toBe(true)
    expect(mayRest('board', false)).toBe(false)
  })

  it('lets any demo frame rest, the board too: hidden there means the whole demo page is hidden', () => {
    expect(mayRest('board', true)).toBe(true)
    expect(mayRest('elf', true)).toBe(true)
  })
})

describe('embeddedFrame', () => {
  it('is a demo frame only inside the demo page, not the fallback board opened in a tab of its own', () => {
    const top = { parent: null as unknown }
    top.parent = top
    const inside = { parent: top }
    // The fallback's board tab still carries ?frame=1, but nothing is around it: it plays every sound, so it stays.
    expect(embeddedFrame(true, top)).toBe(false)
    expect(mayRest('board', embeddedFrame(true, top))).toBe(false)
    expect(embeddedFrame(true, inside)).toBe(true)
    expect(mayRest('board', embeddedFrame(true, inside))).toBe(true)
    expect(embeddedFrame(false, inside)).toBe(false)
  })
})
