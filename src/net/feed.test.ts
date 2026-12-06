import { describe, expect, it, vi } from 'vitest'
import type { ServerMsg } from '../../shared/protocol.ts'
import type { Workshop } from '../../shared/types.ts'
import { fanOut, heldAfterState, heldAfterSteer, steerKeeper, workshopFeed, type ErrorNote } from './feed.ts'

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

describe('steer feed', () => {
  it('onSteer subscribers get each steer and one throwing subscriber does not stop others', () => {
    const got: unknown[] = []
    const subs = new Set<(s: { x: number; y: number; at: number }) => void>([
      () => { throw new Error('boom') },
      (s) => got.push(s),
    ])
    const on = workshopFeed({ state: () => {}, world: () => {}, fx: () => {}, error: () => {}, steer: (s) => fanOut(subs, s, () => {}) })
    on({ t: 'steer', x: 1, y: 2, at: 5 })
    on({ t: 'steer', x: 3, y: 4, at: 6 })
    expect(got).toEqual([{ x: 1, y: 2, at: 5 }, { x: 3, y: 4, at: 6 }])
  })

  it('lastSteer is kept only for the flight round it arrived under', () => {
    const st = { x: 1, y: 2, at: 5 }
    expect(heldAfterSteer(st, undefined)).toBeNull()
    const held = heldAfterSteer(st, 3)
    expect(held).toEqual({ steer: st, round: 3 })
    expect(heldAfterState(held, 3)).toBe(held)
    expect(heldAfterState(held, 4)).toBeNull()
    expect(heldAfterState(held, undefined)).toBeNull()
    expect(heldAfterState(null, 3)).toBeNull()
  })

  it('keeps the last steer for the round in the air, heard or sent by this device itself, without any render', () => {
    const k = steerKeeper()
    // Nothing flies: a steer has nothing to belong to.
    k.steer({ x: 1, y: 1, at: 1 })
    expect(k.get()).toBeNull()
    k.state(4)
    expect(k.get()).toBeNull()
    // Heard from the pilot...
    k.steer({ x: 10, y: 20, at: 5 })
    expect(k.get()).toEqual({ x: 10, y: 20, at: 5 })
    // ...or sent from here: the pilot never hears its own, and after a takeover it starts from the last one it sent.
    k.steer({ x: 30, y: 40, at: 6 })
    expect(k.get()).toEqual({ x: 30, y: 40, at: 6 })
    // The takeover is a new state of the same round: the steer stays.
    k.state(4)
    expect(k.get()).toEqual({ x: 30, y: 40, at: 6 })
    // The landing, or the next flight, forgets it.
    k.state(undefined)
    expect(k.get()).toBeNull()
    k.state(5)
    k.steer({ x: 7, y: 8, at: 9 })
    k.state(6)
    expect(k.get()).toBeNull()
    // A new connection starts with nothing.
    k.state(6)
    k.steer({ x: 7, y: 8, at: 9 })
    k.reset()
    expect(k.get()).toBeNull()
    k.steer({ x: 7, y: 8, at: 9 })
    expect(k.get()).toBeNull()
  })
})

describe('live feed', () => {
  it('routes `live` to its handler, and a screen without one ignores it', () => {
    const got: unknown[] = []
    const on = workshopFeed({ state: () => {}, world: () => {}, fx: () => {}, error: () => {}, live: (m) => got.push(m) })
    on({ t: 'live', sockets: 3, sent: 41, upMs: 90_000 })
    expect(got).toEqual([{ sockets: 3, sent: 41, upMs: 90_000 }])
    const f = feed()
    expect(() => f.on({ t: 'live', sockets: 3, sent: 41, upMs: 90_000 })).not.toThrow()
    expect([f.errors, f.states, f.fx]).toEqual([[], [], []])
  })

  it('ignores a message type it does not know, as older screens ignore `live`', () => {
    const f = feed()
    f.on({ t: 'someday', what: 1 } as unknown as ServerMsg)
    expect([f.errors, f.states, f.fx]).toEqual([[], [], []])
  })
})
