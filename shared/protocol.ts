import type { Person, Role, Settings, Stop, ToyId, Workshop } from './types.ts'
export type Command =
  | { type: 'setRole'; role: Role }
  | { type: 'addPerson'; person: Person }
  | { type: 'selectPerson'; personId: string | null }
  | { type: 'sendLetter'; personId: string; toys: ToyId[] }
  | { type: 'openLetter'; letterId: string }
  | { type: 'togglePacked'; letterId: string; index: number }
  | { type: 'useSurprise'; letterId: string; index: number }
  | { type: 'markReady'; letterId: string }
  | { type: 'takeOff' }
  | { type: 'deliver'; letterId: string }
  | { type: 'thank'; letterId: string; cookies: number; carrots: number }
  | { type: 'updateSettings'; patch: Partial<Settings> }
  | { type: 'newGame' }
  | { type: 'dropGift'; index: number }
  /** Takes the reins of an auto flight back (see `canTakeControl` in pilot.ts). */
  | { type: 'takeControl' }
export type FxKind = 'newLetter' | 'packed' | 'inSleigh' | 'sleighFull' | 'takeoff' | 'landed' | 'delivered' | 'thanked' | 'dropped'
export interface Fx { kind: FxKind; letterId?: string; stop?: Stop }
export type ErrorReason = 'bad_message' | 'not_found' | 'invalid' | 'held' | 'sleigh_full' | 'empty' | 'flying' | 'count' | 'full' | 'rate'
export interface WorldView { packedToday: number; open: number | null; countries: number | null; recent: { country: string; at: number }[] }
export type ClientMsg =
  | { t: 'hello'; deviceId: string; role: Role | null; personId: string | null }
  | { t: 'cmd'; cmdId: string; cmd: Command }
  /** The pilot's finger on the map (viewBox 1200×600). No cmdId, no ack, never resent; the hub drops what it does not take. */
  | { t: 'steer'; x: number; y: number }
export type ServerMsg =
  | { t: 'state'; now: number; workshop: Workshop }
  | { t: 'fx'; fx: Fx[] }
  | { t: 'world'; world: WorldView }
  | { t: 'ack'; cmdId: string }
  | { t: 'error'; cmdId?: string; reason: ErrorReason }
  /** The pilot's steer, relayed to the room's other sockets; `at` is server time. Not part of the state. */
  | { t: 'steer'; x: number; y: number; at: number }
  /**
   * Demo rooms only: the server's own numbers for the demo page. The room's open sockets, the messages the server has
   * sent to the room since it loaded (this one included), and how long the server has been up. Older screens ignore it.
   */
  | { t: 'live'; sockets: number; sent: number; upMs: number }
// Kody zamknięcia WebSocket: 4000 brak hello w 5 s, 4001 zastąpione nowszym połączeniem
// tego samego urządzenia, 4004 nieznany lub wygasły warsztat, 1009 wiadomość > 4 KB, 1012 restart serwera.
