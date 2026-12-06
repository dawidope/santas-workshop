import { describe, expect, it } from 'vitest'
import { DROP_COOLDOWN_MS, DROP_RADIUS, HARD_HINT_AFTER_MS, HINT_RADIUS } from '../../shared/rules.ts'
import type { Flight } from '../../shared/types.ts'
import { clampPan, distance, dropReady, inDropRange, LEVEL_KEY, PAN_CALM, panStep, pilotedRound, readLevel, showTarget, writeLevel } from './pilotTarget.ts'

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v) },
    removeItem: (k: string) => { data.delete(k) },
    clear: () => data.clear(),
    key: () => null,
    get length() { return data.size },
  }
}

describe('distance', () => {
  it('is the straight line between two map points', () => {
    expect(distance({ x: 0, y: 0 }, { x: 30, y: 40 })).toBe(50)
    expect(distance({ x: 600, y: 0 }, { x: 600, y: 0 })).toBe(0)
  })
})

describe('showTarget', () => {
  it('easy always shows the target', () => {
    expect(showTarget('easy', 1200, 0)).toBe(true)
    expect(showTarget('easy', 0, 0)).toBe(true)
  })

  it('hard shows the target near it or after 20 s', () => {
    expect(HINT_RADIUS).toBe(160)
    expect(HARD_HINT_AFTER_MS).toBe(20_000)
    expect(showTarget('hard', 161, 19_999)).toBe(false)
    expect(showTarget('hard', 160, 19_999)).toBe(true)
    expect(showTarget('hard', 161, 20_000)).toBe(true)
  })
})

describe('dropReady', () => {
  it('drop is ready within 60 and after the cooldown', () => {
    expect(DROP_RADIUS).toBe(60)
    expect(DROP_COOLDOWN_MS).toBe(1500)
    expect(inDropRange(60)).toBe(true)
    expect(inDropRange(61)).toBe(false)
    expect(dropReady(60, 1500)).toBe(true)
    expect(dropReady(61, 1500)).toBe(false)
    expect(dropReady(60, 1499)).toBe(false)
  })

  it('drop button waits for the cooldown', () => {
    // Germany, then the Netherlands: the sleigh that dropped over Berlin is already in range of the next stop.
    const sleigh = { x: 640, y: 102 }
    const next = { x: 617, y: 102 }
    const d = distance(sleigh, next)
    expect(inDropRange(d)).toBe(true)
    expect(dropReady(d, 0)).toBe(false)
    expect(dropReady(d, 1499)).toBe(false)
    expect(dropReady(d, 1500)).toBe(true)
    // The first stop of a flight has no drop before it.
    expect(dropReady(d, Infinity)).toBe(true)
  })
})

describe('level', () => {
  it('level defaults to easy and persists', () => {
    const s = memoryStorage()
    expect(LEVEL_KEY).toBe('sw:santaLevel')
    expect(readLevel(s)).toBe('easy')
    writeLevel(s, 'hard')
    expect(s.getItem('sw:santaLevel')).toBe('hard')
    expect(readLevel(s)).toBe('hard')
    writeLevel(s, 'easy')
    expect(readLevel(s)).toBe('easy')
  })

  it('reads anything else as easy and survives a storage that throws', () => {
    const s = memoryStorage()
    s.setItem('sw:santaLevel', 'expert')
    expect(readLevel(s)).toBe('easy')
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } } as unknown as Storage
    expect(readLevel(broken)).toBe('easy')
    expect(() => writeLevel(broken, 'hard')).not.toThrow()
  })
})

describe('pilotedRound', () => {
  const flight = (over: Partial<Flight>): Flight => ({ round: 3, startsAt: 1000, endsAt: 9000, stops: ['MX', 'home'], ...over })

  it('remembers the round this device steers', () => {
    expect(pilotedRound(null, flight({ mode: 'santa', pilot: 'me' }), 'me')).toBe(3)
  })

  it('is nothing for another pilot, an auto flight or a flight from deploy #1', () => {
    expect(pilotedRound(null, flight({ mode: 'santa', pilot: 'other' }), 'me')).toBe(null)
    expect(pilotedRound(null, flight({ mode: 'auto', pilot: null }), 'me')).toBe(null)
    expect(pilotedRound(null, flight({}), 'me')).toBe(null)
  })

  it('keeps the round when the autopilot takes the same flight over', () => {
    expect(pilotedRound(3, flight({ mode: 'auto', pilot: null, startsAt: 4000 }), 'me')).toBe(3)
  })

  it('forgets it when the flight is over or another one is in the air', () => {
    expect(pilotedRound(3, null, 'me')).toBe(null)
    expect(pilotedRound(3, flight({ round: 4, mode: 'auto', pilot: null }), 'me')).toBe(null)
  })
})

describe('panStep', () => {
  // A phone 400 px wide over a map 1000 px wide.
  const V = 400
  const M = 1000

  it('leaves the map alone while the sleigh is in the calm middle', () => {
    expect(panStep(-300, 200, V, M, 16)).toBe(-300)
    expect(panStep(-300, 121, V, M, 16)).toBe(-300)
    expect(panStep(-300, 279, V, M, 16)).toBe(-300)
  })

  it('slides the map left under a sleigh near the right edge, right near the left edge', () => {
    expect(panStep(-300, 380, V, M, 16)).toBeLessThan(-300)
    expect(panStep(-300, 20, V, M, 16)).toBeGreaterThan(-300)
  })

  it('stops at the ends of the map', () => {
    expect(panStep(-599, 400, V, M, 1000)).toBe(-600)
    expect(panStep(-1, 0, V, M, 1000)).toBe(0)
  })

  it('brings a sleigh that was let go back to the calm edge and no further', () => {
    // The sleigh stays where it is on the map (x = 700 px), so on the screen it moves with the map.
    let pan = -320
    for (let i = 0; i < 600; i++) pan = panStep(pan, pan + 700, V, M, 16)
    expect(pan + 700).toBeCloseTo(V * PAN_CALM[1], 0)
    expect(panStep(-320, 380, V, M, 60_000)).toBe(-420)
  })

  it('centres a map narrower than the screen', () => {
    expect(clampPan(-50, 1000, 800)).toBe(100)
    expect(panStep(100, 990, 1000, 800, 16)).toBe(100)
  })
})
