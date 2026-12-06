import { flightMode } from '../../shared/pilot.ts'
import { FLIGHT_STOP_MS } from '../../shared/rules.ts'
import type { Flight } from '../../shared/types.ts'
import { flightMoment, flightPose, type FlightMoment, type FlightPose } from './flightMoment.ts'
import { POLE, type Spot } from './flightPath.ts'

/** How long the sleigh on a watching screen takes to reach the place the pilot's phone last named. */
export const SMOOTH_MS = 120
/** The sleigh climbs to cruising height in this long after the start, as an automatic flight does. */
const RISE_MS = 900

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)

/**
 * Where a watching screen draws the sleigh Santa steers. Before the first steer it is over the pole. After
 * one it glides from `prev`, where it was drawn when that steer arrived, to the steer in `SMOOTH_MS`;
 * `reduced` (reduced motion) is exactly the steer. `now` and `lastSteer.at` are on the same clock.
 */
export function santaPose(o: { lastSteer: { x: number; y: number; at: number } | null; prev: { x: number; y: number } | null; now: number; reduced: boolean }): { x: number; y: number } {
  const to = o.lastSteer
  if (!to) return { x: POLE.x, y: POLE.y }
  if (o.reduced || !o.prev) return { x: to.x, y: to.y }
  const u = clamp01((o.now - to.at) / SMOOTH_MS)
  return { x: o.prev.x + (to.x - o.prev.x) * u, y: o.prev.y + (to.y - o.prev.y) * u }
}

/** After a takeover, the first automatic leg starts at the last steer, or at the stop before when there was none. */
export function autoLegStart(lastSteer: { x: number; y: number } | null, prevStop: { x: number; y: number }): { x: number; y: number } {
  return lastSteer ? { x: lastSteer.x, y: lastSteer.y } : { x: prevStop.x, y: prevStop.y }
}

/**
 * The leg the autopilot flies first in a flight it took over from Santa: to the stop `reached`, from where
 * the sleigh was. Null for a flight Santa still steers and for one that was automatic from the start
 * (only a flight that began as Santa's carries `reached`).
 */
export function takeoverLeg(flight: Flight, lastSteer: { x: number; y: number } | null, spots: Spot[]): { index: number; from: Spot } | null {
  if (flightMode(flight) !== 'auto' || flight.reached === undefined) return null
  const index = Math.min(Math.max(0, flight.reached), spots.length)
  return { index, from: autoLegStart(lastSteer, index === 0 ? POLE : spots[index - 1]) }
}

/** Where a flight Santa steers is at one instant of the server clock. */
export type SantaMoment =
  | { phase: 'countdown'; count: number }
  /** `reached` stops have their gift. `card` is the stop just dropped on, `p` 0..1 across its `FLIGHT_STOP_MS`. */
  | { phase: 'fly'; reached: number; elapsed: number; card: { index: number; p: number } | null }
  /** Every gift is dropped and the sleigh comes down; `q` runs 0..1 until `endsAt`. */
  | { phase: 'tail'; q: number; elapsed: number; card: { index: number; p: number } | null }
  | { phase: 'done' }

export function santaMoment(flight: Flight, now: number): SantaMoment {
  const m = flightMoment(flight, now)
  if (m.phase === 'countdown' || m.phase === 'done') return m
  const elapsed = now - flight.startsAt
  const reached = Math.min(Math.max(0, flight.reached ?? 0), flight.stops.length)
  const dropAt = flight.movedAt ?? flight.startsAt
  // A screen's clock can run a few ms behind the server's: the card is then at its very start.
  const p = Math.max(0, (now - dropAt) / FLIGHT_STOP_MS)
  const card = reached > 0 && p < 1 ? { index: reached - 1, p } : null
  if (reached < flight.stops.length) return { phase: 'fly', reached, elapsed, card }
  return { phase: 'tail', q: clamp01((now - dropAt) / Math.max(1, flight.endsAt - dropAt)), elapsed, card }
}

/**
 * A pose whose rocking and gallop run on the clock itself, not on the time since the start: the picture of a
 * flight Santa steers, and of one the autopilot took over from him (its start time is rewritten at that
 * moment, and nothing may jump). Through the stops (`phase` is not `tail`) the sleigh keeps cruising height.
 */
export function cruisePose(pose: FlightPose, phase: 'stop' | 'tail', now: number, still: boolean): FlightPose {
  const alt = phase === 'stop' ? 1 : pose.alt
  if (still) return { ...pose, alt, bob: 0, rot: 0, gallop: 0 }
  return {
    ...pose, alt,
    bob: Math.sin(now / 520) * 0.9 * alt,
    rot: phase === 'stop' ? -3 + 1.6 * Math.sin(now / 520 + 1) : pose.rot,
    gallop: Math.sin(now / 150) * alt,
  }
}

/** The numbers the picture of a flight Santa steers is drawn from; the card and its gifts move as at an automatic stop. */
export function santaFlightPose(m: SantaMoment, flight: Flight, now: number, still: boolean): FlightPose {
  if (m.phase === 'countdown' || m.phase === 'done') return flightPose(m, flight, still)
  // The card of a stop that is not the first: it never waits for the climb.
  const stop: FlightMoment = { phase: 'stop', index: 1, p: m.card ? m.card.p : 1, elapsed: m.elapsed }
  const card = flightPose(stop, flight, still)
  if (m.phase === 'tail') {
    const down = flightPose({ phase: 'tail', q: m.q, elapsed: m.elapsed }, flight, still)
    return cruisePose({ ...down, cardX: card.cardX, drops: card.drops }, 'tail', now, still)
  }
  const pose = cruisePose(card, 'stop', now, still)
  return still ? pose : { ...pose, alt: easeInOut(clamp01(m.elapsed / RISE_MS)) }
}
