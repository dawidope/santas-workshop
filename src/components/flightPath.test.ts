import { describe, expect, it } from 'vitest'
import { project } from '../art/project.ts'
import type { FlightMoment } from './flightMoment.ts'
import { flightSpot, legPath, POLE, spotOf, TRAVEL } from './flightPath.ts'

const MX = project(19, -99)
const JP = project(36, 140)
const HOME = project(50, 15)
const spots = [JP, MX, HOME]
const at = (index: number, p: number): FlightMoment => ({ phase: 'stop', index, p, elapsed: (index + p) * 3000 })

describe('spotOf', () => {
  it('finds a country through its kid and home through the workshop', () => {
    expect(spotOf('MX', null)).toEqual(MX)
    expect(spotOf('home', { lat: 50, lon: 15 })).toEqual(HOME)
  })

  it('lands in the middle of Europe when the workshop has no home spot', () => {
    expect(spotOf('home', null)).toEqual(project(50, 10))
    expect(spotOf('ZZ', null)).toEqual(project(50, 10))
  })

  it('takes a stored home spot of exactly 0/0 for an unknown one', () => {
    expect(spotOf('home', { lat: 0, lon: 0 })).toEqual(project(50, 10))
  })
})

describe('flightSpot', () => {
  it('waits at the pole through the countdown', () => {
    expect(flightSpot({ phase: 'countdown', count: 2 }, spots, false)).toMatchObject(POLE)
  })

  it('leaves each place where the last stop ended and hovers once it has arrived', () => {
    expect(flightSpot(at(0, 0), spots, false)).toMatchObject(POLE)
    expect(flightSpot(at(0, TRAVEL), spots, false)).toMatchObject(JP)
    expect(flightSpot(at(0, 0.99), spots, false)).toMatchObject({ ...JP, tilt: 0 })
    const leaving = flightSpot(at(1, 0), spots, false)
    expect(leaving.x).toBeCloseTo(JP.x)
    expect(leaving.y).toBeCloseTo(JP.y)
    expect(flightSpot(at(1, 0.6), spots, false)).toMatchObject(MX)
  })

  it('bends north on the way and never leaves the map', () => {
    for (let p = 0; p <= TRAVEL; p += 0.01) {
      const s = flightSpot(at(1, p), spots, false)
      expect(s.y).toBeGreaterThanOrEqual(0)
      expect(s.y).toBeLessThanOrEqual(Math.max(JP.y, MX.y) + 1e-9)
    }
    expect(flightSpot(at(1, TRAVEL / 2), spots, false).y).toBeLessThan(Math.min(JP.y, MX.y))
  })

  it('faces the way it flies and turns round at the start of a leg', () => {
    expect(flightSpot(at(0, 0.5), spots, false).face).toBe(1) // pole -> Japan, east
    expect(flightSpot(at(1, 0), spots, false).face).toBe(1) // still as it arrived
    expect(flightSpot(at(1, 0.2), spots, false).face).toBe(-1) // Japan -> Mexico, west
    expect(flightSpot(at(2, 0.5), spots, false).face).toBe(1) // Mexico -> home, east
  })

  it('starts the leg after a takeover where the sleigh was, facing as it did', () => {
    const first = { index: 1, from: { x: 100, y: 400 }, face: 1 }
    const leaving = flightSpot(at(1, 0), spots, false, first)
    expect(leaving.x).toBeCloseTo(100)
    expect(leaving.y).toBeCloseTo(400)
    expect(leaving.face).toBe(1)
    // (100, 400) lies west of Mexico: the team does not turn round for this leg, and hovers as it flew.
    expect(flightSpot(at(1, 0.2), spots, false, first).face).toBe(1)
    expect(flightSpot(at(1, 0.6), spots, false, first)).toMatchObject({ ...MX, face: 1 })
    // The legs before and after it are the route's own.
    expect(flightSpot(at(0, 0), spots, false, first)).toMatchObject(POLE)
    const next = flightSpot(at(2, 0), spots, false, first)
    expect(next.x).toBeCloseTo(MX.x)
    expect(next.y).toBeCloseTo(MX.y)
  })

  it('stays where it landed after the last stop', () => {
    expect(flightSpot({ phase: 'tail', q: 0.5, elapsed: 10000 }, spots, false)).toMatchObject({ ...HOME, face: 1 })
  })

  it('does not travel under reduced motion: it is simply at the current stop', () => {
    expect(flightSpot(at(1, 0), spots, true)).toMatchObject({ ...MX, face: -1, tilt: 0, along: 1 })
    expect(flightSpot(at(1, 0.1), spots, true)).toMatchObject(MX)
  })

  it('has nowhere to go without stops', () => {
    expect(flightSpot(at(0, 0.5), [], false)).toMatchObject(POLE)
  })
})

describe('legPath', () => {
  it('draws one curve from place to place', () => {
    expect(legPath(JP, MX)).toMatch(/^M1066\.7 173\.3Q[\d.]+ [\d.]+ 270 248\.9$/)
  })
})
