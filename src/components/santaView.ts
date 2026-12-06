import { flightMode } from '../../shared/pilot.ts'
import { FLIGHT_STOP_MS } from '../../shared/rules.ts'
import type { AvatarId, Flight, Stop, Workshop } from '../../shared/types.ts'
import type { Key } from '../i18n/t.ts'
import { isDemoYou, personName } from '../i18n/personName.ts'
import { MAP_H, MAP_W } from '../art/project.ts'
import { flightMoment, flightPose, type FlightMoment, type FlightPose } from './flightMoment.ts'
import { POLE, type Spot } from './flightPath.ts'

/** How long the sleigh on a watching screen takes to reach the place the pilot's phone last named. */
export const SMOOTH_MS = 120
/** The sleigh climbs to cruising height in this long after the start, as an automatic flight does. */
const RISE_MS = 900

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)

/**
 * Where a watching screen draws the sleigh Santa steers. Before the first steer it is over the pole, or at `rest`:
 * where the auto flight had it when Santa took the reins back. After a steer it glides from `prev`, where it was
 * drawn when that steer arrived, to the steer in `SMOOTH_MS`; `reduced` (reduced motion) is exactly the steer.
 * `now` and `lastSteer.at` are on the same clock.
 */
export function santaPose(o: { lastSteer: { x: number; y: number; at: number } | null; prev: { x: number; y: number } | null; now: number; reduced: boolean; rest?: { x: number; y: number } | null }): { x: number; y: number } {
  const to = o.lastSteer
  if (!to) return o.rest ? { x: o.rest.x, y: o.rest.y } : { x: POLE.x, y: POLE.y }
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

/** The share of the last tail in which the steered sleigh flies from the last drop to the house; then it comes down there. */
const LAND_SHARE = 0.6

/**
 * Where the steered sleigh is `q` (0..1) into its tail: it flies from `from`, where the last gift was dropped, to
 * `home`, the last stop of the route, and is over it by `LAND_SHARE`. With reduced motion it is simply there.
 */
export function landingSpot(from: Spot, home: Spot, q: number, still: boolean): Spot {
  const u = still ? 1 : easeInOut(clamp01(q / LAND_SHARE))
  if (u >= 1) return { x: home.x, y: home.y }
  if (u <= 0) return { x: from.x, y: from.y }
  return { x: from.x + (home.x - from.x) * u, y: from.y + (home.y - from.y) * u }
}

/** The TV asks Santa to slide a finger once the sleigh has not moved for this long. */
export const TV_STEER_HINT_MS = 4000

/**
 * Whether the couch should see "Santa, slide your finger on your phone!": a flight Santa steers with a stop still
 * to find, in the air for `TV_STEER_HINT_MS`, and neither a steer nor a drop (nor the reins taken back) within
 * the last `TV_STEER_HINT_MS`. `lastSteerAt` is on the server's clock, like `now`.
 */
export function tvSteerHint(lastSteerAt: number | null, f: Flight, now: number): boolean {
  if (flightMode(f) !== 'santa' || now >= f.endsAt || (f.reached ?? 0) >= f.stops.length) return false
  const moved = Math.max(f.startsAt, f.movedAt ?? f.startsAt, lastSteerAt ?? -Infinity)
  return now >= moved + TV_STEER_HINT_MS
}

/**
 * What the couch's nudge says: "Santa, slide your finger on your phone!". In the demo the judge steers the phone on
 * the screen with a mouse, so it asks to steer the sleigh on the phone instead.
 */
export function steerHintKey(demo: boolean): Key {
  return demo ? 'flight.steerHintDemo' : 'flight.steerHint'
}

/**
 * Who is flying and where to, for the strip under a flight Santa steers: the person picked on the pilot's phone
 * (their animal and name), or just "Santa", and the stop still to find. `you` is the demo's own player, whose
 * strip says "You are flying…"; `santa` is whether the pilot's device is a santa phone (not the elf's tablet
 * flying alone). Null for a flight the clock flies, through the countdown, once the last gift is dropped and
 * after the landing.
 */
export function pilotStrip(w: Workshop, f: Flight, now: number, t: (k: Key) => string): { avatar: AvatarId | null; name: string; stop: Stop; you: boolean; santa: boolean } | null {
  const reached = Math.max(0, f.reached ?? 0)
  if (flightMode(f) !== 'santa' || reached >= f.stops.length || now < f.startsAt || now >= f.endsAt) return null
  const device = w.devices.find((d) => d.id === f.pilot)
  const person = device?.personId ? w.people.find((p) => p.id === device.personId) : undefined
  const name = person ? personName(person, t) : ''
  return { avatar: person?.avatar ?? null, name: name || t('flight.santa'), stop: f.stops[reached], you: person ? isDemoYou(person) : false, santa: device?.role === 'santa' }
}

/** On a wide screen the pilot's strip and its nudge take the bottom of the map from this share of its height down... */
const BLOCK_BAND = 0.52
/** ...and this share of its width to either side of the middle. */
const BLOCK_HALF = 0.44

/**
 * Whether the pilot's strip goes to the top of the screen: the place Santa has to find lies where the strip and
 * its nudge would stand at the bottom, and they must not cover what they ask the couch to help find.
 */
export function pilotBlockTop(target: Spot): boolean {
  return target.y > MAP_H * BLOCK_BAND && Math.abs(target.x / MAP_W - 0.5) < BLOCK_HALF
}

/**
 * Where the first leg of a flight the autopilot took over starts, as the "last steer" `takeoverLeg` wants.
 * Usually the last steer held. But when Santa took the reins back (`rested`, written at that moment: the place
 * the sleigh waited at) and never steered after it, the held steer is from before the first handover: the
 * sleigh is still at its rest. A rest of another flight, or of before a later drop, counts for nothing.
 */
export function firstLegFrom<S extends { x: number; y: number; at: number }>(f: Flight, held: S | null, rested: { round: number; movedAt: number | undefined; spot: Spot } | null): S | Spot | null {
  if (!rested || rested.round !== f.round || rested.movedAt === undefined || rested.movedAt !== f.movedAt) return held
  return held && held.at >= rested.movedAt ? held : rested.spot
}

/** U+2060, the word joiner: no line may break on either side of it. */
const WORD_JOINER = '\u2060'

/**
 * A greeting whose last mark never drops to a line of its own: the final "!" or "?" is tied to the letter before
 * it. A text that is only the mark, or is already tied, comes back as it is.
 */
export function holdLastMark(s: string): string {
  if (s.length < 2 || !/[!?]$/.test(s)) return s
  const before = s[s.length - 2]
  if (before === WORD_JOINER || before === ' ' || before === '\u00a0') return s
  return s.slice(0, -1) + WORD_JOINER + s.slice(-1)
}

/** The letters of the longest word of a greeting: a card sets its type so that this word fits on one line. */
export function longestWord(s: string): number {
  return s.split(/\s+/).reduce((n, w) => Math.max(n, [...w].length), 0)
}
