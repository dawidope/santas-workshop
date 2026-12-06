import { describe, expect, it } from 'vitest'
import { handoverAt } from '../../shared/pilot.ts'
import { applyCommand } from '../../shared/reducer.ts'
import { DROP_COOLDOWN_MS, DROP_RADIUS, FLIGHT_TAIL_MS, HARD_HINT_AFTER_MS, HINT_RADIUS, PILOT_IDLE_MS, PILOT_START_IDLE_MS, SANTA_LEG_MAX_MS, SANTA_TAIL_MS } from '../../shared/rules.ts'
import { base, kidLetter, ok } from '../../shared/testkit.ts'
import type { Flight } from '../../shared/types.ts'
import { POLE } from './flightPath.ts'
import {
  clampPan, distance, dropReady, edgeArrow, endHold, HAND_AGAIN_MS, idleCue, inDropRange, justRetaken, lastMoveAt, LEVEL_KEY, mapPoint, moveHold, PAN_CALM, panStep, pilotedRound, pressHold, readLevel,
  restSpot, retakeStart, showTarget, STEER_EVERY_MS, steerToSend, TAKEOVER_WARN_MS, writeLevel, type Hold, type Sent,
} from './pilotTarget.ts'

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

describe('mapPoint', () => {
  it('is the map point under the finger, in map units, kept on the map', () => {
    // The map's box at (10, 100), the map slid 200 px left, 2 px a map unit.
    const box = { left: 10, top: 100 }
    expect(mapPoint(410, 300, box, -200, 2)).toEqual({ x: 300, y: 100 })
    expect(mapPoint(0, 0, box, -200, 2)).toEqual({ x: 95, y: 0 })
    expect(mapPoint(5000, 5000, box, -200, 2)).toEqual({ x: 1200, y: 600 })
    expect(mapPoint(-5000, 300, box, 0, 2)).toEqual({ x: 0, y: 100 })
  })
})

describe('the finger that holds the sleigh', () => {
  const press = (id: number, x: number, more: Partial<{ pointerType: string; button: number }> = {}) =>
    ({ id, pointerType: 'touch', button: 0, x, y: 50, left: 0, top: 0, ...more })

  it('is the last one pressed: a palm resting on the map never blocks the finger', () => {
    const palm = pressHold(null, press(1, 10))
    expect(palm).toMatchObject({ id: 1, x: 10 })
    const finger = pressHold(palm, press(2, 300))
    expect(finger).toMatchObject({ id: 2, x: 300 })
    // The palm moving or lifting changes nothing; the finger moves the sleigh.
    expect(moveHold(finger, 1, 40, 40)).toBe(finger)
    expect(endHold(finger, 1)).toBe(finger)
    expect(moveHold(finger, 2, 320, 60)).toMatchObject({ id: 2, x: 320, y: 60 })
    // Its lift, cancel or lost capture lets go.
    expect(endHold(finger, 2)).toBeNull()
    expect(endHold(null, 2)).toBeNull()
  })

  it('takes a press in the countdown too: nothing about the clock lets go of it', () => {
    // The press is taken whatever the time; the cockpit only waits for the start to place the sleigh and steer.
    const held: Hold | null = pressHold(null, press(7, 100))
    expect(held).not.toBeNull()
    expect(steerToSend({ x: 0, y: 0, at: -Infinity }, { x: 100, y: 25 }, 0, { started: false, over: false, lift: false })).toBeNull()
    expect(steerToSend({ x: 0, y: 0, at: -Infinity }, { x: 100, y: 25 }, 0, { started: true, over: false, lift: false })).toEqual({ x: 100, y: 25, at: 0 })
  })

  it('is never a mouse button other than the main one', () => {
    const held = pressHold(null, press(1, 10, { pointerType: 'mouse' }))
    expect(pressHold(held, press(2, 99, { pointerType: 'mouse', button: 2 }))).toBe(held)
    expect(pressHold(null, press(3, 99, { pointerType: 'mouse', button: 1 }))).toBeNull()
    expect(pressHold(null, press(4, 99, { pointerType: 'pen' }))).toMatchObject({ id: 4 })
  })
})

describe('steerToSend', () => {
  const flying = { started: true, over: false, lift: false }

  it('sends a tenth of a unit at most every 100 ms while the finger moves, and only a place not sent yet', () => {
    expect(STEER_EVERY_MS).toBe(100)
    let sent: Sent = { x: 0, y: 0, at: -Infinity }
    const out = steerToSend(sent, { x: 12.345, y: 6.789 }, 1000, flying)
    expect(out).toEqual({ x: 12.3, y: 6.8, at: 1000 })
    sent = out!
    expect(steerToSend(sent, { x: 50, y: 50 }, 1099, flying)).toBeNull()
    expect(steerToSend(sent, { x: 50, y: 50 }, 1100, flying)).toEqual({ x: 50, y: 50, at: 1100 })
    // A place that rounds to the one sent is not sent again.
    expect(steerToSend(sent, { x: 12.32, y: 6.81 }, 5000, flying)).toBeNull()
  })

  it('sends the lift at once, and the next frame neither repeats it nor comes sooner than 100 ms after it', () => {
    let sent: Sent = { x: 0, y: 0, at: -Infinity }
    const sends: number[] = []
    const frame = (t: number, place: { x: number; y: number }, lift = false) => {
      const out = steerToSend(sent, place, t, { ...flying, lift })
      if (out) {
        sent = out
        sends.push(t)
      }
    }
    frame(0, { x: 10, y: 10 })
    frame(40, { x: 20, y: 10 })
    // The finger lifts 40 ms after a send: its place goes now, not held back by the 100 ms.
    frame(40, { x: 21, y: 10 }, true)
    expect(sends).toEqual([0, 40])
    // The frames after it find the same place: nothing more goes, not even 100 ms later.
    for (let t = 56; t <= 400; t += 16) frame(t, { x: 21, y: 10 })
    expect(sends).toEqual([0, 40])
    // The finger presses again and moves on every frame: the 100 ms count from the lift's send.
    for (let t = 416; t < 1416; t += 16) frame(t, { x: 21 + t / 10, y: 10 })
    expect(sends.slice(2).length).toBeLessThanOrEqual(10)
    for (let i = 1; i < sends.length; i++) if (sends[i] !== 40) expect(sends[i] - sends[i - 1]).toBeGreaterThanOrEqual(STEER_EVERY_MS)
  })

  it('sends nothing before the start or after the last drop', () => {
    const sent: Sent = { x: 0, y: 0, at: -Infinity }
    expect(steerToSend(sent, { x: 5, y: 5 }, 0, { ...flying, started: false })).toBeNull()
    expect(steerToSend(sent, { x: 5, y: 5 }, 0, { ...flying, started: false, lift: true })).toBeNull()
    expect(steerToSend(sent, { x: 5, y: 5 }, 0, { ...flying, over: true })).toBeNull()
    expect(steerToSend(sent, { x: 5, y: 5 }, 0, { ...flying, over: true, lift: true })).toBeNull()
  })
})

describe('edgeArrow', () => {
  const view = { left: 0, top: 0, width: 400, height: 500 }
  it('is null while the target is inside the view, edges included', () => {
    expect(edgeArrow({ x: 200, y: 250 }, view, 40)).toBeNull()
    expect(edgeArrow({ x: 0, y: 0 }, view, 40)).toBeNull()
    expect(edgeArrow({ x: 400, y: 500 }, view, 40)).toBeNull()
  })
  it('right of the view: pinned to the right edge less the margin, pointing east', () => {
    expect(edgeArrow({ x: 900, y: 120 }, view, 40)).toEqual({ x: 360, y: 120, angle: 0 })
  })
  it('left of the view: pinned to the left edge, pointing west', () => {
    expect(edgeArrow({ x: -300, y: 300 }, view, 40)).toEqual({ x: 40, y: 300, angle: 180 })
  })
  it('above the view: pinned to the top edge, pointing up (-90 degrees)', () => {
    expect(edgeArrow({ x: 200, y: -80 }, view, 40)).toEqual({ x: 200, y: 40, angle: -90 })
  })
  it('past a corner: pinned inside the corner, pointing at the target', () => {
    expect(edgeArrow({ x: 460, y: -60 }, view, 40)).toEqual({ x: 360, y: 40, angle: -45 })
  })
  it('keeps the arrow off the other edges too, and works in a view that does not start at 0', () => {
    // Off to the right, level with the very top: the arrow stays a margin below the top edge.
    expect(edgeArrow({ x: 900, y: 105 }, { left: 100, top: 100, width: 400, height: 500 }, 40)).toEqual({ x: 460, y: 140, angle: Math.atan2(-35, 440) * 180 / Math.PI })
  })
})

describe('idleCue', () => {
  const far = 1_000_000
  it('shows the hand from the first second, before any touch', () => {
    expect(idleCue({ now: 1000, lastTouchAt: null, flightHandoverAt: far })).toEqual({ hand: true, warnIn: null })
  })
  it('hides the hand after a touch and brings it back after 5 s without one', () => {
    const t = 50_000
    expect(HAND_AGAIN_MS).toBe(5000)
    expect(idleCue({ now: t, lastTouchAt: t, flightHandoverAt: far }).hand).toBe(false)
    expect(idleCue({ now: t + 4999, lastTouchAt: t, flightHandoverAt: far }).hand).toBe(false)
    expect(idleCue({ now: t + 5000, lastTouchAt: t, flightHandoverAt: far }).hand).toBe(true)
  })
  it('counts the last 5 s before the handover down in whole seconds', () => {
    const at = 80_000
    expect(TAKEOVER_WARN_MS).toBe(5000)
    expect(idleCue({ now: at - 5001, lastTouchAt: null, flightHandoverAt: at }).warnIn).toBeNull()
    expect(idleCue({ now: at - 5000, lastTouchAt: null, flightHandoverAt: at }).warnIn).toBe(5)
    expect(idleCue({ now: at - 4001, lastTouchAt: null, flightHandoverAt: at }).warnIn).toBe(5)
    expect(idleCue({ now: at - 4000, lastTouchAt: null, flightHandoverAt: at }).warnIn).toBe(4)
    expect(idleCue({ now: at - 1, lastTouchAt: null, flightHandoverAt: at }).warnIn).toBe(1)
  })
  it('never counts below 1: the server takes over at its next tick', () => {
    expect(idleCue({ now: 80_000, lastTouchAt: null, flightHandoverAt: 80_000 }).warnIn).toBe(1)
    expect(idleCue({ now: 80_700, lastTouchAt: null, flightHandoverAt: 80_000 }).warnIn).toBe(1)
  })
})

describe('retakeStart', () => {
  const S = 3000 // FLIGHT_STOP_MS
  const spots = [{ x: 300, y: 200 }, { x: 900, y: 300 }, { x: 620, y: 150 }]
  const stops = ['BR', 'JP', 'home']
  // The reins taken back at `at` from an auto flight that started at 100_000, with the fuse `takeControl` gives.
  const retaken = (at: number, reached: number): Flight => ({
    round: 2, startsAt: 100_000, endsAt: at + (3 - reached) * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS, stops, mode: 'santa', pilot: 'me', reached, movedAt: at,
  })

  it('is null for a flight Santa has steered from the start, and after a drop', () => {
    expect(retakeStart({ round: 2, startsAt: 100_000, endsAt: 900_000, stops, mode: 'santa', pilot: 'me', reached: 0, movedAt: 100_000 }, spots, false, null)).toBeNull()
    expect(retakeStart({ round: 2, startsAt: 100_000, endsAt: 900_000, stops, mode: 'santa', pilot: 'me', reached: 0 }, spots, false, null)).toBeNull()
    // A drop 40 s in: the auto arithmetic would be far past stop 1.
    expect(retakeStart({ round: 2, startsAt: 100_000, endsAt: 900_000, stops, mode: 'santa', pilot: 'me', reached: 1, movedAt: 140_000 }, spots, false, null)).toBeNull()
    expect(retakeStart({ round: 2, startsAt: 100_000, endsAt: 900_000, stops, reached: 1, movedAt: 103_000 }, spots, false, null)).toBeNull()
  })
  it('is the stop the auto flight hovered over', () => {
    // 2 s into stop 0: there since 0.9 s; the stop has been passed (reached 1).
    expect(retakeStart(retaken(102_000, 1), spots, false, null)).toMatchObject({ x: 300, y: 200 })
    // 1.2 s into stop 1: hovering over it, not yet passed.
    expect(retakeStart(retaken(100_000 + S + 1200, 1), spots, false, null)).toMatchObject({ x: 900, y: 300 })
  })
  it('agrees with the stop boundary of stopsPassed: half a stop in, the sleigh is over the stop just passed', () => {
    for (let i = 0; i < 2; i++) expect(retakeStart(retaken(100_000 + (i + 0.5) * S, i + 1), spots, false, null)).toMatchObject(spots[i])
  })
  it('is on the way between two stops while the auto flight was travelling', () => {
    const at = retakeStart(retaken(100_000 + S + 450, 1), spots, false, null)!
    expect(at.x).toBeGreaterThan(300)
    expect(at.x).toBeLessThan(900)
    expect(at.face).toBe(1)
  })
  it('starts the first leg after a takeover where the sleigh was left', () => {
    // The autopilot took over at stop 1 with the sleigh at (500, 500); 300 ms later the reins come back.
    const from = { x: 500, y: 500 }
    const at = retakeStart(retaken(100_000 + S + 300, 1), spots, false, { index: 1, from })!
    const plain = retakeStart(retaken(100_000 + S + 300, 1), spots, false, null)!
    expect(at.y).toBeGreaterThan(plain.y)
    expect(retakeStart(retaken(100_000 + S, 1), spots, false, { index: 1, from })).toMatchObject(from)
  })
  it('with reduced motion is simply the current stop', () => {
    expect(retakeStart(retaken(100_000 + S + 450, 1), spots, true, null)).toMatchObject({ x: 900, y: 300 })
  })
  it('is null after a quick drop whose time the auto arithmetic would also count as `reached` (M-2)', () => {
    // Santa steered from the start (the fuse of the takeoff) and dropped stop 0 at 3.5 s: half a stop past it.
    const quick: Flight = { round: 2, startsAt: 100_000, endsAt: 100_000 + 3 * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS, stops, mode: 'santa', pilot: 'me', reached: 1, movedAt: 100_000 + S + 500 }
    expect(retakeStart(quick, spots, false, null)).toBeNull()
  })
})

describe('justRetaken', () => {
  // No santa online: the elf d1 takes off at 5000 and the sleigh flies on its own from 8000, to MX and JP; then a santa comes.
  function auto() {
    const w = base()
    for (const kid of ['mateo', 'yuki']) kidLetter(w, kid, 'in_sleigh')
    const flown = ok(applyCommand(w, 'd1', { type: 'takeOff' }, 5000)).workshop
    flown.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
    return flown
  }

  it("is what takeControl leaves: the reins back, nothing moved since", () => {
    const back = ok(applyCommand(auto(), 'd3', { type: 'takeControl' }, 8000 + 1200)).workshop
    expect(back.flight).toMatchObject({ mode: 'santa', reached: 0, movedAt: 9200 })
    expect(justRetaken(back.flight!)).toBe(true)
    const later = ok(applyCommand(auto(), 'd3', { type: 'takeControl' }, 8000 + 4000)).workshop
    expect(later.flight).toMatchObject({ reached: 1, movedAt: 12_000 })
    expect(justRetaken(later.flight!)).toBe(true)
  })

  it('is false after a drop, however quick, and for a flight Santa took off himself', () => {
    const back = ok(applyCommand(auto(), 'd3', { type: 'takeControl' }, 8000 + 400)).workshop
    // Dropped 1.5 s later, at 1.9 s: the auto arithmetic would have passed stop 0 too.
    const dropped = ok(applyCommand(back, 'd3', { type: 'dropGift', index: 0 }, 8000 + 1900)).workshop
    expect(dropped.flight).toMatchObject({ reached: 1, movedAt: 9900 })
    expect(justRetaken(dropped.flight!)).toBe(false)
    const own = base()
    own.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
    kidLetter(own, 'mateo', 'in_sleigh')
    const flying = ok(applyCommand(own, 'd3', { type: 'takeOff' }, 5000)).workshop
    expect(justRetaken(flying.flight!)).toBe(false)
    const quick = ok(applyCommand(flying, 'd3', { type: 'dropGift', index: 0 }, 8000 + 3500)).workshop
    expect(quick.flight!.endsAt).toBe(8000 + 3500 + SANTA_TAIL_MS)
    expect(justRetaken(quick.flight!)).toBe(false)
  })

  it('is false for a flight the clock flies', () => {
    expect(justRetaken(auto().flight!)).toBe(false)
  })
})

describe('restSpot', () => {
  const S = 3000 // FLIGHT_STOP_MS
  const spots = [{ x: 300, y: 200 }, { x: 900, y: 300 }, { x: 620, y: 150 }]
  const stops = ['BR', 'JP', 'home']
  const T = 100_000
  // Santa steers from the takeoff on; `reached` stops dropped, the last at `movedAt`.
  const steered = (reached: number, movedAt: number): Flight => ({
    round: 2, startsAt: T, endsAt: T + 3 * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS, stops, mode: 'santa', pilot: 'me', reached, movedAt,
  })
  // The reins taken back at `at` from the auto flight that started at T.
  const retaken = (at: number, reached: number): Flight => ({
    round: 2, startsAt: T, endsAt: at + (3 - reached) * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS, stops, mode: 'santa', pilot: 'me', reached, movedAt: at,
  })
  const xy = (p: { x: number; y: number }) => ({ x: p.x, y: p.y })

  it('is the last steer when it came at or after the last move', () => {
    expect(xy(restSpot(steered(1, T + 6000), spots, { x: 410, y: 250, at: T + 6000 }, false))).toEqual({ x: 410, y: 250 })
    expect(xy(restSpot(retaken(T + S + 1200, 1), spots, { x: 950, y: 320, at: T + S + 1900 }, false))).toEqual({ x: 950, y: 320 })
    expect(xy(restSpot(steered(0, T), spots, { x: 120, y: 90, at: T + 800 }, false))).toEqual({ x: 120, y: 90 })
  })

  it('after a retake with no steer since, is where the auto flight had the sleigh, not an older steer and not the pole', () => {
    const f = retaken(T + S + 1200, 1)
    expect(restSpot(f, spots, null, false)).toEqual(retakeStart(f, spots, false, null))
    expect(xy(restSpot(f, spots, null, false))).toEqual({ x: 900, y: 300 })
    // A steer from before the autopilot took over is long out of date.
    expect(xy(restSpot(f, spots, { x: 10, y: 10, at: T + S + 1199 }, false))).toEqual({ x: 900, y: 300 })
    // Taken back on the first leg: on the way from the pole, not at it.
    const early = restSpot(retaken(T + 400, 0), spots, null, false)
    expect(xy(early)).not.toEqual(xy(POLE))
    expect(early).toEqual(retakeStart(retaken(T + 400, 0), spots, false, null))
    // On the leg the autopilot started from where Santa had left the sleigh.
    const from = { x: 500, y: 500 }
    expect(restSpot(retaken(T + S + 300, 1), spots, null, false, { index: 1, from })).toEqual(retakeStart(retaken(T + S + 300, 1), spots, false, { index: 1, from }))
  })

  it('after an ordinary drop with no steer since, is the stop just dropped on, even when the drop was quick (M-2)', () => {
    // Stop 0 dropped 3.5 s in: the auto arithmetic is half a stop past it, on the way to JP.
    expect(xy(restSpot(steered(1, T + S + 500), spots, null, false))).toEqual(spots[0])
    expect(xy(restSpot(steered(1, T + S + 500), spots, { x: 290, y: 230, at: T + S + 100 }, false))).toEqual(spots[0])
    // At 4.2 s it would be over JP, the next stop to find.
    expect(xy(restSpot(steered(1, T + S + 1200), spots, null, false))).toEqual(spots[0])
    // A quick drop right after a retake is a drop too.
    const back = retaken(T + 400, 0)
    const dropped: Flight = { ...back, reached: 1, movedAt: T + 1900 }
    expect(xy(restSpot(dropped, spots, null, false))).toEqual(spots[0])
    // The last drop: over home, where the landing starts.
    expect(xy(restSpot({ ...steered(3, T + 20_000), endsAt: T + 20_000 + SANTA_TAIL_MS }, spots, null, false))).toEqual(spots[2])
  })

  it('before the first drop and with no steer, is the pole', () => {
    expect(restSpot(steered(0, T), spots, null, false)).toEqual({ x: POLE.x, y: POLE.y, face: 1 })
    // A steer of an earlier flight's round is never handed in, but one older than the start counts for nothing.
    expect(xy(restSpot(steered(0, T), spots, { x: 5, y: 5, at: T - 1 }, false))).toEqual(xy(POLE))
  })
})

describe('lastMoveAt', () => {
  it('is the later of this phone\'s own last steer and the last steer the screen holds', () => {
    expect(lastMoveAt(null, null)).toBeNull()
    expect(lastMoveAt(null, { at: 5000 })).toBe(5000)
    expect(lastMoveAt(7000, { at: 5000 })).toBe(7000)
    expect(lastMoveAt(3000, { at: 5000 })).toBe(5000)
    expect(lastMoveAt(3000, null)).toBe(3000)
  })
  it('after a reload the countdown to the reindeer counts from the held steer, not from the start (T3 minor)', () => {
    const f: Flight = { round: 1, startsAt: 8000, endsAt: 8000 + SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS, stops: ['MX'], mode: 'santa', pilot: 'me', reached: 0, movedAt: 8000 }
    // Steered 15 s in, then the page reloaded: this phone has sent nothing yet, the server handed back that steer.
    expect(handoverAt(f, lastMoveAt(null, { at: 8000 + 15_000 }))).toBe(8000 + 15_000 + PILOT_IDLE_MS)
    expect(handoverAt(f, null)).toBe(8000 + PILOT_START_IDLE_MS)
  })
})
