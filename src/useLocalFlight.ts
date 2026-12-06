import type { Device, Flight, Workshop } from '../shared/types.ts'

/** A flight that set off this long before the press still answers it: the clocks never agree to the millisecond. */
const PRESS_SLACK_MS = 1000

/**
 * "Take off!" was pressed on this device: `workshop.round` at that moment, which is the round the flight
 * gets if the server accepts the command, and the server time of the press. Kept only in memory.
 */
let mark: { round: number; at: number } | null = null
/**
 * The flight this device started, by its `startsAt`. Rounds start over at "New game", so a round number
 * alone could point at someone else's flight later on; the start time is unique to each takeoff.
 */
let mine: number | null = null

/** Called by the "Take off!" button on this device, just before the command goes out. `at` is the server clock. */
export function markLocalTakeoff(round: number, at: number): void {
  mark = { round, at }
}

/** For tests. */
export function resetLocalTakeoff(): void {
  mark = null
  mine = null
}

/**
 * Called with every state. The first flight of the marked round that set off after the press is this
 * device's own; the mark is then used up, so it can never claim a later flight. Returns that flight's `startsAt`.
 */
export function claimLocalTakeoff(flight: Flight | null): number | null {
  if (flight && mark && flight.round === mark.round && flight.startsAt > mark.at - PRESS_SLACK_MS) {
    mine = flight.startsAt
    mark = null
  }
  return mine
}

/**
 * Whether this device should play the flight itself: it started this very flight
 * and no TV (an online board) is there to show it.
 */
export function isLocalFlight(flight: Flight | null, mineStartsAt: number | null, devices: Device[]): boolean {
  if (flight === null || mineStartsAt === null || flight.startsAt !== mineStartsAt) return false
  return !devices.some((d) => d.online && d.role === 'board')
}

/** True while the flight this device started is in the air and no board is online to show it. */
export function useLocalFlight(workshop: Workshop, _deviceId: string): boolean {
  return isLocalFlight(workshop.flight, claimLocalTakeoff(workshop.flight), workshop.devices)
}
