import { flightMode, stopsPassed } from '../../shared/pilot.ts'
import { DROP_COOLDOWN_MS, DROP_RADIUS, FLIGHT_TAIL_MS, HARD_HINT_AFTER_MS, HINT_RADIUS, SANTA_LEG_MAX_MS } from '../../shared/rules.ts'
import type { Flight } from '../../shared/types.ts'
import { MAP_H, MAP_W } from '../art/project.ts'
import { flightMoment } from './flightMoment.ts'
import { flightSpot, POLE, type Spot } from './flightPath.ts'

/** How much help the child steering the sleigh gets: on `easy` the stop glows from the start, on `hard` it has to be found. */
export type PilotLevel = 'easy' | 'hard'

/** Kept on the device; the server never learns it. */
export const LEVEL_KEY = 'sw:santaLevel'

export function readLevel(s: Storage): PilotLevel {
  try {
    return s.getItem(LEVEL_KEY) === 'hard' ? 'hard' : 'easy'
  } catch {
    return 'easy'
  }
}

export function writeLevel(s: Storage, l: PilotLevel): void {
  try {
    s.setItem(LEVEL_KEY, l)
  } catch { /* the choice lasts for this page only */ }
}

/** Between two points of the world map, in its viewBox units. */
export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** The sleigh `d` away from its stop is close enough to drop the gift. */
export function inDropRange(d: number): boolean {
  return d <= DROP_RADIUS
}

/**
 * Whether the stop glows on the map. `sinceMs` is how long the child has been looking for it: since the last
 * drop, or since the start for the first stop.
 */
export function showTarget(level: PilotLevel, d: number, sinceMs: number): boolean {
  return level === 'easy' || d <= HINT_RADIUS || sinceMs >= HARD_HINT_AFTER_MS
}

/**
 * Whether the drop button is there. After a drop it waits out the cooldown even when the next stop is right
 * under the sleigh (Germany, then the Netherlands), so a double tap never drops two gifts.
 * `sinceDropMs` is Infinity before the first drop.
 */
export function dropReady(d: number, sinceDropMs: number): boolean {
  return inDropRange(d) && sinceDropMs >= DROP_COOLDOWN_MS
}

/**
 * The round this device is, or was, steering. It is kept after the autopilot has taken the flight over (the
 * flight's start time changes then, its round does not), so the phone goes on showing that flight; it is
 * forgotten at the landing and when another flight is in the air.
 */
export function pilotedRound(prev: number | null, flight: Flight | null, deviceId: string): number | null {
  if (!flight) return null
  if (flightMode(flight) === 'santa' && flight.pilot === deviceId) return flight.round
  return prev === flight.round ? prev : null
}

/** The middle of the screen the sleigh may move in without the map sliding, as shares of its width. */
export const PAN_CALM: readonly [number, number] = [0.3, 0.7]
/** How fast the map slides, per second, for every pixel the sleigh is outside the calm middle. */
export const PAN_PER_SEC = 4.5

/** Where the map's left edge may be: a map narrower than the screen sits in the middle and never slides. */
export function clampPan(pan: number, viewW: number, mapW: number): number {
  if (mapW <= viewW) return (viewW - mapW) / 2
  return Math.min(0, Math.max(viewW - mapW, pan))
}

/**
 * The map's left edge (px, 0 or less on a tall screen) one frame later. `sleighX` is where the sleigh is on
 * the screen. Near the left or right edge the map slides the other way and brings it back towards the middle;
 * under a finger that holds the sleigh there, the world keeps coming.
 */
export function panStep(pan: number, sleighX: number, viewW: number, mapW: number, dtMs: number): number {
  const [lo, hi] = PAN_CALM
  let over = 0
  if (sleighX > viewW * hi) over = sleighX - viewW * hi
  else if (sleighX < viewW * lo) over = sleighX - viewW * lo
  // Never past the calm edge in one step, however long the frame took.
  const share = Math.min(1, (PAN_PER_SEC * Math.max(0, dtMs)) / 1000)
  return clampPan(pan - over * share, viewW, mapW)
}

/** The pilot's phone sends the sleigh's place at most this often while the finger moves, and once more when it lifts. */
export const STEER_EVERY_MS = 100

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * The map point (in its units, kept on the map) under a point of the screen. `box` is where the map's window was
 * on the screen, `pan` the map's left edge in it (px) and `scale` px per map unit.
 */
export function mapPoint(x: number, y: number, box: { left: number; top: number }, pan: number, scale: number): { x: number; y: number } {
  return { x: clamp((x - box.left - pan) / scale, 0, MAP_W), y: clamp((y - box.top) / scale, 0, MAP_H) }
}

/** The finger (or pen, or main mouse button) that holds the sleigh: where it is now, and where the map's window was when it pressed. */
export interface Hold { id: number; x: number; y: number; left: number; top: number }

/**
 * A press on the map. The newest press always takes the sleigh, so a palm resting on the screen never blocks the
 * finger that steers. A press during the countdown holds it too: the sleigh comes to it at the start. Any mouse
 * button but the main one changes nothing.
 */
export function pressHold(hold: Hold | null, p: { id: number; pointerType: string; button: number; x: number; y: number; left: number; top: number }): Hold | null {
  if (p.pointerType === 'mouse' && p.button !== 0) return hold
  return { id: p.id, x: p.x, y: p.y, left: p.left, top: p.top }
}

/** The holding finger moved; any other pointer changes nothing. */
export function moveHold(hold: Hold | null, id: number, x: number, y: number): Hold | null {
  return hold && hold.id === id ? { ...hold, x, y } : hold
}

/** The holding finger lifted, was cancelled or lost its capture; any other pointer's end changes nothing. */
export function endHold(hold: Hold | null, id: number): Hold | null {
  return hold && hold.id === id ? null : hold
}

/** The last place the server was told, rounded as it went, and when (the page's clock, ms). */
export interface Sent { x: number; y: number; at: number }

/**
 * What goes to the server now, if anything: the sleigh's place to a tenth of a map unit, once it differs from the
 * last one sent. While the finger moves at most every `STEER_EVERY_MS`; when it lifts (`lift`) at once, and the
 * frames after it count their 100 ms from that send, so the lift is never sent twice. Nothing before the start,
 * nor after the last drop (`over`). Returns the new `Sent`, or null.
 */
export function steerToSend(sent: Sent, place: { x: number; y: number }, nowMs: number, o: { started: boolean; over: boolean; lift: boolean }): Sent | null {
  if (!o.started || o.over) return null
  const x = Math.round(place.x * 10) / 10
  const y = Math.round(place.y * 10) / 10
  if (x === sent.x && y === sent.y) return null
  if (!o.lift && nowMs - sent.at < STEER_EVERY_MS) return null
  return { x, y, at: nowMs }
}

/**
 * Where the arrow to a stop outside the view is pinned, and which way it points. `view` is the part of the map
 * on the screen and `target` the stop, in the same units. Null while the stop is in view. Otherwise the stop's
 * place brought back into the view, `margin` inside its edges, and the angle from there to the stop in degrees:
 * 0 points right, -90 up.
 */
export function edgeArrow(target: { x: number; y: number }, view: { left: number; top: number; width: number; height: number }, margin: number): { x: number; y: number; angle: number } | null {
  const right = view.left + view.width
  const bottom = view.top + view.height
  if (target.x >= view.left && target.x <= right && target.y >= view.top && target.y <= bottom) return null
  const x = clamp(target.x, Math.min(view.left + margin, right), Math.max(right - margin, view.left))
  const y = clamp(target.y, Math.min(view.top + margin, bottom), Math.max(bottom - margin, view.top))
  return { x, y, angle: (Math.atan2(target.y - y, target.x - x) * 180) / Math.PI }
}

/** The hand that shows how to drag the sleigh comes back after this long without a touch. */
export const HAND_AGAIN_MS = 5000
/** The cockpit counts the last seconds before the autopilot takes the flight. */
export const TAKEOVER_WARN_MS = 5000

/**
 * When the sleigh last moved by a finger, for the countdown to the reindeer (`handoverAt`): the later of this phone's
 * own last steer (`sentAt`) and the last one the screen holds (`held`). A page reloaded mid-flight has sent nothing
 * yet, but the server hands it the last steer: without it the phone would count 20 s from the start.
 */
export function lastMoveAt(sentAt: number | null, held: { at: number } | null): number | null {
  if (sentAt === null) return held?.at ?? null
  return held === null ? sentAt : Math.max(sentAt, held.at)
}

/**
 * What the cockpit shows a child who is not steering. `hand`: the hand that drags the sleigh, before the first
 * touch and again after `HAND_AGAIN_MS` without one. `warnIn`: the whole seconds left before the reindeer fly on
 * their own (`flightHandoverAt`, from `handoverAt`), in the last `TAKEOVER_WARN_MS`; never less than 1, since the
 * server takes over at its next tick. All times are on one clock.
 */
export function idleCue(o: { now: number; lastTouchAt: number | null; flightHandoverAt: number }): { hand: boolean; warnIn: number | null } {
  const hand = o.lastTouchAt === null || o.now - o.lastTouchAt >= HAND_AGAIN_MS
  const left = o.flightHandoverAt - o.now
  return { hand, warnIn: left <= TAKEOVER_WARN_MS ? Math.max(1, Math.ceil(left / 1000)) : null }
}

/**
 * Whether the reins of `flight` were taken back (`takeControl`) and nothing has moved since. `takeControl` keeps the
 * auto flight's start, counts the stops it had passed into `reached`, sets `movedAt` to its own time and gives the
 * flight a new safety fuse from that moment. A drop also sets `movedAt` and may well fall where the auto arithmetic
 * would count the same `reached` (a quick child), so the stops alone cannot tell the two apart; the fuse can: a drop
 * leaves it alone, or (the last drop) sets the shorter tail.
 */
export function justRetaken(flight: Flight): boolean {
  const at = flight.movedAt
  if (flightMode(flight) !== 'santa' || at === undefined || at <= flight.startsAt) return false
  const reached = flight.reached ?? 0
  return stopsPassed(flight, at) === reached && flight.endsAt === at + (flight.stops.length - reached) * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS
}

/**
 * Where the cockpit puts the sleigh when the reins have just come back (`justRetaken`): where the automatic flight
 * had it at that moment, so nothing jumps. Null for any other flight. `first` is the leg the autopilot started with
 * when it took the flight over from Santa (`takeoverLeg`), `still` the reduced-motion picture.
 */
export function retakeStart(flight: Flight, spots: Spot[], still: boolean, first: { index: number; from: Spot; face?: number } | null): { x: number; y: number; face: number } | null {
  if (!justRetaken(flight)) return null
  const spot = flightSpot(flightMoment({ ...flight, endsAt: Infinity }, flight.movedAt!), spots, still, first)
  return { x: spot.x, y: spot.y, face: spot.face >= 0 ? 1 : -1 }
}

/**
 * Where the sleigh of a flight Santa steers rests, for a screen that starts drawing it now: a cockpit that mounts, an
 * overlay that mounts on a steered flight. In this order:
 * - the last steer, when it came at or after the last move (`movedAt`): `lastSteer.at` is on the server's clock;
 * - the reins just taken back with no steer since: where the automatic flight had the sleigh then (`retakeStart`,
 *   on the leg `first` when the autopilot had taken the flight over from Santa);
 * - otherwise over the stop last dropped on, or at the pole before the first drop. An older steer is not trusted:
 *   it may be from before the autopilot took the flight over.
 */
export function restSpot(flight: Flight, spots: Spot[], lastSteer: { x: number; y: number; at: number } | null, still: boolean, first: { index: number; from: Spot; face?: number } | null = null): { x: number; y: number; face: number } {
  if (lastSteer && lastSteer.at >= (flight.movedAt ?? flight.startsAt)) return { x: lastSteer.x, y: lastSteer.y, face: 1 }
  const back = retakeStart(flight, spots, still, first)
  if (back) return back
  const reached = Math.min(Math.max(0, flight.reached ?? 0), spots.length)
  const at = reached > 0 ? spots[reached - 1] : POLE
  return { x: at.x, y: at.y, face: 1 }
}
