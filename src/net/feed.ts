import type { ErrorReason, Fx, ServerMsg, WorldView } from '../../shared/protocol.ts'
import type { Workshop } from '../../shared/types.ts'

/**
 * The server's last refusal. Every error is a new note with a key of its own, so the same reason twice
 * still reaches its screen twice; the next state clears it.
 */
export interface ErrorNote { reason: ErrorReason; cmdId: string | null; key: number }

export interface FeedHandlers {
  state(workshop: Workshop, now: number): void
  world(world: WorldView): void
  fx(list: Fx[]): void
  error(note: ErrorNote | null): void
  steer?(s: Steer): void
  /** Demo rooms only: the server's own numbers. */
  live?(m: LiveNumbers): void
}

/** What a `live` message tells the demo page: the room's open sockets, the messages sent to it, the server's uptime. */
export interface LiveNumbers { sockets: number; sent: number; upMs: number }

export interface Steer { x: number; y: number; at: number }

/** The last steer with the flight round it arrived under. */
export type HeldSteer = { steer: Steer; round: number } | null

/** A steer counts for `lastSteer` only while a flight exists; without one it is dropped. */
export function heldAfterSteer(steer: Steer, flightRound: number | undefined): HeldSteer {
  return flightRound === undefined ? null : { steer, round: flightRound }
}

/** A new state keeps the held steer only if the flight is still the same round. */
export function heldAfterState(held: HeldSteer, flightRound: number | undefined): HeldSteer {
  return held && flightRound === held.round ? held : null
}

/**
 * The last steer of the flight in the air, kept outside React: up to 15 steers a second must not re-render
 * a screen. `state` gets every state's flight round, `steer` every steer heard and every one this device sends
 * itself (the pilot never hears its own), `reset` a new connection.
 */
export function steerKeeper() {
  let round: number | undefined
  let held: HeldSteer = null
  return {
    state(flightRound: number | undefined): void {
      round = flightRound
      held = heldAfterState(held, round)
    },
    steer(s: Steer): void {
      held = heldAfterSteer(s, round)
    },
    reset(): void {
      round = undefined
      held = null
    },
    get(): Steer | null {
      return held?.steer ?? null
    },
  }
}

/** Routes each server message to the part of the screen's state it changes. A type it does not know is ignored. */
export function workshopFeed(h: FeedHandlers): (m: ServerMsg) => void {
  let key = 0
  return (m) => {
    if (m.t === 'state') {
      h.state(m.workshop, m.now)
      h.error(null)
    } else if (m.t === 'world') h.world(m.world)
    else if (m.t === 'fx') h.fx(m.fx)
    else if (m.t === 'steer') h.steer?.({ x: m.x, y: m.y, at: m.at })
    else if (m.t === 'live') h.live?.({ sockets: m.sockets, sent: m.sent, upMs: m.upMs })
    else if (m.t === 'error') h.error({ reason: m.reason, cmdId: m.cmdId ?? null, key: ++key })
  }
}

/** Hands a value to every subscriber. One that throws is logged; the others still get it. */
export function fanOut<T>(subs: Iterable<(v: T) => void>, value: T, log: (msg: string, err: unknown) => void = console.error): void {
  for (const fn of subs) {
    try {
      fn(value)
    } catch (err) {
      log('[workshop] an fx subscriber failed', err)
    }
  }
}
