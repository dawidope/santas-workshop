import { describe, expect, it } from 'vitest'
import { autopilot } from '../../shared/pilot.ts'
import { FLIGHT_STOP_MS, FLIGHT_TAIL_MS } from '../../shared/rules.ts'
import { createWorkshop } from '../../shared/reducer.ts'
import type { Flight } from '../../shared/types.ts'
import { flightMoment, flightPose } from './flightMoment.ts'
import { POLE } from './flightPath.ts'
import { autoLegStart, cruisePose, santaMoment, santaPose, SMOOTH_MS, takeoverLeg } from './santaView.ts'

const santaFlight = (o: Partial<Flight> = {}): Flight => ({
  round: 1, startsAt: 10_000, endsAt: 400_000, stops: ['MX', 'JP', 'home'], mode: 'santa', pilot: 'phone', reached: 0, movedAt: 10_000, ...o,
})

describe('santaPose', () => {
  it('stays at the pole before the first steer', () => {
    expect(santaPose({ lastSteer: null, prev: null, now: 5000, reduced: false })).toEqual(POLE)
    expect(santaPose({ lastSteer: null, prev: { x: 300, y: 200 }, now: 5000, reduced: true })).toEqual(POLE)
  })

  it('eases toward the last steer and snaps when reduced', () => {
    const lastSteer = { x: 240, y: 120, at: 1000 }
    const prev = { x: 0, y: 0 }
    expect(santaPose({ lastSteer, prev, now: 1000, reduced: false })).toEqual({ x: 0, y: 0 })
    const half = santaPose({ lastSteer, prev, now: 1000 + SMOOTH_MS / 2, reduced: false })
    expect(half.x).toBeCloseTo(120)
    expect(half.y).toBeCloseTo(60)
    expect(santaPose({ lastSteer, prev, now: 1000 + SMOOTH_MS, reduced: false })).toEqual({ x: 240, y: 120 })
    // Long after the steer, and with a clock that runs a little behind the server's, it is simply there.
    expect(santaPose({ lastSteer, prev, now: 90_000, reduced: false })).toEqual({ x: 240, y: 120 })
    expect(santaPose({ lastSteer, prev, now: 900, reduced: false })).toEqual({ x: 0, y: 0 })
    expect(santaPose({ lastSteer, prev, now: 1000, reduced: true })).toEqual({ x: 240, y: 120 })
  })

  it('is at the last steer when there is no earlier place to come from', () => {
    expect(santaPose({ lastSteer: { x: 240, y: 120, at: 1000 }, prev: null, now: 1000, reduced: false })).toEqual({ x: 240, y: 120 })
  })
})

describe('autoLegStart', () => {
  it('first auto leg starts at the last steer point', () => {
    expect(autoLegStart({ x: 410, y: 222 }, { x: 100, y: 100 })).toEqual({ x: 410, y: 222 })
  })

  it('first auto leg starts at the previous stop without any steer', () => {
    expect(autoLegStart(null, { x: 100, y: 100 })).toEqual({ x: 100, y: 100 })
  })
})

describe('takeoverLeg', () => {
  it('is nothing for a flight that was automatic from the start, and for one Santa still steers', () => {
    expect(takeoverLeg({ round: 1, startsAt: 0, endsAt: 9000, stops: ['MX'] }, null, [{ x: 1, y: 1 }])).toBeNull()
    expect(takeoverLeg({ round: 1, startsAt: 0, endsAt: 9000, stops: ['MX'], mode: 'auto' }, { x: 5, y: 5 }, [{ x: 1, y: 1 }])).toBeNull()
    expect(takeoverLeg(santaFlight(), { x: 5, y: 5 }, [{ x: 1, y: 1 }])).toBeNull()
  })

  it('is the leg to the stop reached, from the last steer or else from the stop before', () => {
    const spots = [{ x: 100, y: 100 }, { x: 900, y: 300 }, { x: 600, y: 150 }]
    const taken = santaFlight({ mode: 'auto', pilot: null, reached: 1 })
    expect(takeoverLeg(taken, { x: 410, y: 222 }, spots)).toEqual({ index: 1, from: { x: 410, y: 222 } })
    expect(takeoverLeg(taken, null, spots)).toEqual({ index: 1, from: spots[0] })
    expect(takeoverLeg({ ...taken, reached: 0 }, null, spots)).toEqual({ index: 0, from: POLE })
  })
})

describe('santaMoment', () => {
  it('counts down, then flies with no card until the first drop', () => {
    expect(santaMoment(santaFlight(), 8500)).toEqual({ phase: 'countdown', count: 2 })
    expect(santaMoment(santaFlight(), 12_000)).toEqual({ phase: 'fly', reached: 0, elapsed: 2000, card: null })
  })

  it('shows the card of the stop just dropped for FLIGHT_STOP_MS', () => {
    const f = santaFlight({ reached: 2, movedAt: 50_000 })
    expect(santaMoment(f, 50_000 + FLIGHT_STOP_MS / 2)).toMatchObject({ phase: 'fly', reached: 2, card: { index: 1, p: 0.5 } })
    expect(santaMoment(f, 50_000 + FLIGHT_STOP_MS)).toMatchObject({ phase: 'fly', reached: 2, card: null })
    // This screen's clock a little behind the server's: the card is there from its start.
    expect(santaMoment(f, 49_990)).toMatchObject({ card: { index: 1, p: 0 } })
  })

  it('comes down after the last drop and is done at endsAt', () => {
    const f = santaFlight({ reached: 3, movedAt: 60_000, endsAt: 60_000 + FLIGHT_TAIL_MS })
    expect(santaMoment(f, 60_000 + FLIGHT_TAIL_MS / 2)).toMatchObject({ phase: 'tail', q: 0.5, card: { index: 2 } })
    expect(santaMoment(f, 60_000 + FLIGHT_TAIL_MS)).toEqual({ phase: 'done' })
  })
})

describe('cruisePose', () => {
  it('keeps cruising height and a clock of its own, so a new start time changes nothing', () => {
    const a = flightPose({ phase: 'stop', index: 0, p: 0, elapsed: 0 }, santaFlight(), false)
    const b = flightPose({ phase: 'stop', index: 2, p: 0, elapsed: 6000 }, santaFlight(), false)
    expect(a.alt).toBe(0)
    const ca = cruisePose(a, 'stop', 123_456, false)
    const cb = cruisePose(b, 'stop', 123_456, false)
    expect(ca.alt).toBe(1)
    expect([ca.bob, ca.rot, ca.gallop]).toEqual([cb.bob, cb.rot, cb.gallop])
  })

  it('does not bob or gallop when motion is reduced', () => {
    const p = cruisePose(flightPose({ phase: 'stop', index: 1, p: 0.5, elapsed: 4500 }, santaFlight(), true), 'stop', 123_456, true)
    expect(p).toMatchObject({ alt: 1, bob: 0, rot: 0, gallop: 0 })
  })
})

describe('after the autopilot takes over', () => {
  it('flightMoment puts the sleigh at the stop reached, now', () => {
    const now = 77_000
    const w = createWorkshop({ code: 'PINE-42', demo: false, country: null, homeSpot: null, now: 0 })
    // The pilot's phone has been gone for longer than the grace.
    w.devices = [{ id: 'phone', role: 'santa', personId: null, online: false, lastSeen: now - 11_000 }]
    w.flight = santaFlight({ reached: 2, movedAt: 60_000 })
    const out = autopilot(w, now, 70_000)
    expect(out?.ok).toBe(true)
    const f = out!.ok ? out!.workshop.flight! : w.flight
    expect(f.mode).toBe('auto')
    expect(f.startsAt).toBe(now - 2 * FLIGHT_STOP_MS)
    expect(f.endsAt).toBe(now + FLIGHT_STOP_MS + FLIGHT_TAIL_MS)
    expect(flightMoment(f, now)).toEqual({ phase: 'stop', index: 2, p: 0, elapsed: 2 * FLIGHT_STOP_MS })
    expect(flightMoment(f, now + FLIGHT_STOP_MS - 1)).toMatchObject({ phase: 'stop', index: 2 })
    expect(flightMoment(f, now + FLIGHT_STOP_MS)).toMatchObject({ phase: 'tail' })
  })
})
