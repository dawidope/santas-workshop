import { describe, expect, it, vi } from 'vitest'
import type { ServerMsg } from '../../shared/protocol.ts'
import type { Workshop } from '../../shared/types.ts'
import { fanOut, workshopFeed, type ErrorNote } from './feed.ts'

function feed() {
  const errors: (ErrorNote | null)[] = []
  const states: number[] = []
  const fx: unknown[] = []
  const on = workshopFeed({
    state: (_w, now) => states.push(now),
    world: () => {},
    fx: (list) => fx.push(list),
    error: (e) => errors.push(e),
  })
  return { on, errors, states, fx }
}
const state = (now: number): ServerMsg => ({ t: 'state', now, workshop: {} as Workshop })

describe('workshopFeed', () => {
  it('clears the last error with the next state', () => {
    const f = feed()
    f.on({ t: 'error', cmdId: 'c1', reason: 'flying' })
    expect(f.errors.at(-1)).toMatchObject({ reason: 'flying', cmdId: 'c1' })
    f.on(state(5))
    expect(f.states).toEqual([5])
    expect(f.errors.at(-1)).toBeNull()
  })

  it('gives the same reason twice two different keys, so its screen hears it twice', () => {
    const f = feed()
    f.on({ t: 'error', reason: 'full' })
    f.on({ t: 'error', reason: 'full' })
    const [a, b] = f.errors as ErrorNote[]
    expect(a.reason).toBe(b.reason)
    expect(a.key).not.toBe(b.key)
    expect(a.cmdId).toBeNull()
  })

  it('leaves the error alone for acks, fx and world', () => {
    const f = feed()
    f.on({ t: 'error', reason: 'rate', cmdId: 'c2' })
    f.on({ t: 'ack', cmdId: 'c3' })
    f.on({ t: 'fx', fx: [{ kind: 'packed' }] })
    f.on({ t: 'world', world: { packedToday: 1, open: null, countries: null, recent: [] } })
    expect(f.errors).toHaveLength(1)
    expect(f.fx).toEqual([[{ kind: 'packed' }]])
  })
})

describe('fanOut', () => {
  it('calls every subscriber even when one of them throws, and logs the throw', () => {
    const log = vi.fn()
    const seen: string[] = []
    const subs = new Set<(v: number) => void>([
      (v) => seen.push(`a${v}`),
      () => { throw new Error('boom') },
      (v) => seen.push(`c${v}`),
    ])
    fanOut(subs, 7, log)
    expect(seen).toEqual(['a7', 'c7'])
    expect(log).toHaveBeenCalledTimes(1)
    expect(log.mock.calls[0][1]).toBeInstanceOf(Error)
  })
})
