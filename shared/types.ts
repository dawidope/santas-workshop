export type Role = 'letters' | 'elf' | 'santa' | 'board'
export type ToyGroup = 'move' | 'cuddly' | 'build' | 'play'
export type ToyId = 'car' | 'train' | 'plane' | 'rocket' | 'boat' | 'tractor'
  | 'teddy' | 'doll' | 'dino' | 'puppy' | 'kitten' | 'unicorn'
  | 'blocks' | 'puzzle' | 'robot' | 'boardgame' | 'marbles' | 'top'
  | 'drum' | 'book' | 'ball' | 'crayons' | 'guitar' | 'sled'
export type AvatarId = 'reindeer' | 'penguin' | 'polarbear' | 'fox' | 'owl' | 'hare' | 'seal' | 'robin'
export type Lang = 'en' | 'pl'
export type WorldLetters = 'off' | 'few' | 'many'
export type LetterStatus = 'written' | 'packing' | 'ready' | 'in_sleigh' | 'flown' | 'delivered' | 'thanked'
export type Stop = string // ISO 3166-1 alpha-2 kraju wirtualnego dziecka albo 'home'

export interface Settings { worldLetters: WorldLetters; sleighSize: number; lang: Lang; showOnMap: boolean }
export interface Person { id: string; name: string; avatar: AvatarId }
export interface Device { id: string; role: Role | null; personId: string | null; online: boolean; lastSeen: number }
export interface LetterItem { toy: ToyId; packed: boolean; surprise: boolean }
export type LetterFrom = { kind: 'person'; personId: string } | { kind: 'kid'; kidId: string }
export interface Letter {
  id: string                 // 'L' + kolejny numer (Workshop.seq)
  from: LetterFrom
  items: LetterItem[]        // 1–3, różne zabawki
  status: LetterStatus
  elfDeviceId: string | null // kto trzyma list w pakowaniu
  createdAt: number
  round: number | null       // ustawiane przy starcie sań
  reindeer: number           // 1–3: ile marchewek przy podziękowaniu
  thanks: { cookies: number; carrots: number } | null
}
export interface Flight {
  round: number; startsAt: number; endsAt: number; stops: Stop[]
  mode?: 'auto' | 'santa'   // missing = 'auto' (stored by production deploy #1)
  pilot?: string | null     // the deviceId steering a 'santa' flight
  reached?: number          // stops already dropped (0..stops.length); in 'auto' only as the santa left it
  by?: string               // the device that pressed "Take off!" (missing on flights stored before it was kept)
  movedAt?: number          // server time of the last drop, or of the start
}
export interface Workshop {
  code: string; demo: boolean
  country: string | null                       // z context.geo przy założeniu
  homeSpot: { lat: number; lon: number } | null // zaokrąglone do 5°
  createdAt: number; updatedAt: number; version: number; seq: number
  settings: Settings
  people: Person[]; devices: Device[]; letters: Letter[]
  round: number; flight: Flight | null
  nextKidAt: number | null; lastFamilyLetterAt: number | null; recentKids: string[]
  packedTotal: number
}
