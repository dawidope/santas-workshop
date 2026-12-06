import { flightMode } from '../../shared/pilot.ts'
import { DROP_COOLDOWN_MS, DROP_RADIUS, HARD_HINT_AFTER_MS, HINT_RADIUS } from '../../shared/rules.ts'
import type { Flight } from '../../shared/types.ts'
import { MAP_H, MAP_W } from '../art/project.ts'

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
