import type { Person, Role, Settings, ToyId, Workshop } from './types.ts'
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
export type FxKind = 'newLetter' | 'packed' | 'inSleigh' | 'sleighFull' | 'takeoff' | 'landed' | 'delivered' | 'thanked'
export interface Fx { kind: FxKind; letterId?: string }
export type ErrorReason = 'bad_message' | 'not_found' | 'invalid' | 'held' | 'sleigh_full' | 'empty' | 'flying' | 'count' | 'full' | 'rate'
export interface WorldView { packedToday: number; open: number | null; countries: number | null; recent: { country: string; at: number }[] }
export type ClientMsg =
  | { t: 'hello'; deviceId: string; role: Role | null; personId: string | null }
  | { t: 'cmd'; cmdId: string; cmd: Command }
export type ServerMsg =
  | { t: 'state'; now: number; workshop: Workshop }
  | { t: 'fx'; fx: Fx[] }
  | { t: 'world'; world: WorldView }
  | { t: 'ack'; cmdId: string }
  | { t: 'error'; cmdId?: string; reason: ErrorReason }
// Kody zamknięcia WebSocket: 4000 brak hello w 5 s, 4001 zastąpione nowszym połączeniem
// tego samego urządzenia, 4004 nieznany lub wygasły warsztat, 1009 wiadomość > 4 KB, 1012 restart serwera.
