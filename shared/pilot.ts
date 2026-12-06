import type { Result } from './reducer.ts'
import { FLIGHT_STOP_MS, FLIGHT_TAIL_MS, PILOT_GRACE_MS, PILOT_IDLE_MS, PILOT_START_IDLE_MS } from './rules.ts'
import type { Device, Flight, Workshop } from './types.ts'

/** A flight stored without a mode (production deploy #1) flies on its own. */
export function flightMode(f: Flight): 'auto' | 'santa' {
  return f.mode ?? 'auto'
}

/**
 * Who steers the sleigh: the device that pressed "Take off!" when it is an online santa,
 * otherwise the online santa seen last (the first of equals), otherwise nobody.
 */
export function choosePilot(w: Workshop, pressedBy: string): string | null {
  const santas = w.devices.filter((d) => d.online && d.role === 'santa')
  if (santas.some((d) => d.id === pressedBy)) return pressedBy
  let pick: Device | null = null
  for (const d of santas) if (pick === null || d.lastSeen > pick.lastSeen) pick = d
  return pick?.id ?? null
}

// Whether the pilot has gone: no longer a santa, offline past the grace, never steered, or idle too long.
function pilotGone(w: Workshop, f: Flight, now: number, lastSteerAt: number | null): boolean {
  const pilot = w.devices.find((d) => d.id === f.pilot)
  if (!pilot || pilot.role !== 'santa') return true
  if (!pilot.online && now - pilot.lastSeen > PILOT_GRACE_MS) return true
  // A steer from before this flight started belongs to an earlier one.
  const steered = lastSteerAt !== null && lastSteerAt >= f.startsAt ? lastSteerAt : null
  const reached = f.reached ?? 0
  if (steered === null && reached === 0 && now - f.startsAt > PILOT_START_IDLE_MS) return true
  return now - Math.max(steered ?? 0, f.movedAt ?? f.startsAt) > PILOT_IDLE_MS
}

/**
 * Pure, called every hub tick with the time of the room's last steer. When the pilot of a santa flight
 * is gone, the flight goes on as an auto flight from the stop it has reached, so the auto flight's
 * arithmetic puts the sleigh at that stop now. Otherwise null.
 *
 * The same happens to a flight still steered when only the stops left and the tail fit before the safety fuse
 * (`endsAt`): the clock flies the rest and lands it at the fuse, cards and all, instead of the sleigh vanishing.
 */
export function autopilot(w: Workshop, now: number, lastSteerAt: number | null): Result | null {
  const f = w.flight
  if (!f || flightMode(f) !== 'santa') return null
  const reached = f.reached ?? 0
  // Every gift is dropped or the safety fuse has run out: botTick lands the flight.
  if (reached >= f.stops.length || now >= f.endsAt) return null
  const fuseNear = now >= f.endsAt - ((f.stops.length - reached) * FLIGHT_STOP_MS + FLIGHT_TAIL_MS)
  if (!fuseNear && !pilotGone(w, f, now, lastSteerAt)) return null
  // During the countdown the auto flight keeps the start the family is counting down to.
  const at = Math.max(now, f.startsAt)
  const next = structuredClone(w)
  const flight = next.flight!
  flight.mode = 'auto'
  flight.pilot = null
  flight.startsAt = at - reached * FLIGHT_STOP_MS
  flight.endsAt = at + (f.stops.length - reached) * FLIGHT_STOP_MS + FLIGHT_TAIL_MS
  next.version += 1
  next.updatedAt = now
  return { ok: true, workshop: next, fx: [] }
}
