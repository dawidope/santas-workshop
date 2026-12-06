import { flightMode } from '../../shared/pilot.ts'
import { DROP_COOLDOWN_MS, DROP_RADIUS, HARD_HINT_AFTER_MS, HINT_RADIUS } from '../../shared/rules.ts'
import type { Flight } from '../../shared/types.ts'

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
