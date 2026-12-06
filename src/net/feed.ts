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
}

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

/** Routes each server message to the part of the screen's state it changes. */
export function workshopFeed(h: FeedHandlers): (m: ServerMsg) => void {
  let key = 0
  return (m) => {
    if (m.t === 'state') {
      h.state(m.workshop, m.now)
      h.error(null)
    } else if (m.t === 'world') h.world(m.world)
    else if (m.t === 'fx') h.fx(m.fx)
    else if (m.t === 'steer') h.steer?.({ x: m.x, y: m.y, at: m.at })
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
