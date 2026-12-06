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
/** The auto flight drops a stop's gifts at this share of the stop: from there on the stop counts as passed. */
export const AUTO_DROP_SHARE = 0.5

// Santa's flight: the child in the santa role steers the sleigh
/** A santa flight's safety fuse: `endsAt` allows this long per stop. */
export const SANTA_LEG_MAX_MS = 90_000
/** The autopilot takes over once the pilot device has been offline longer than this. */
export const PILOT_GRACE_MS = 10_000
/** ...or when the pilot has not steered at all this long after the start. */
export const PILOT_START_IDLE_MS = 20_000
/** ...or when the pilot has neither steered nor dropped a gift for this long. */
export const PILOT_IDLE_MS = 60_000
/** Steer messages a socket may send per second; the rest are dropped. */
export const STEER_PER_SEC = 15
/** In map units (viewBox 1200×600): the sleigh this close to its stop can drop the gift. */
export const DROP_RADIUS = 60
/** In map units: on the harder level, the stop lights up when the sleigh is this close. */
export const HINT_RADIUS = 160
/** On the harder level, the stop lights up anyway after this long searching. */
export const HARD_HINT_AFTER_MS = 20_000
/** After a drop, the next drop button waits this long. */
export const DROP_COOLDOWN_MS = 1_500
/** After the last drop the steered sleigh flies home this long: the "Home!" card, the landing and the "Ho ho ho!". */
export const SANTA_TAIL_MS = 4500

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
/** A demo room hears the server's own numbers (`live`) after every change, and at least this often. */
export const LIVE_EVERY_MS = 5000
export const HELLO_TIMEOUT_MS = 5000
export const MAX_MSG_BYTES = 4096

export function flightMs(stops: number): number {
  return stops * FLIGHT_STOP_MS + FLIGHT_TAIL_MS
}

export function isExpired(w: Workshop, now: number): boolean {
  return now - w.updatedAt > (w.demo ? DEMO_TTL_MS : TTL_MS)
}
