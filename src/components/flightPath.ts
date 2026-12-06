import { KIDS } from '../../shared/kids.ts'
import type { Stop, Workshop } from '../../shared/types.ts'
import { MAP_W, project } from '../art/project.ts'
import type { FlightMoment } from './flightMoment.ts'

/** A point of the world map, in its viewBox units. */
export interface Spot { x: number; y: number }

/** Where every flight starts: the top edge of the map, in the middle. */
export const POLE: Spot = { x: MAP_W / 2, y: 0 }
/** A workshop that never learned where it is lands in the middle of Europe. */
export const HOME_FALLBACK = { lat: 50, lon: 10 }
/** The share of a stop the sleigh spends getting there; for the rest it hovers over the place. */
export const TRAVEL = 0.3
/** The share of a stop in which the team turns round when the next place lies the other way. */
const TURN = 0.08

/** Where a stop of the route is on the map. */
export function spotOf(stop: Stop, homeSpot: Workshop['homeSpot']): Spot {
  if (stop !== 'home') {
    const kid = KIDS.find((k) => k.country === stop)
    if (kid) return project(kid.lat, kid.lon)
  }
  // Workshops saved before the server learned that 0/0 means "unknown" still carry it.
  const home = homeSpot && !(homeSpot.lat === 0 && homeSpot.lon === 0) ? homeSpot : HOME_FALLBACK
  return project(home.lat, home.lon)
}

/** The bend of one leg: the middle of the straight line, pushed north like a route drawn on a flat map. */
function bendOf(a: Spot, b: Spot): Spot {
  const lift = Math.hypot(b.x - a.x, b.y - a.y) * 0.22
  return { x: (a.x + b.x) / 2, y: Math.max(Math.min(a.y, b.y, 14), (a.y + b.y) / 2 - lift) }
}

/** One leg as an SVG path, for drawing the route. */
export function legPath(a: Spot, b: Spot): string {
  const c = bendOf(a, b)
  const n = (v: number) => Math.round(v * 10) / 10
  return `M${n(a.x)} ${n(a.y)}Q${n(c.x)} ${n(c.y)} ${n(b.x)} ${n(b.y)}`
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
/** Which way a leg points: 1 to the east, -1 to the west. */
const heading = (a: Spot, b: Spot) => (b.x >= a.x ? 1 : -1)

/** Where the sleigh is over the map and how it is turned. */
export interface FlightSpot {
  x: number
  y: number
  /** 1 facing east, -1 facing west; in between while the team turns round. */
  face: number
  /** Nose up or down along the leg, in degrees, for a team that faces east. */
  tilt: number
  /** 0..1 along the current leg; 1 while it hovers. */
  along: number
}

/**
 * The sleigh's place at one moment. It waits at the pole through the countdown, flies each leg in the
 * first `TRAVEL` of the stop and hovers there for the rest; after the last stop it stays where it landed.
 * `still` is the reduced-motion picture: no legs are flown, the sleigh is simply at the current stop.
 * `first` is for a flight the autopilot took over from Santa: the leg to stop `index` starts at `from`, where
 * the sleigh was, facing `face` (as it arrived, when not given).
 */
export function flightSpot(m: FlightMoment, spots: Spot[], still: boolean, first?: { index: number; from: Spot; face?: number } | null): FlightSpot {
  const last = spots.length - 1
  const from = (i: number) => (first && i === first.index ? first.from : i <= 0 ? POLE : spots[i - 1])
  const faceOf = (i: number) => (i < 0 || spots.length === 0 ? 1 : heading(from(i), spots[Math.min(i, last)]))
  if (m.phase === 'countdown' || spots.length === 0) return { ...POLE, face: 1, tilt: 0, along: 0 }
  if (m.phase !== 'stop' || m.index > last) return { ...spots[last], face: faceOf(last), tilt: 0, along: 1 }

  const a = from(m.index)
  const b = spots[m.index]
  if (still) return { ...b, face: faceOf(m.index), tilt: 0, along: 1 }
  if (m.p >= TRAVEL) return { ...b, face: faceOf(m.index), tilt: 0, along: 1 }
  const u = easeInOut(clamp01(m.p / TRAVEL))
  const c = bendOf(a, b)
  const v = 1 - u
  const dx = 2 * v * (c.x - a.x) + 2 * u * (b.x - c.x)
  const dy = 2 * v * (c.y - a.y) + 2 * u * (b.y - c.y)
  const was = first && m.index === first.index && first.face !== undefined ? first.face : faceOf(m.index - 1)
  const now = faceOf(m.index)
  const slope = (Math.atan2(dy, Math.abs(dx) + 1e-6) * 180) / Math.PI
  return {
    x: v * v * a.x + 2 * v * u * c.x + u * u * b.x,
    y: v * v * a.y + 2 * v * u * c.y + u * u * b.y,
    face: was + (now - was) * easeInOut(clamp01(m.p / TURN)),
    // The nose follows the leg, but only gently, and levels out on arrival.
    tilt: Math.max(-16, Math.min(16, slope * 0.45)) * Math.sin(Math.PI * u),
    along: u,
  }
}
