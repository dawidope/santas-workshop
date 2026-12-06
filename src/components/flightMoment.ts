import { COUNTDOWN_MS, FLIGHT_STOP_MS } from '../../shared/rules.ts'
import type { Flight } from '../../shared/types.ts'

/** Where a flight is at one instant of the server clock. Every screen derives the same answer. */
export type FlightMoment =
  | { phase: 'countdown'; count: number }
  /** `p` runs 0..1 across the stop. */
  | { phase: 'stop'; index: number; p: number; elapsed: number }
  /** After the last stop the sleigh comes down; `q` runs 0..1 until `endsAt`. */
  | { phase: 'tail'; q: number; elapsed: number }
  | { phase: 'done' }

/**
 * Which takeoff this is. "New game" starts the rounds over, so a round number alone can come back;
 * the start time is new for every takeoff.
 */
export function flightKey(flight: Flight): string {
  return `${flight.round}:${flight.startsAt}`
}

export function flightMoment(flight: Flight, now: number): FlightMoment {
  if (now >= flight.endsAt) return { phase: 'done' }
  const elapsed = now - flight.startsAt
  if (elapsed < 0) {
    const count = Math.ceil(-elapsed / 1000)
    return { phase: 'countdown', count: Math.min(COUNTDOWN_MS / 1000, Math.max(1, count)) }
  }
  const index = Math.floor(elapsed / FLIGHT_STOP_MS)
  if (index < flight.stops.length) {
    return { phase: 'stop', index, p: (elapsed - index * FLIGHT_STOP_MS) / FLIGHT_STOP_MS, elapsed }
  }
  const tailStart = flight.stops.length * FLIGHT_STOP_MS
  const tailMs = Math.max(1, flight.endsAt - flight.startsAt - tailStart)
  return { phase: 'tail', q: Math.min(1, (elapsed - tailStart) / tailMs), elapsed }
}

/** Whether a screen still has anything to draw for this flight; once false, its loop and timers stop. */
export function flightRuns(flight: Flight, now: number): boolean {
  return flightMoment(flight, now).phase !== 'done'
}

/** When each gift of a stop leaves the sleigh, as a share of the stop; at most three are drawn. */
export const DROP_AT = [0.22, 0.3, 0.38]
export const DROP_LEN = 0.22

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3
const easeInCubic = (x: number) => x ** 3
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
function bounce(x: number): number {
  const n = 7.5625
  const d = 2.75
  if (x < 1 / d) return n * x * x
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375
  return n * (x -= 2.625 / d) * x + 0.984375
}

const RISE_MS = 900
/** The first stop's card and gifts wait this share of the stop, until the sleigh has climbed out of the way. */
const FIRST_WAIT = 0.24
const waitOf = (index: number) => (index === 0 ? FIRST_WAIT : 0)

/** The numbers the picture is drawn from. All of them follow from the moment alone. */
export interface FlightPose {
  /** 0 on the snow, 1 at cruising height. */
  alt: number
  /** Up and down, in stage units. */
  bob: number
  /** Tilt in degrees; negative lifts the nose. */
  rot: number
  /** The reindeer's gallop, -1..1. */
  gallop: number
  /** The stop card's offset in vw: 0 at rest, positive off to the right. */
  cardX: number
  /** How far each gift has fallen, 0..1. */
  drops: [number, number, number]
  /** Distance flown, in ms of cruising. */
  travelled: number
}

/** `still` is the reduced-motion picture: nothing glides, the cards simply change. */
export function flightPose(m: FlightMoment, flight: Flight, still: boolean): FlightPose {
  const rest: FlightPose = { alt: 0, bob: 0, rot: 0, gallop: 0, cardX: 0, drops: [1, 1, 1], travelled: 0 }
  if (m.phase === 'countdown' || m.phase === 'done') return rest
  if (still) return { ...rest, alt: m.phase === 'stop' ? 1 : 0 }

  const e = m.elapsed
  const wave = Math.sin(e / 520)
  if (m.phase === 'tail') {
    const tailStart = flight.stops.length * FLIGHT_STOP_MS
    const tailMs = Math.max(1, flight.endsAt - flight.startsAt - tailStart)
    const d = e - tailStart
    const down = clamp01(m.q / 0.78)
    const alt = 1 - easeInOut(down)
    return {
      alt, bob: wave * 0.9 * alt, rot: 7 * Math.sin(Math.PI * down) - 3 * alt, gallop: Math.sin(e / 150) * alt,
      cardX: 0, drops: [1, 1, 1], travelled: tailStart + d - (d * d) / (2 * tailMs),
    }
  }

  const rise = clamp01(e / RISE_MS)
  const alt = easeInOut(rise)
  const wait = waitOf(m.index)
  const p = m.p
  let cardX: number
  if (p < wait + 0.16) cardX = 2 + 110 * (1 - easeOutCubic(clamp01((p - wait) / 0.16)))
  else if (p < 0.86) cardX = 2 - 4 * ((p - wait - 0.16) / (0.7 - wait))
  else cardX = -2 - 112 * easeInCubic((p - 0.86) / 0.14)
  return {
    alt, bob: wave * 0.9 * alt, rot: -3 + 1.6 * Math.sin(e / 520 + 1) - 10 * Math.sin(Math.PI * rise), gallop: Math.sin(e / 150),
    cardX, drops: DROP_AT.map((at) => bounce(clamp01((p - wait - at) / DROP_LEN))) as [number, number, number], travelled: e,
  }
}

/** How many of a stop's `gifts` have left the sleigh by `p`. Past three, the rest go with the last one drawn. */
export function giftsDropped(p: number, gifts: number, index: number): number {
  const drawn = Math.min(gifts, DROP_AT.length)
  let out = 0
  for (let i = 0; i < drawn; i++) if (p >= waitOf(index) + DROP_AT[i]) out += 1
  return out >= drawn ? gifts : out
}
