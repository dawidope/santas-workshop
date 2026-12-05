import type { Command, Fx } from '../../shared/protocol.ts'
import type { Device, Person, Workshop } from '../../shared/types.ts'

/** What Workshop.tsx hands to every role screen (Letters, Elf, Board, Santa). */
export interface RoleScreenProps {
  workshop: Workshop
  deviceId: string
  me: Device
  person: Person | null
  send: (cmd: Command) => string
  onFx: (fn: (fx: Fx[]) => void) => () => void
  /** Date.now() corrected by the server clock offset. */
  serverNow: () => number
  /** `?frame=1`: the screen is a frame inside the demo page. */
  frame: boolean
}
