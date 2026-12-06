import { AVATARS, TOYS } from './catalog.ts'
import { KIDS } from './kids.ts'
import { canTakeControl, choosePilot, flightMode, retakable, stopsPassed } from './pilot.ts'
import type { Command, ErrorReason, Fx } from './protocol.ts'
import {
  COUNTDOWN_MS, FLIGHT_TAIL_MS, MAX_DEVICES, MAX_LETTERS_KEPT, MAX_OPEN_LETTERS, MAX_PEOPLE, MAX_TOYS, NAME_MAX,
  SANTA_LEG_MAX_MS, SANTA_TAIL_MS, SLEIGH_DEFAULT, SLEIGH_MAX, SLEIGH_MIN, flightMs,
} from './rules.ts'
import type { Letter, Role, Stop, ToyId, Workshop } from './types.ts'

export type Result = { ok: true; workshop: Workshop; fx: Fx[] } | { ok: false; reason: ErrorReason }

const ROLES: Role[] = ['letters', 'elf', 'santa', 'board']
const WORLD_LETTERS = ['off', 'few', 'many']
const LANGS = ['en', 'pl']
const PERSON_ID = /^p_[a-z0-9]{6,16}$/
/** The parcel a demo starts with: a kid's own pick would need chance, and a new demo is the same every time. */
const DEMO_TOYS: ToyId[] = ['teddy', 'train']

export function createWorkshop(init: {
  code: string; demo: boolean; country: string | null; homeSpot: { lat: number; lon: number } | null; now: number
}): Workshop {
  const w: Workshop = {
    code: init.code, demo: init.demo, country: init.country, homeSpot: init.homeSpot,
    createdAt: init.now, updatedAt: init.now, version: 0, seq: 0,
    settings: init.demo
      ? { worldLetters: 'many', sleighSize: 3, lang: 'en', showOnMap: true }
      : { worldLetters: 'few', sleighSize: SLEIGH_DEFAULT, lang: 'en', showOnMap: true },
    people: init.demo ? [{ id: 'p_demoyou', name: 'You', avatar: 'penguin' }] : [],
    devices: [], letters: [],
    round: 1, flight: null, nextKidAt: null, lastFamilyLetterAt: null, recentKids: [], packedTotal: 0,
  }
  if (init.demo) demoParcel(w, init.now)
  return w
}

/**
 * A demo's first flight always goes through a country: one world kid's parcel waits packed in the sleigh from the
 * start. The kid goes with the second the demo opens. Mutates `w`.
 */
function demoParcel(w: Workshop, now: number): void {
  const first = Math.floor(now / 1000)
  for (let i = 0; i < KIDS.length; i++) {
    const kid = KIDS[(((first + i) % KIDS.length) + KIDS.length) % KIDS.length]
    if (kid.country === 'home') continue
    w.seq += 1
    w.letters.push({
      id: 'L' + w.seq, from: { kind: 'kid', kidId: kid.id },
      items: DEMO_TOYS.map((toy) => ({ toy, packed: true, surprise: false })),
      status: 'in_sleigh', elfDeviceId: null, createdAt: now, round: 1, reindeer: 1 + (w.seq % 3), thanks: null,
    })
    w.recentKids = [kid.id]
    return
  }
}

export function sleighCount(w: Workshop): number {
  return w.letters.filter((l) => l.status === 'in_sleigh').length
}

export function queueCount(w: Workshop): number {
  return w.letters.filter((l) => l.status === 'written' || l.status === 'packing' || l.status === 'ready').length
}

export function activeElf(w: Workshop, deviceId: string | null): boolean {
  if (deviceId === null) return false
  const d = w.devices.find((x) => x.id === deviceId)
  return !!d && d.online && d.role === 'elf'
}

function bump(w: Workshop, now: number): Workshop {
  w.version += 1
  w.updatedAt = now
  return w
}

// Index of the offline device seen longest ago that holds no packing or ready letter, or -1.
function evictable(w: Workshop): number {
  const holders = new Set(w.letters.filter((l) => l.status === 'packing' || l.status === 'ready').map((l) => l.elfDeviceId))
  let pick = -1
  w.devices.forEach((d, i) => {
    if (d.online || holders.has(d.id)) return
    if (pick < 0 || d.lastSeen < w.devices[pick].lastSeen) pick = i
  })
  return pick
}

// A 13th device replaces the offline one seen longest ago; 'full' only when none can go.
export function connectDevice(
  w: Workshop, hello: { deviceId: string; role: Role | null; personId: string | null }, now: number,
): Result {
  const next = structuredClone(w)
  const existing = next.devices.find((d) => d.id === hello.deviceId)
  if (!existing && next.devices.length >= MAX_DEVICES) {
    const i = evictable(next)
    if (i < 0) return { ok: false, reason: 'full' }
    next.devices.splice(i, 1)
  }
  const personId = hello.personId !== null && next.people.some((p) => p.id === hello.personId) ? hello.personId : null
  if (existing) {
    existing.online = true
    existing.lastSeen = now
    existing.role = hello.role ?? existing.role
    existing.personId = personId ?? existing.personId
  } else {
    next.devices.push({ id: hello.deviceId, role: hello.role, personId, online: true, lastSeen: now })
  }
  return { ok: true, workshop: bump(next, now), fx: [] }
}

/** The device goes offline. A device the workshop does not know changes nothing: the same workshop comes back. */
export function disconnectDevice(w: Workshop, deviceId: string, now: number): Workshop {
  if (!w.devices.some((x) => x.id === deviceId)) return w
  const next = structuredClone(w)
  const d = next.devices.find((x) => x.id === deviceId)!
  d.online = false
  d.lastSeen = now
  return bump(next, now)
}

const fail = (reason: ErrorReason): Result => ({ ok: false, reason })

function validIndex(l: Letter, index: unknown): index is number {
  return Number.isInteger(index) && (index as number) >= 0 && (index as number) < l.items.length
}

// Hard cap of MAX_LETTERS_KEPT. Evicts the oldest thanked, then delivered, then flown; never open letters.
export function prune(w: Workshop): void {
  for (const status of ['thanked', 'delivered', 'flown'] as const) {
    while (w.letters.length > MAX_LETTERS_KEPT) {
      const i = w.letters.findIndex((l) => l.status === status)
      if (i < 0) break
      w.letters.splice(i, 1)
    }
  }
}

export function applyCommand(w: Workshop, deviceId: string, cmd: Command, now: number): Result {
  const next = structuredClone(w)
  const device = next.devices.find((d) => d.id === deviceId)
  if (!device) return fail('invalid')
  const fx: Fx[] = []
  const find = (id: string) => next.letters.find((l) => l.id === id)

  switch (cmd.type) {
    case 'setRole': {
      if (!ROLES.includes(cmd.role)) return fail('invalid')
      device.role = cmd.role
      break
    }
    case 'addPerson': {
      const p = cmd.person
      const name = typeof p?.name === 'string' ? p.name.trim() : ''
      if (name.length < 1 || name.length > NAME_MAX) return fail('invalid')
      if (!AVATARS.includes(p.avatar)) return fail('invalid')
      if (typeof p.id !== 'string' || !PERSON_ID.test(p.id) || next.people.some((x) => x.id === p.id)) return fail('invalid')
      if (next.people.length >= MAX_PEOPLE) return fail('invalid')
      next.people.push({ id: p.id, name, avatar: p.avatar })
      device.personId = p.id
      break
    }
    case 'selectPerson': {
      if (cmd.personId !== null && !next.people.some((p) => p.id === cmd.personId)) return fail('invalid')
      device.personId = cmd.personId
      break
    }
    case 'sendLetter': {
      if (!next.people.some((p) => p.id === cmd.personId)) return fail('invalid')
      const toys = cmd.toys
      if (!Array.isArray(toys) || toys.length < 1 || toys.length > MAX_TOYS) return fail('invalid')
      if (new Set(toys).size !== toys.length || !toys.every((t) => TOYS.some((x) => x.id === t))) return fail('invalid')
      const open = next.letters.filter((l) => ['written', 'packing', 'ready', 'in_sleigh'].includes(l.status)).length
      if (open >= MAX_OPEN_LETTERS) return fail('invalid')
      next.seq += 1
      const letter: Letter = {
        id: 'L' + next.seq,
        from: { kind: 'person', personId: cmd.personId },
        items: toys.map((toy) => ({ toy, packed: false, surprise: false })),
        status: 'written', elfDeviceId: null, createdAt: now, round: null,
        reindeer: 1 + (next.seq % 3), thanks: null,
      }
      next.letters.push(letter)
      next.lastFamilyLetterAt = now
      fx.push({ kind: 'newLetter', letterId: letter.id })
      break
    }
    case 'openLetter': {
      const l = find(cmd.letterId)
      if (!l) return fail('not_found')
      if (l.status === 'written') {
        l.status = 'packing'
        l.elfDeviceId = deviceId
      } else if (l.status === 'packing' || l.status === 'ready') {
        // A letter whose elf has left can be taken over; a ready one stays ready.
        if (l.elfDeviceId === deviceId) break
        if (activeElf(next, l.elfDeviceId)) return fail('held')
        l.elfDeviceId = deviceId
      } else return fail('invalid')
      break
    }
    case 'togglePacked':
    case 'useSurprise': {
      const l = find(cmd.letterId)
      if (!l) return fail('not_found')
      if (l.status !== 'packing' && l.status !== 'ready') return fail('invalid')
      if (l.elfDeviceId !== deviceId) return fail('held')
      if (!validIndex(l, cmd.index)) return fail('invalid')
      const item = l.items[cmd.index]
      const wasPacked = item.packed
      if (cmd.type === 'useSurprise') {
        // The swap waits to be packed like any toy; a second one takes it back to the wish.
        item.surprise = !item.surprise
        item.packed = false
      } else item.packed = !item.packed
      if (item.packed && !wasPacked) fx.push({ kind: 'packed', letterId: l.id })
      l.status = l.items.every((i) => i.packed) ? 'ready' : 'packing'
      break
    }
    case 'markReady': {
      const l = find(cmd.letterId)
      if (!l) return fail('not_found')
      if (l.status !== 'ready') return fail('invalid')
      if (sleighCount(next) >= next.settings.sleighSize) return fail('sleigh_full')
      l.status = 'in_sleigh'
      next.packedTotal += 1
      fx.push({ kind: 'inSleigh', letterId: l.id })
      if (sleighCount(next) >= next.settings.sleighSize) fx.push({ kind: 'sleighFull' })
      break
    }
    case 'takeOff': {
      if (next.flight !== null) return fail('flying')
      const loaded = next.letters.filter((l) => l.status === 'in_sleigh')
      if (loaded.length === 0) return fail('empty')
      const stops: Stop[] = []
      let home = false
      for (const l of loaded) {
        if (l.from.kind === 'person') home = true
        else {
          const kidId = l.from.kidId
          const country = KIDS.find((k) => k.id === kidId)?.country
          if (country && !stops.includes(country)) stops.push(country)
        }
        l.status = 'flown'
        l.round = next.round
      }
      // A flight always has a stop: a sleigh of letters from kids no longer known still lands at home.
      if (home || stops.length === 0) stops.push('home')
      const startsAt = now + COUNTDOWN_MS
      // An online santa steers the sleigh; `endsAt` is then only a safety fuse. Without one it flies on its own.
      const pilot = choosePilot(next, deviceId)
      // `by` remembers who pressed: with no santa online, that elf may take the reins later (`canTakeControl`).
      next.flight = pilot === null
        ? { round: next.round, startsAt, endsAt: startsAt + flightMs(stops.length), stops, mode: 'auto', by: deviceId }
        : {
            round: next.round, startsAt, endsAt: startsAt + stops.length * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS, stops,
            mode: 'santa', pilot, reached: 0, movedAt: startsAt, by: deviceId,
          }
      next.round += 1
      fx.push({ kind: 'takeoff' })
      break
    }
    case 'dropGift': {
      const f = next.flight
      if (!f || flightMode(f) !== 'santa') return fail('invalid')
      if (f.pilot !== deviceId) return fail('held')
      const reached = f.reached ?? 0
      if (cmd.index !== reached || reached >= f.stops.length || now < f.startsAt) return fail('invalid')
      const stop = f.stops[reached]
      f.reached = reached + 1
      f.movedAt = now
      // After the last stop the sleigh flies home, and botTick lands it.
      if (f.reached === f.stops.length) f.endsAt = now + SANTA_TAIL_MS
      fx.push({ kind: 'dropped', stop })
      break
    }
    case 'takeControl': {
      // Wrong mode or wrong moment (the countdown, the last half stop, the tail) is invalid; a wrong device is held.
      const f = next.flight
      if (!retakable(f, now)) return fail('invalid')
      if (!canTakeControl(next, deviceId, now)) return fail('held')
      // The santa goes on from where the auto flight is: the stops it has passed are dropped.
      const reached = stopsPassed(f, now)
      f.mode = 'santa'
      f.pilot = deviceId
      f.reached = reached
      f.movedAt = now
      f.endsAt = now + (f.stops.length - reached) * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS
      break
    }
    case 'deliver': {
      const l = find(cmd.letterId)
      if (!l) return fail('not_found')
      if (l.status !== 'flown' || l.from.kind !== 'person') return fail('invalid')
      l.status = 'delivered'
      fx.push({ kind: 'delivered', letterId: l.id })
      break
    }
    case 'thank': {
      const l = find(cmd.letterId)
      if (!l) return fail('not_found')
      if (l.status !== 'delivered') return fail('invalid')
      if (cmd.cookies !== l.items.length || cmd.carrots !== l.reindeer) return fail('count')
      l.status = 'thanked'
      l.thanks = { cookies: cmd.cookies, carrots: cmd.carrots }
      fx.push({ kind: 'thanked', letterId: l.id })
      break
    }
    case 'updateSettings': {
      const patch = (cmd.patch ?? {}) as Record<string, unknown>
      const s = next.settings
      if (typeof patch.sleighSize === 'number' && Number.isFinite(patch.sleighSize)) {
        s.sleighSize = Math.min(SLEIGH_MAX, Math.max(SLEIGH_MIN, Math.round(patch.sleighSize)))
      }
      if (typeof patch.worldLetters === 'string' && WORLD_LETTERS.includes(patch.worldLetters)) {
        s.worldLetters = patch.worldLetters as typeof s.worldLetters
      }
      if (typeof patch.lang === 'string' && LANGS.includes(patch.lang)) s.lang = patch.lang as typeof s.lang
      if (typeof patch.showOnMap === 'boolean') s.showOnMap = patch.showOnMap
      break
    }
    case 'newGame': {
      next.letters = []
      next.flight = null
      next.round = 1
      next.nextKidAt = null
      next.recentKids = []
      break
    }
    default:
      return fail('invalid')
  }

  prune(next)
  return { ok: true, workshop: bump(next, now), fx }
}
