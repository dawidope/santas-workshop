import { useSyncExternalStore } from 'react'
import { flightMode } from '../shared/pilot.ts'
import { COUNTDOWN_MS } from '../shared/rules.ts'
import type { Device, Flight, Role, Workshop } from '../shared/types.ts'

/** A flight that set off this long before the press still answers it: the clocks never agree to the millisecond. */
const PRESS_SLACK_MS = 1000
/**
 * A press that no flight has answered by now never will be (the server refused it, or it was lost): the
 * countdown the flight would start with, and a little for the way there and back.
 */
export const MARK_TTL_MS = COUNTDOWN_MS + 5000

/**
 * "Take off!" was pressed on this device: `workshop.round` at that moment, which is the round the flight
 * gets if the server accepts the command, the server time of the press, and the role this device had. Kept only in memory.
 */
let mark: { round: number; at: number; role: Role | null | undefined } | null = null
/**
 * The flight this device started, by its `startsAt`. Rounds start over at "New game", so a round number
 * alone could point at someone else's flight later on; the start time is unique to each takeoff.
 */
let mine: number | null = null
/** The round this device plays itself (see `playedRound`). Outside any component, so a remount does not lose it. */
let played: Played | null = null

/** Called by the "Take off!" button on this device, just before the command goes out. `at` is the server clock. */
export function markLocalTakeoff(round: number, at: number, role?: Role | null): void {
  mark = { round, at, role }
}

/** For tests. */
export function resetLocalTakeoff(): void {
  mark = null
  mine = null
  played = null
}

/**
 * Called with every state. The first flight of the marked round that set off after the press is this
 * device's own; the mark is then used up, so it can never claim a later flight. Returns that flight's `startsAt`.
 *
 * A press nobody answered is dropped: once it is older than `MARK_TTL_MS` on the server clock (`now`), or as
 * soon as this device has another `role` than the one that pressed. Left alone it would wait for good and
 * claim some later flight of the same round number, started on another screen.
 */
export function claimLocalTakeoff(flight: Flight | null, now?: number, role?: Role | null): number | null {
  if (mark && now !== undefined && now - mark.at > MARK_TTL_MS) mark = null
  if (mark && role !== undefined && mark.role !== undefined && role !== mark.role) mark = null
  if (flight && mark && flight.round === mark.round && flight.startsAt > mark.at - PRESS_SLACK_MS) {
    mine = flight.startsAt
    mark = null
  }
  return mine
}

/**
 * Whether this device should play the flight itself: it started this very flight
 * and no TV (an online board) is there to show it. The device that steers the sleigh (`deviceId` is the
 * flight's pilot) never does: it has the cockpit instead.
 */
export function isLocalFlight(flight: Flight | null, mineStartsAt: number | null, devices: Device[], deviceId?: string): boolean {
  if (flight === null || mineStartsAt === null || flight.startsAt !== mineStartsAt) return false
  if (deviceId !== undefined && flightMode(flight) === 'santa' && flight.pilot === deviceId) return false
  return !devices.some((d) => d.online && d.role === 'board')
}

/**
 * A round this device plays, and the latest it can still be in the air: the latest `endsAt` the flight had while it
 * was this device's. `takeControl` pushes the safety fuse far out, so the first `endsAt` alone is not enough.
 */
export interface Played { round: number; until: number }

/**
 * Pure: the round this device plays itself after this state. The flight it started (`local`) gives its round; the
 * autopilot's takeover rewrites the flight's start, so the press no longer matches it, but not its round, and the
 * same round goes on being played. It is forgotten when no flight is in the air, another round is, or its fuse
 * (`until`) is past (`now`): a round number met again after "New game" is someone else's flight.
 *
 * The fuse follows the flight for as long as it is known to be this device's: while its start still matches the
 * press (`local`; a santa taking the reins keeps the start and sets a much later `endsAt`), while this device
 * steers it itself (`piloting`: a lone elf took the reins), and while the flight says this device (`deviceId`)
 * pressed "Take off!" (`by`), whoever steers it now. So auto → santa → auto → santa is still this device's
 * flight long after the `endsAt` it took off with, and after the first santa fuse too.
 */
export function playedRound(prev: Played | null, flight: Flight | null, local: boolean, now: number, piloting = false, deviceId?: string): Played | null {
  if (!flight) return null
  const same = prev?.round === flight.round ? prev : null
  if (local) return same === null ? { round: flight.round, until: flight.endsAt } : later(same, flight)
  if (same === null || now > same.until) return null
  const own = piloting || (deviceId !== undefined && flight.by === deviceId)
  return own ? later(same, flight) : same
}

const later = (p: Played, flight: Flight): Played => (flight.endsAt > p.until ? { round: p.round, until: flight.endsAt } : p)

/**
 * Whether this device goes on playing a flight it no longer matches by its start: the round it played, once steered
 * (taken over), and still no TV. A flight that says who pressed "Take off!" (`by`) must say it was `deviceId`.
 */
export function keptLocal(flight: Flight | null, p: Played | null, devices: Device[], deviceId?: string): boolean {
  if (flight === null || p === null || flight.round !== p.round || flight.reached === undefined) return false
  if (deviceId !== undefined && flight.by !== undefined && flight.by !== deviceId) return false
  return !devices.some((d) => d.online && d.role === 'board')
}

/** Whether this device plays the flight in the air itself, full screen: one it started, or that one after a takeover. `now` is the server clock. */
export function localFlightShown(workshop: Workshop, deviceId: string, now: number): boolean {
  const role = workshop.devices.find((d) => d.id === deviceId)?.role ?? null
  const local = isLocalFlight(workshop.flight, claimLocalTakeoff(workshop.flight, now, role), workshop.devices, deviceId)
  const f = workshop.flight
  // The device that steers has the cockpit instead, but the round stays its own for when the autopilot takes it back.
  const piloting = f !== null && flightMode(f) === 'santa' && f.pilot === deviceId
  played = playedRound(played, f, local, now, piloting, deviceId)
  return local || (!piloting && keptLocal(f, played, workshop.devices, deviceId))
}

/** True while the flight this device started is in the air (also once the autopilot has it) and no board is online to show it. */
export function useLocalFlight(workshop: Workshop, deviceId: string, serverNow: () => number): boolean {
  return localFlightShown(workshop, deviceId, serverNow())
}

/** What `LocalFlight` draws: the flight full screen, collapsed to a slim strip, this device's own cockpit, or nothing. */
export type LocalFlightView = 'overlay' | 'strip' | 'cockpit' | 'none'

/**
 * Whether a screen of this role gets "Back to the workshop" over its flight: every role but santa. A santa phone
 * that watches a flight has no workshop to go back to, and its own control (the reins) sits over the flight there.
 */
export function canCollapse(role: Role | null | undefined): boolean {
  return role !== 'santa'
}

/**
 * Pure. `pilot`: this device steers the flight and has a cockpit to do it with, which comes before everything.
 * `shown`: it plays the flight itself (`localFlightShown`, or a santa phone watching). `landed`: the flight has
 * ended on this screen. `collapsed`: "Back to the workshop" was pressed; it counts only where the role can
 * collapse (`canCollapse`), so a santa phone never gets the strip.
 */
export function localFlightView(o: { shown: boolean; pilot: boolean; landed: boolean; collapsed: boolean; role?: Role | null }): LocalFlightView {
  if (o.pilot) return 'cockpit'
  if (!o.shown || o.landed) return 'none'
  return o.collapsed && canCollapse(o.role) ? 'strip' : 'overlay'
}

/**
 * The flight `LocalFlight` has collapsed, for the sleigh strip of the same screen: the strip then offers the
 * way back to it. Outside any component, like the takeoff mark: the two components are siblings.
 */
export interface FlightStrip { round: number; open: () => void }
let strip: FlightStrip | null = null
const stripListeners = new Set<() => void>()

export function publishFlightStrip(next: FlightStrip | null): void {
  if (strip === next) return
  strip = next
  for (const fn of stripListeners) fn()
}

function subscribeStrip(fn: () => void): () => void {
  stripListeners.add(fn)
  return () => { stripListeners.delete(fn) }
}

/** The collapsed flight of this screen, or null. */
export function useFlightStrip(): FlightStrip | null {
  return useSyncExternalStore(subscribeStrip, () => strip)
}

/**
 * Pure: the round a santa phone that does not steer watches, full screen, like the TV: a flight another santa
 * steers, and the same round once the autopilot has taken it over, until it lands. Null: none.
 */
export function watchedRound(prev: number | null, flight: Flight | null, deviceId: string): number | null {
  if (!flight) return null
  if (flightMode(flight) === 'santa' && flight.pilot !== deviceId) return flight.round
  return prev === flight.round ? prev : null
}
