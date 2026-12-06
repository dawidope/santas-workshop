import type { Workshop } from './types.ts'

// Workshop
export const SLEIGH_DEFAULT = 4
export const SLEIGH_MIN = 2
export const SLEIGH_MAX = 6
export const MAX_TOYS = 3
export const MAX_PEOPLE = 12
export const MAX_DEVICES = 12
export const NAME_MAX = 20
export const MAX_LETTERS_KEPT = 40
export const MAX_OPEN_LETTERS = 20

// Flight
export const COUNTDOWN_MS = 3000
export const FLIGHT_STOP_MS = 3000
export const FLIGHT_TAIL_MS = 2000

// Virtual kids
export const KID_QUEUE_MAX = 2
export const RECENT_KIDS = 6
export const FAMILY_ACTIVE_MS = 600_000
export const KID_DELAY = {
  few: [8000, 20000],
  many: [4000, 8000],
  familyFew: [60000, 120000],
  familyMany: [30000, 60000],
} as const

// Persistence and server
export const TTL_MS = 7 * 86_400_000
export const DEMO_TTL_MS = 2 * 3_600_000
export const PERSIST_DEBOUNCE_MS = 2000
/** However long the changes go on, a room saves at most this long after its first unsaved one. */
export const PERSIST_MAX_WAIT_MS = 10_000
/** A failed save is tried again after these waits, the last one repeating, with no new change needed. */
export const PERSIST_RETRY_MS: readonly number[] = [2000, 5000, 10_000]
export const DROP_EMPTY_MS = 60_000
export const WORLD_EVERY_MS = 5000
export const HELLO_TIMEOUT_MS = 5000
export const MAX_MSG_BYTES = 4096

export function flightMs(stops: number): number {
  return stops * FLIGHT_STOP_MS + FLIGHT_TAIL_MS
}

export function isExpired(w: Workshop, now: number): boolean {
  return now - w.updatedAt > (w.demo ? DEMO_TTL_MS : TTL_MS)
}
