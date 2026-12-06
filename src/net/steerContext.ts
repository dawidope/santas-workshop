import { createContext } from 'react'
import type { Steer } from './feed.ts'

/** What a screen that watches a flight Santa steers needs from the connection. */
export interface SteerFeed {
  /** Every sleigh position the pilot's phone sends, as it arrives. */
  onSteer: (fn: (s: Steer) => void) => () => void
  /**
   * The last position heard (or, on the pilot's phone, sent) for the flight in the air, for a screen that joins in
   * the middle and for the first leg after a takeover. A function, stable for the connection: a steer re-renders nothing.
   */
  getLastSteer: () => Steer | null
}

/**
 * The flight overlay is drawn from several screens (the TV, a phone with no TV in the room, Santa's phone once
 * the autopilot flies); it takes the steering from here, so none of them has to hand it down. Outside a
 * workshop (the lab) nothing is ever steered.
 */
export const SteerContext = createContext<SteerFeed>({ onSteer: () => () => {}, getLastSteer: () => null })
