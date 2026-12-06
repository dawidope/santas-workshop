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

/** A round this device plays, and the latest it can still be in the air: the `endsAt` it first had (a takeover lands by then). */
export interface Played { round: number; until: number }

/**
 * Pure: the round this device plays itself after this state. The flight it started (`local`) gives its round; the
 * autopilot's takeover rewrites the flight's start, so the press no longer matches it, but not its round, and the
 * same round goes on being played. It is forgotten when no flight is in the air, another round is, or its first
 * `endsAt` is past (`now`): a round number met again after "New game" is someone else's flight.
 */
export function playedRound(prev: Played | null, flight: Flight | null, local: boolean, now: number): Played | null {
  if (!flight) return null
  if (local) return prev?.round === flight.round ? prev : { round: flight.round, until: flight.endsAt }
  return prev?.round === flight.round && now <= prev.until ? prev : null
}

/** Whether this device goes on playing a flight it no longer matches by its start: the round it played, once steered (taken over), and still no TV. */
export function keptLocal(flight: Flight | null, p: Played | null, devices: Device[]): boolean {
  return flight !== null && p !== null && flight.round === p.round && flight.reached !== undefined && !devices.some((d) => d.online && d.role === 'board')
}

/** Whether this device plays the flight in the air itself, full screen: one it started, or that one after a takeover. `now` is the server clock. */
export function localFlightShown(workshop: Workshop, deviceId: string, now: number): boolean {
  const role = workshop.devices.find((d) => d.id === deviceId)?.role ?? null
  const local = isLocalFlight(workshop.flight, claimLocalTakeoff(workshop.flight, now, role), workshop.devices, deviceId)
  played = playedRound(played, workshop.flight, local, now)
  return local || keptLocal(workshop.flight, played, workshop.devices)
}

/** True while the flight this device started is in the air (also once the autopilot has it) and no board is online to show it. */
export function useLocalFlight(workshop: Workshop, deviceId: string, serverNow: () => number): boolean {
  return localFlightShown(workshop, deviceId, serverNow())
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
