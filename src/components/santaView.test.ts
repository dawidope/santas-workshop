import { describe, expect, it } from 'vitest'
import { autopilot } from '../../shared/pilot.ts'
import { FLIGHT_STOP_MS, FLIGHT_TAIL_MS } from '../../shared/rules.ts'
import { createWorkshop } from '../../shared/reducer.ts'
import type { Flight } from '../../shared/types.ts'
import { flightMoment, flightPose } from './flightMoment.ts'
import { POLE } from './flightPath.ts'
import { base } from '../../shared/testkit.ts'
import { t as tt } from '../i18n/t.ts'
import { autoLegStart, cruisePose, firstLegFrom, holdLastMark, landingSpot, longestWord, pilotBlockTop, pilotStrip, santaMoment, santaPose, SMOOTH_MS, steerHintKey, takeoverLeg, TV_STEER_HINT_MS, tvSteerHint } from './santaView.ts'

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

describe('santaPose after a retake', () => {
  it('waits where the auto flight left the sleigh until the first steer', () => {
    const rest = { x: 700, y: 210 }
    expect(santaPose({ lastSteer: null, prev: null, now: 5000, reduced: false, rest })).toEqual(rest)
    expect(santaPose({ lastSteer: null, prev: null, now: 5000, reduced: true, rest })).toEqual(rest)
    // The first steer glides from there.
    const half = santaPose({ lastSteer: { x: 800, y: 310, at: 6000 }, prev: rest, now: 6000 + SMOOTH_MS / 2, reduced: false, rest })
    expect(half.x).toBeCloseTo(750)
    expect(half.y).toBeCloseTo(260)
  })
})

describe('pilotStrip', () => {
  const t = (k: string) => (k === 'flight.santa' ? 'Santa' : k)
  const room = () => {
    const w = base()
    w.devices.push({ id: 'phone', role: 'santa', personId: 'p_ania01', online: true, lastSeen: 0 })
    return w
  }

  it('is nothing for a flight the clock flies', () => {
    expect(pilotStrip(room(), santaFlight({ mode: 'auto', pilot: null }), 20_000, t)).toBeNull()
    expect(pilotStrip(room(), { round: 1, startsAt: 10_000, endsAt: 400_000, stops: ['MX'] }, 20_000, t)).toBeNull()
  })

  it('names the pilot, their animal and the stop they are looking for', () => {
    expect(pilotStrip(room(), santaFlight(), 20_000, t)).toEqual({ avatar: 'fox', name: 'Ania', stop: 'MX', you: false, santa: true })
    expect(pilotStrip(room(), santaFlight({ reached: 2 }), 20_000, t)).toEqual({ avatar: 'fox', name: 'Ania', stop: 'home', you: false, santa: true })
  })

  it('is nothing once the last gift is dropped, through the countdown and after the landing', () => {
    expect(pilotStrip(room(), santaFlight({ reached: 3 }), 20_000, t)).toBeNull()
    expect(pilotStrip(room(), santaFlight(), 9_999, t)).toBeNull()
    expect(pilotStrip(room(), santaFlight(), 400_000, t)).toBeNull()
  })

  it('says "Santa" when the pilot phone has picked nobody, or is not known', () => {
    const w = room()
    w.devices[2].personId = null
    expect(pilotStrip(w, santaFlight(), 20_000, t)).toEqual({ avatar: null, name: 'Santa', stop: 'MX', you: false, santa: true })
    expect(pilotStrip(base(), santaFlight(), 20_000, t)).toEqual({ avatar: null, name: 'Santa', stop: 'MX', you: false, santa: false })
  })
})

describe('tvSteerHint', () => {
  it('waits four seconds from the start', () => {
    expect(TV_STEER_HINT_MS).toBe(4000)
    expect(tvSteerHint(null, santaFlight(), 10_000 + 3999)).toBe(false)
    expect(tvSteerHint(null, santaFlight(), 10_000 + 4000)).toBe(true)
    expect(tvSteerHint(null, santaFlight(), 9_000)).toBe(false)
  })

  it('goes away for four seconds after every steer', () => {
    expect(tvSteerHint(30_000, santaFlight(), 33_999)).toBe(false)
    expect(tvSteerHint(30_000, santaFlight(), 34_000)).toBe(true)
  })

  it('counts a drop or a retake as a move too', () => {
    expect(tvSteerHint(null, santaFlight({ reached: 1, movedAt: 30_000 }), 33_999)).toBe(false)
    expect(tvSteerHint(12_000, santaFlight({ reached: 1, movedAt: 30_000 }), 34_000)).toBe(true)
  })

  it('never shows on a flight the clock flies, or once every gift is dropped', () => {
    expect(tvSteerHint(null, santaFlight({ mode: 'auto', pilot: null }), 60_000)).toBe(false)
    expect(tvSteerHint(null, santaFlight({ reached: 3 }), 60_000)).toBe(false)
    expect(tvSteerHint(null, santaFlight(), 400_000)).toBe(false)
  })
})

describe('steerHintKey', () => {
  it('asks Santa to slide a finger in a family workshop, to steer on the phone in the demo, where a mouse steers (M-5)', () => {
    expect(steerHintKey(false)).toBe('flight.steerHint')
    expect(steerHintKey(true)).toBe('flight.steerHintDemo')
    expect(tt('en', steerHintKey(true))).toBe('Santa, steer the sleigh on the phone!')
    expect(tt('pl', steerHintKey(true))).toBe('Mikołaju, steruj saniami na telefonie!')
    expect(tt('en', steerHintKey(false))).toBe('Santa, slide your finger on your phone!')
  })
})

describe('holdLastMark', () => {
  const WJ = '\u2060'
  it('ties the last mark to the word before it', () => {
    expect(holdLastMark('Frohe Weihnachten!')).toBe(`Frohe Weihnachten${WJ}!`)
    expect(holdLastMark('Ready?')).toBe(`Ready${WJ}?`)
    expect(holdLastMark('¡Feliz Navidad!')).toBe(`¡Feliz Navidad${WJ}!`)
  })

  it('leaves everything else alone', () => {
    expect(holdLastMark('God jul')).toBe('God jul')
    expect(holdLastMark('')).toBe('')
    expect(holdLastMark('!')).toBe('!')
    expect(holdLastMark(`Hi${WJ}!`)).toBe(`Hi${WJ}!`)
  })
})

describe('landingSpot', () => {
  const from = { x: 200, y: 400 }
  const home = { x: 660, y: 130 }
  it('starts where the last gift was dropped and ends over the house', () => {
    expect(landingSpot(from, home, 0, false)).toEqual(from)
    expect(landingSpot(from, home, 1, false)).toEqual(home)
    const mid = landingSpot(from, home, 0.3, false)
    expect(mid.x).toBeGreaterThan(200)
    expect(mid.x).toBeLessThan(660)
  })

  it('is over the house well before the tail ends, and at once with reduced motion', () => {
    expect(landingSpot(from, home, 0.6, false)).toEqual(home)
    expect(landingSpot(from, home, 0, true)).toEqual(home)
  })
})

describe('longestWord', () => {
  it('counts the letters of the longest word', () => {
    expect(longestWord('Frohe Weihnachten!')).toBe(12)
    expect(longestWord('God jul!')).toBe(4)
    expect(longestWord('')).toBe(0)
  })
})

describe('pilotStrip for the demo player and a lone elf', () => {
  const t = (k: string) => (k === 'flight.santa' ? 'Santa' : k === 'demo.you' ? 'You' : k)

  it('marks the demo player, whose strip speaks to "you"', () => {
    const w = base()
    w.people.push({ id: 'p_demoyou', name: 'You', avatar: 'reindeer' })
    w.devices.push({ id: 'phone', role: 'santa', personId: 'p_demoyou', online: true, lastSeen: 0 })
    expect(pilotStrip(w, santaFlight(), 20_000, t)).toEqual({ avatar: 'reindeer', name: 'You', stop: 'MX', you: true, santa: true })
  })

  it('knows a pilot who is not a santa phone: the elf that flies it alone', () => {
    const w = base()
    expect(pilotStrip(w, santaFlight({ pilot: 'd1', by: 'd1' }), 20_000, t)).toMatchObject({ name: 'Santa', santa: false })
  })
})

describe('pilotBlockTop', () => {
  it('keeps the strip at the bottom for a place in the north', () => {
    expect(pilotBlockTop({ x: 633, y: 111 })).toBe(false) // Poland
    expect(pilotBlockTop({ x: 270, y: 249 })).toBe(false) // Mexico
  })

  it('moves it to the top for a place its band would cover', () => {
    expect(pilotBlockTop({ x: 440, y: 350 })).toBe(true) // Brazil
    expect(pilotBlockTop({ x: 405, y: 415 })).toBe(true) // Buenos Aires
    expect(pilotBlockTop({ x: 661, y: 413 })).toBe(true) // Cape Town
  })

  it('leaves it at the bottom for a place beside the block', () => {
    expect(pilotBlockTop({ x: 1183, y: 437 })).toBe(false) // New Zealand, at the map's edge
  })
})

describe('firstLegFrom', () => {
  const auto = santaFlight({ mode: 'auto', pilot: null, reached: 1, movedAt: 50_000 })
  const rested = { round: 1, movedAt: 50_000, spot: { x: 700, y: 210 } }

  it('is the last steer when Santa never took the reins back', () => {
    expect(firstLegFrom(auto, { x: 1, y: 2, at: 40_000 }, null)).toEqual({ x: 1, y: 2, at: 40_000 })
    expect(firstLegFrom(auto, null, null)).toBeNull()
  })

  it('is where the sleigh rested after a retake with no steer since', () => {
    expect(firstLegFrom(auto, { x: 1, y: 2, at: 40_000 }, rested)).toEqual({ x: 700, y: 210 })
    expect(firstLegFrom(auto, null, rested)).toEqual({ x: 700, y: 210 })
  })

  it('is the steer when he steered after the retake', () => {
    expect(firstLegFrom(auto, { x: 1, y: 2, at: 50_000 }, rested)).toEqual({ x: 1, y: 2, at: 50_000 })
    expect(firstLegFrom(auto, { x: 1, y: 2, at: 51_000 }, rested)).toEqual({ x: 1, y: 2, at: 51_000 })
  })

  it('forgets a rest of another flight, or of before a later drop', () => {
    expect(firstLegFrom(auto, { x: 1, y: 2, at: 40_000 }, { ...rested, round: 2 })).toEqual({ x: 1, y: 2, at: 40_000 })
    expect(firstLegFrom({ ...auto, movedAt: 60_000 }, { x: 1, y: 2, at: 40_000 }, rested)).toEqual({ x: 1, y: 2, at: 40_000 })
  })
})
