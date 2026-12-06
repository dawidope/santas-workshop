import type { Result } from './reducer.ts'
import { AUTO_DROP_SHARE, FLIGHT_STOP_MS, FLIGHT_TAIL_MS, PILOT_GRACE_MS, PILOT_IDLE_MS, PILOT_START_IDLE_MS } from './rules.ts'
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

/**
 * How many stops an auto flight has passed at `now`: a stop counts from the middle of it, where its gifts fall
 * (`AUTO_DROP_SHARE`). The reins taken back there start the santa at the next stop, as every screen draws it.
 */
export function stopsPassed(f: Flight, now: number): number {
  const passed = Math.floor((now - f.startsAt) / FLIGHT_STOP_MS + AUTO_DROP_SHARE)
  return Math.min(f.stops.length, Math.max(0, passed))
}

/**
 * When the idle rules hand a santa flight to the autopilot: it does so at the first tick after this time. A pilot
 * who has neither steered nor dropped since the start has 20 s from the start; otherwise 60 s from the last steer
 * or drop, or from taking the reins back. A steer from before the flight started belongs to an earlier one.
 * The grace for a pilot whose phone has gone is not included. Shared, so the phone counts down to the same moment.
 */
export function handoverAt(f: Flight, lastSteerAt: number | null): number {
  const steered = lastSteerAt !== null && lastSteerAt >= f.startsAt ? lastSteerAt : null
  const movedAt = f.movedAt ?? f.startsAt
  if ((f.reached ?? 0) === 0 && steered === null && movedAt === f.startsAt) return f.startsAt + PILOT_START_IDLE_MS
  return Math.max(steered ?? -Infinity, movedAt) + PILOT_IDLE_MS
}

const santaOnline = (w: Workshop) => w.devices.some((d) => d.online && d.role === 'santa')

/** Whether this device has a cockpit to steer `f` with: a santa phone, or the elf's tablet that pressed "Take off!". */
function cockpitFor(f: Flight, d: Device): boolean {
  return d.role === 'santa' || (d.role === 'elf' && d.id === f.by)
}

/**
 * Whether an auto flight can be taken over at `now`, by anyone: it has started, and the auto flight has a stop
 * left to fly (from the middle of the last stop on it is flying home).
 */
export function retakable(f: Flight | null, now: number): f is Flight {
  return f !== null && flightMode(f) === 'auto' && now >= f.startsAt && now < f.endsAt && stopsPassed(f, now) < f.stops.length
}

/**
 * Whether `deviceId` may take the reins of the auto flight back now (`takeControl`): an online santa, or, while no
 * santa is online, the elf that pressed "Take off!".
 */
export function canTakeControl(w: Workshop, deviceId: string, now: number): boolean {
  const f = w.flight
  if (!retakable(f, now)) return false
  const d = w.devices.find((x) => x.id === deviceId)
  if (!d || !d.online || !cockpitFor(f, d)) return false
  return d.role === 'santa' || !santaOnline(w)
}

// Whether the pilot has gone: no cockpit any more, offline past the grace, or idle past `handoverAt`.
function pilotGone(w: Workshop, f: Flight, now: number, lastSteerAt: number | null): boolean {
  const pilot = w.devices.find((d) => d.id === f.pilot)
  if (!pilot || !cockpitFor(f, pilot)) return true
  if (!pilot.online && now - pilot.lastSeen > PILOT_GRACE_MS) return true
  return now > handoverAt(f, lastSteerAt)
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
