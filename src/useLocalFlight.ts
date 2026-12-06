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

/** Called by the "Take off!" button on this device, just before the command goes out. `at` is the server clock. */
export function markLocalTakeoff(round: number, at: number, role?: Role | null): void {
  mark = { round, at, role }
}

/** For tests. */
export function resetLocalTakeoff(): void {
  mark = null
  mine = null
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

/** True while the flight this device started is in the air and no board is online to show it. */
export function useLocalFlight(workshop: Workshop, deviceId: string, serverNow: () => number): boolean {
  const role = workshop.devices.find((d) => d.id === deviceId)?.role ?? null
  return isLocalFlight(workshop.flight, claimLocalTakeoff(workshop.flight, serverNow(), role), workshop.devices, deviceId)
}
