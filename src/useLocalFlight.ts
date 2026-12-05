import type { Device, Flight, Workshop } from '../shared/types.ts'

/**
 * The round this device asked to fly: `workshop.round` when "Take off!" was pressed, which is the
 * round the flight gets if the server accepts the command. Kept only in memory.
 */
let takeoffRound: number | null = null

/** Called by the "Take off!" button on this device, just before the command goes out. */
export function markLocalTakeoff(round: number): void {
  takeoffRound = round
}

/** For tests. */
export function resetLocalTakeoff(): void {
  takeoffRound = null
}

/**
 * Whether this device should play the flight itself: it started this very flight
 * and no TV (an online board) is there to show it.
 */
export function isLocalFlight(flight: Flight | null, markedRound: number | null, devices: Device[]): boolean {
  if (flight === null || markedRound === null || flight.round !== markedRound) return false
  return !devices.some((d) => d.online && d.role === 'board')
}

/** True while the flight this device started is in the air and no board is online to show it. */
export function useLocalFlight(workshop: Workshop, _deviceId: string): boolean {
  return isLocalFlight(workshop.flight, takeoffRound, workshop.devices)
}
