import { describe, expect, it } from 'vitest'
import { FLIGHT_STOP_MS, flightMs } from '../../shared/rules.ts'
import type { Flight } from '../../shared/types.ts'
import { flightKey, flightMoment, flightPose, flightRuns, giftsDropped } from './flightMoment.ts'

const T = 1_000_000
const flight: Flight = { round: 1, startsAt: T, endsAt: T + flightMs(2), stops: ['MX', 'home'] }

describe('flightKey', () => {
  it('stays the same for one flight and changes for a round-1 flight after New game', () => {
    expect(flightKey({ ...flight })).toBe(flightKey(flight))
    const again = { ...flight, startsAt: T + 60_000, endsAt: T + 60_000 + flightMs(2) }
    expect(flightKey(again)).not.toBe(flightKey(flight))
  })
})

describe('flightMoment', () => {
  it('counts 3, 2, 1 before the start', () => {
    expect(flightMoment(flight, T - 3000)).toEqual({ phase: 'countdown', count: 3 })
    expect(flightMoment(flight, T - 2001)).toEqual({ phase: 'countdown', count: 3 })
    expect(flightMoment(flight, T - 2000)).toEqual({ phase: 'countdown', count: 2 })
    expect(flightMoment(flight, T - 1)).toEqual({ phase: 'countdown', count: 1 })
    expect(flightMoment(flight, T - 9000)).toEqual({ phase: 'countdown', count: 3 })
  })

  it('gives each stop FLIGHT_STOP_MS, then the tail, then nothing', () => {
    expect(flightMoment(flight, T)).toMatchObject({ phase: 'stop', index: 0, p: 0 })
    expect(flightMoment(flight, T + FLIGHT_STOP_MS * 1.5)).toMatchObject({ phase: 'stop', index: 1, p: 0.5 })
    expect(flightMoment(flight, T + FLIGHT_STOP_MS * 2 + 1000)).toMatchObject({ phase: 'tail', q: 0.5 })
    expect(flightMoment(flight, flight.endsAt)).toEqual({ phase: 'done' })
  })
})

describe('flightRuns', () => {
  it('is true from the countdown to the last instant of the tail, then false for good', () => {
    expect(flightRuns(flight, T - 3000)).toBe(true)
    expect(flightRuns(flight, T + FLIGHT_STOP_MS)).toBe(true)
    expect(flightRuns(flight, flight.endsAt - 1)).toBe(true)
    expect(flightRuns(flight, flight.endsAt)).toBe(false)
    expect(flightRuns(flight, flight.endsAt + 60_000)).toBe(false)
  })
})

describe('flightPose', () => {
  it('rests the card in the middle of a stop and lands by the end of the tail', () => {
    const mid = flightPose(flightMoment(flight, T + FLIGHT_STOP_MS * 1.5), flight, false)
    expect(Math.abs(mid.cardX)).toBeLessThan(3)
    expect(mid.alt).toBe(1)
    expect(mid.drops[0]).toBe(1)
    const end = flightPose(flightMoment(flight, flight.endsAt - 1), flight, false)
    expect(end.alt).toBeCloseTo(0, 3)
  })

  it('keeps everything in place under reduced motion', () => {
    const a = flightPose(flightMoment(flight, T + 10), flight, true)
    expect(a).toMatchObject({ alt: 1, cardX: 0, bob: 0, rot: 0, travelled: 0 })
  })
})

describe('giftsDropped', () => {
  it('drops the gifts one by one, and all of a big pile with the last drawn one', () => {
    expect(giftsDropped(0.1, 2, 1)).toBe(0)
    expect(giftsDropped(0.25, 2, 1)).toBe(1)
    expect(giftsDropped(0.31, 2, 1)).toBe(2)
    expect(giftsDropped(0.31, 5, 1)).toBe(2)
    expect(giftsDropped(0.4, 5, 1)).toBe(5)
    expect(giftsDropped(0.4, 1, 0)).toBe(0)
    expect(giftsDropped(0.5, 1, 0)).toBe(1)
  })
})
