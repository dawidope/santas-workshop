import type { Command, Fx, WorldView } from '../../shared/protocol.ts'
import type { Device, Person, Workshop } from '../../shared/types.ts'
import type { Steer } from '../net/feed.ts'

/** What Workshop.tsx hands to every role screen (Letters, Elf, Board, Santa). */
export interface RoleScreenProps {
  workshop: Workshop
  deviceId: string
  me: Device
  person: Person | null
  send: (cmd: Command) => string
  onFx: (fn: (fx: Fx[]) => void) => () => void
  /** The pilot's phone says where the sleigh is, in the world map's units. Sent only while connected, never queued. */
  steer: (x: number, y: number) => void
  /** Every sleigh position another screen's pilot sends, as it arrives. */
  onSteer: (fn: (s: Steer) => void) => () => void
  /** The last position heard for the flight in the air, for a screen that joins in the middle. */
  lastSteer: Steer | null
  /** Date.now() corrected by the server clock offset. */
  serverNow: () => number
  /** The whole world's sums; the server sends them to boards only, so it stays null elsewhere. */
  world: WorldView | null
  /** `?frame=1`: the screen is a frame inside the demo page. */
  frame: boolean
}
