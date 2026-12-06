import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_WAIT_MS, demoOpener, type Made } from './demoStart.ts'

/** A server whose answers come only when the test says so. */
function slowServer() {
  const answers: ((m: Made) => void)[] = []
  const open = vi.fn(() => new Promise<Made>((r) => { answers.push(r) }))
  return { open, answer: (m: Made, i = answers.length - 1) => answers[i](m) }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('demoOpener', () => {
  it('sends one request for two taps at once, and both get its answer', async () => {
    const s = slowServer()
    const start = demoOpener(s.open)
    const a = start()
    const b = start()
    expect(s.open).toHaveBeenCalledTimes(1)
    s.answer('PINE-42')
    expect(await a).toBe('PINE-42')
    expect(await b).toBe('PINE-42')
  })

  it('stops waiting after 10 s, but "try again" joins the request still on its way', async () => {
    const s = slowServer()
    const start = demoOpener(s.open)
    const first = start()
    await vi.advanceTimersByTimeAsync(DEMO_WAIT_MS - 1)
    let done = false
    void first.then(() => { done = true })
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await first).toBe('slow')
    const retry = start()
    expect(s.open).toHaveBeenCalledTimes(1)
    s.answer('STAR-77')
    expect(await retry).toBe('STAR-77')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps a demo that arrives after the cover gave up, for the next tap', async () => {
    const s = slowServer()
    const start = demoOpener(s.open)
    const first = start()
    await vi.advanceTimersByTimeAsync(DEMO_WAIT_MS)
    expect(await first).toBe('slow')
    // The server answers while the judge still looks at "Try again".
    s.answer('PINE-42')
    await vi.advanceTimersByTimeAsync(0)
    expect(await start()).toBe('PINE-42')
    expect(s.open).toHaveBeenCalledTimes(1)
    // Used once: a later start opens a new demo.
    const later = start()
    expect(s.open).toHaveBeenCalledTimes(2)
    s.answer('STAR-77')
    expect(await later).toBe('STAR-77')
  })

  it('does not keep a late failure or a demo already handed to a retry', async () => {
    const s = slowServer()
    const start = demoOpener(s.open)
    const first = start()
    await vi.advanceTimersByTimeAsync(DEMO_WAIT_MS)
    expect(await first).toBe('slow')
    s.answer(null)
    await vi.advanceTimersByTimeAsync(0)
    const second = start()
    expect(s.open).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(DEMO_WAIT_MS)
    expect(await second).toBe('slow')
    const retry = start()
    s.answer('PINE-42')
    expect(await retry).toBe('PINE-42')
    const next = start()
    expect(s.open).toHaveBeenCalledTimes(3)
    s.answer('STAR-77')
    expect(await next).toBe('STAR-77')
  })

  it('asks again once the last request has answered, also after a failure', async () => {
    const s = slowServer()
    const start = demoOpener(s.open)
    const a = start()
    s.answer(null)
    expect(await a).toBeNull()
    const b = start()
    expect(s.open).toHaveBeenCalledTimes(2)
    s.answer('rate')
    expect(await b).toBe('rate')
  })
})
