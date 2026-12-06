import { describe, expect, it } from 'vitest'
import { botTick } from './bots.ts'
import { KIDS } from './kids.ts'
import { choosePilot } from './pilot.ts'
import { activeElf, applyCommand, prune, connectDevice, createWorkshop, disconnectDevice, queueCount, sleighCount } from './reducer.ts'
import { FLIGHT_STOP_MS, FLIGHT_TAIL_MS, SANTA_LEG_MAX_MS, SANTA_TAIL_MS, flightMs } from './rules.ts'
import { base, kidLetter, ok, why } from './testkit.ts'
import type { Command } from './protocol.ts'
import type { Workshop } from './types.ts'

const run = (w: Workshop, d: string, cmd: Command, now = 1000) => applyCommand(w, d, cmd, now)
const send = (w: Workshop, toys: ('car' | 'ball' | 'teddy')[] = ['car']) =>
  ok(run(w, 'd2', { type: 'sendLetter', personId: 'p_ania01', toys })).workshop
const pack = (w: Workshop, id: string, dev = 'd1') => {
  let cur = ok(run(w, dev, { type: 'openLetter', letterId: id })).workshop
  const l = cur.letters.find((x) => x.id === id)!
  for (let i = 0; i < l.items.length; i++) cur = ok(run(cur, dev, { type: 'togglePacked', letterId: id, index: i })).workshop
  return cur
}
const loaded = (w: Workshop, id: string) => ok(run(pack(w, id), 'd1', { type: 'markReady', letterId: id })).workshop
// Adds a device in the santa role. Mutates and returns `w`.
const santa = (w: Workshop, id: string, lastSeen = 0, online = true) => {
  w.devices.push({ id, role: 'santa', personId: null, online, lastSeen })
  return w
}
// Santa d3 takes off at 5000 to MX and JP: the flight starts at 8000.
const santaFlight = () => {
  const w = santa(kidLetter(kidLetter(base(), 'mateo', 'in_sleigh'), 'yuki', 'in_sleigh'), 'd3')
  return ok(applyCommand(w, 'd3', { type: 'takeOff' }, 5000)).workshop
}
const drop = (w: Workshop, index: number, now: number, by = 'd3') => applyCommand(w, by, { type: 'dropGift', index }, now)

describe('reducer', () => {
  it('createWorkshop sets defaults', () => {
    const w = createWorkshop({ code: 'PINE-42', demo: false, country: 'PL', homeSpot: null, now: 0 })
    expect(w.settings).toEqual({ worldLetters: 'few', sleighSize: 4, lang: 'en', showOnMap: true })
    expect([w.round, w.version, w.seq, w.letters, w.flight]).toEqual([1, 0, 0, [], null])
    expect(createWorkshop({ code: 'STAR-23', demo: true, country: null, homeSpot: null, now: 0 }).settings).toMatchObject({ worldLetters: 'many', sleighSize: 3 })
    expect(createWorkshop({ code: 'STAR-23', demo: true, country: null, homeSpot: null, now: 0 }).people).toEqual([{ id: 'p_demoyou', name: 'You', avatar: 'penguin' }])
  })

  it('a demo workshop starts with one packed parcel from a world kid in the sleigh; a family one starts empty', () => {
    const now = 1_765_000_123_456
    const w = createWorkshop({ code: 'STAR-23', demo: true, country: null, homeSpot: null, now })
    const kid = KIDS[Math.floor(now / 1000) % KIDS.length]
    expect(w.letters).toEqual([{
      id: 'L1', from: { kind: 'kid', kidId: kid.id },
      items: [{ toy: 'teddy', packed: true, surprise: false }, { toy: 'train', packed: true, surprise: false }],
      status: 'in_sleigh', elfDeviceId: null, createdAt: now, round: 1, reindeer: 2, thanks: null,
    }])
    expect([w.seq, sleighCount(w), queueCount(w), w.round, w.flight]).toEqual([1, 1, 0, 1, null])
    // The kid changes with the second the demo opens, so two demos rarely fly to the same country first.
    const next = createWorkshop({ code: 'STAR-24', demo: true, country: null, homeSpot: null, now: now + 1000 })
    expect(next.letters[0].from).toEqual({ kind: 'kid', kidId: KIDS[(Math.floor(now / 1000) + 1) % KIDS.length].id })
    // Its first flight goes through that kid's country.
    const flown = ok(applyCommand(santa(w, 'd3'), 'd3', { type: 'takeOff' }, now)).workshop
    expect(flown.flight!.stops).toEqual([kid.country])
    const family = createWorkshop({ code: 'PINE-42', demo: false, country: 'PL', homeSpot: null, now })
    expect([family.letters, family.seq, sleighCount(family)]).toEqual([[], 0, 0])
  })

  it('connectDevice keeps the earlier role when hello has none, and rejects a 13th device while all 12 are online', () => {
    const w = base()
    const r = ok(connectDevice(w, { deviceId: 'd1', role: null, personId: null }, 50))
    expect(r.workshop.devices.find((d) => d.id === 'd1')).toMatchObject({ role: 'elf', online: true, lastSeen: 50 })
    expect(r.workshop.version).toBe(1)
    expect(r.workshop.updatedAt).toBe(50)
    const n = ok(connectDevice(w, { deviceId: 'new', role: null, personId: 'p_nobody' }, 5)).workshop.devices.at(-1)
    expect(n).toMatchObject({ id: 'new', role: null, personId: null })
    expect(ok(connectDevice(w, { deviceId: 'd1', role: 'board', personId: 'p_ania01' }, 5)).workshop.devices[0]).toMatchObject({ role: 'board', personId: 'p_ania01' })
    let cur = w
    for (let i = 0; i < 10; i++) cur = ok(connectDevice(cur, { deviceId: 'x' + i, role: null, personId: null }, 1)).workshop
    expect(cur.devices).toHaveLength(12)
    expect(why(connectDevice(cur, { deviceId: 'x13', role: null, personId: null }, 1))).toBe('full')
    expect(ok(connectDevice(cur, { deviceId: 'x1', role: null, personId: null }, 1)).workshop.devices).toHaveLength(12)
  })

  it('connectDevice evicts the offline device seen longest ago to make room for a 13th', () => {
    let cur = base()
    for (let i = 0; i < 10; i++) cur = ok(connectDevice(cur, { deviceId: 'x' + i, role: null, personId: null }, 10 + i)).workshop
    cur = disconnectDevice(cur, 'x3', 100)
    cur = disconnectDevice(cur, 'x7', 50)
    cur = disconnectDevice(cur, 'x8', 70)
    const r = ok(connectDevice(cur, { deviceId: 'new', role: 'letters', personId: 'p_ania01' }, 200)).workshop
    expect(r.devices).toHaveLength(12)
    expect(r.devices.map((d) => d.id)).not.toContain('x7')
    expect(r.devices.map((d) => d.id)).toEqual(expect.arrayContaining(['x3', 'x8']))
    expect(r.devices.at(-1)).toMatchObject({ id: 'new', role: 'letters', personId: 'p_ania01', online: true, lastSeen: 200 })
  })

  it('connectDevice never evicts an offline elf holding a packing or ready letter', () => {
    let cur = base()
    for (let i = 0; i < 10; i++) cur = ok(connectDevice(cur, { deviceId: 'x' + i, role: null, personId: null }, 10 + i)).workshop
    kidLetter(cur, 'yuki', 'packing', { elfDeviceId: 'd1' })
    kidLetter(cur, 'mateo', 'ready', { elfDeviceId: 'x4' })
    kidLetter(cur, 'lukas', 'in_sleigh', { elfDeviceId: 'x5' })
    cur = disconnectDevice(cur, 'd1', 20)
    cur = disconnectDevice(cur, 'x4', 30)
    expect(why(connectDevice(cur, { deviceId: 'new', role: null, personId: null }, 200))).toBe('full')
    cur = disconnectDevice(cur, 'x5', 90)
    const r = ok(connectDevice(cur, { deviceId: 'new', role: null, personId: null }, 200)).workshop
    expect(r.devices.map((d) => d.id)).not.toContain('x5')
    expect(r.devices.map((d) => d.id)).toEqual(expect.arrayContaining(['d1', 'x4', 'new']))
  })

  it('disconnectDevice marks the device offline', () => {
    const w = disconnectDevice(base(), 'd1', 70)
    expect(w.devices[0]).toMatchObject({ online: false, lastSeen: 70 })
    expect(w.version).toBe(1)
    expect(activeElf(w, 'd1')).toBe(false)
  })

  it('disconnectDevice leaves the workshop as it is for a device it does not know: no new version to send', () => {
    const w = base()
    expect(disconnectDevice(w, 'nobody', 70)).toBe(w)
    expect(w.version).toBe(0)
  })

  it('addPerson trims the name and rejects empty, 21 chars, unknown avatar, bad or duplicate id, 13th person', () => {
    const add = (w: Workshop, person: { id: string; name: string; avatar: string }) =>
      run(w, 'd1', { type: 'addPerson', person: person as never })
    const w = base()
    const r = ok(add(w, { id: 'p_bob12345', name: '  Bob  ', avatar: 'owl' }))
    expect(r.workshop.people.at(-1)).toEqual({ id: 'p_bob12345', name: 'Bob', avatar: 'owl' })
    expect(r.workshop.devices[0].personId).toBe('p_bob12345')
    expect(why(add(w, { id: 'p_bob12345', name: '   ', avatar: 'owl' }))).toBe('invalid')
    expect(why(add(w, { id: 'p_bob12345', name: 'x'.repeat(21), avatar: 'owl' }))).toBe('invalid')
    expect(ok(add(w, { id: 'p_bob12345', name: 'x'.repeat(20), avatar: 'owl' })).ok).toBe(true)
    expect(why(add(w, { id: 'p_bob12345', name: 'Bob', avatar: 'cat' }))).toBe('invalid')
    for (const id of ['bob12345', 'p_bob', 'p_BOB12345', 'p_' + 'a'.repeat(17), 'p_ania01']) {
      expect(why(add(w, { id, name: 'Bob', avatar: 'owl' }))).toBe('invalid')
    }
    let cur = w
    for (let i = 0; i < 11; i++) cur = ok(add(cur, { id: 'p_kid' + String(i).padStart(4, '0'), name: 'K', avatar: 'owl' })).workshop
    expect(cur.people).toHaveLength(12)
    expect(why(add(cur, { id: 'p_extra123', name: 'K', avatar: 'owl' }))).toBe('invalid')
  })

  it('selectPerson and setRole act on the sending device', () => {
    const w = base()
    expect(ok(run(w, 'd1', { type: 'selectPerson', personId: 'p_ania01' })).workshop.devices[0].personId).toBe('p_ania01')
    expect(ok(run(w, 'd2', { type: 'selectPerson', personId: null })).workshop.devices[1].personId).toBeNull()
    expect(why(run(w, 'd1', { type: 'selectPerson', personId: 'p_nobody' }))).toBe('invalid')
    expect(ok(run(w, 'd1', { type: 'setRole', role: 'santa' })).workshop.devices[0].role).toBe('santa')
    expect(why(run(w, 'd1', { type: 'setRole', role: 'king' as never }))).toBe('invalid')
  })

  it('rejects commands from unknown devices', () => {
    expect(why(run(base(), 'ghost', { type: 'newGame' }))).toBe('invalid')
  })

  it('sendLetter adds L1 as written and emits newLetter', () => {
    const r = ok(applyCommand(base(), 'd2', { type: 'sendLetter', personId: 'p_ania01', toys: ['car', 'ball'] }, 1000))
    expect(r.workshop.letters[0]).toMatchObject({ id: 'L1', status: 'written', reindeer: 2, from: { kind: 'person', personId: 'p_ania01' },
      items: [{ toy: 'car', packed: false, surprise: false }, { toy: 'ball', packed: false, surprise: false }] })
    expect(r.fx).toEqual([{ kind: 'newLetter', letterId: 'L1' }])
    expect(r.workshop.lastFamilyLetterAt).toBe(1000)
  })

  it('sendLetter rejects 0 toys, 4 toys, duplicates, unknown toy and unknown person with invalid', () => {
    const w = base()
    const s = (personId: string, toys: string[]) => why(run(w, 'd2', { type: 'sendLetter', personId, toys: toys as never }))
    expect(s('p_ania01', [])).toBe('invalid')
    expect(s('p_ania01', ['car', 'ball', 'teddy', 'doll'])).toBe('invalid')
    expect(s('p_ania01', ['car', 'car'])).toBe('invalid')
    expect(s('p_ania01', ['spaceship'])).toBe('invalid')
    expect(s('p_nobody', ['car'])).toBe('invalid')
  })

  it('sendLetter rejects the 21st open letter but not when the others are flown', () => {
    let w = base()
    for (let i = 0; i < 20; i++) w = send(w)
    expect(why(run(w, 'd2', { type: 'sendLetter', personId: 'p_ania01', toys: ['car'] }))).toBe('invalid')
    w.letters.slice(0, 5).forEach((l) => (l.status = 'flown'))
    expect(ok(run(w, 'd2', { type: 'sendLetter', personId: 'p_ania01', toys: ['car'] })).ok).toBe(true)
  })

  it('openLetter: written → packing held by the device; second online elf gets held; offline holder is replaced', () => {
    let w = send(base())
    w = ok(connectDevice(w, { deviceId: 'd3', role: 'elf', personId: null }, 1)).workshop
    const open = (d: string) => run(w, d, { type: 'openLetter', letterId: 'L1' })
    w = ok(open('d1')).workshop
    expect(w.letters[0]).toMatchObject({ status: 'packing', elfDeviceId: 'd1' })
    expect(why(open('d3'))).toBe('held')
    const again = ok(open('d1')).workshop
    expect(again.letters[0]).toMatchObject({ status: 'packing', elfDeviceId: 'd1' })
    w = disconnectDevice(w, 'd1', 5)
    expect(ok(open('d3')).workshop.letters[0].elfDeviceId).toBe('d3')
    expect(why(run(w, 'd3', { type: 'openLetter', letterId: 'nope' }))).toBe('not_found')
    // holder that switched away from elf is no longer an active elf
    let w2 = ok(run(send(base()), 'd1', { type: 'openLetter', letterId: 'L1' })).workshop
    w2 = ok(run(w2, 'd1', { type: 'setRole', role: 'board' })).workshop
    expect(ok(run(w2, 'd2', { type: 'openLetter', letterId: 'L1' })).workshop.letters[0].elfDeviceId).toBe('d2')
  })

  it('openLetter: an orphaned ready letter is taken over and stays ready; an active holder still gets held', () => {
    let w = pack(send(base(), ['car', 'ball']), 'L1')
    w = ok(connectDevice(w, { deviceId: 'd3', role: 'elf', personId: null }, 1)).workshop
    expect(w.letters[0]).toMatchObject({ status: 'ready', elfDeviceId: 'd1' })
    expect(why(run(w, 'd3', { type: 'openLetter', letterId: 'L1' }))).toBe('held')
    expect(ok(run(w, 'd1', { type: 'openLetter', letterId: 'L1' })).workshop.letters[0]).toMatchObject({ status: 'ready', elfDeviceId: 'd1' })
    w = disconnectDevice(w, 'd1', 5)
    const taken = ok(run(w, 'd3', { type: 'openLetter', letterId: 'L1' })).workshop
    expect(taken.letters[0]).toMatchObject({ status: 'ready', elfDeviceId: 'd3' })
    expect(taken.letters[0].items.every((i) => i.packed)).toBe(true)
    expect(ok(run(taken, 'd3', { type: 'markReady', letterId: 'L1' })).workshop.letters[0].status).toBe('in_sleigh')
  })

  it('togglePacked: all items packed → ready; untoggle → packing; a non-holder gets held', () => {
    let w = send(base(), ['car', 'ball'])
    w = ok(run(w, 'd1', { type: 'openLetter', letterId: 'L1' })).workshop
    const t = (d: string, index: number, ww = w) => run(ww, d, { type: 'togglePacked', letterId: 'L1', index })
    const a = ok(t('d1', 0))
    expect(a.fx).toEqual([{ kind: 'packed', letterId: 'L1' }])
    expect(a.workshop.letters[0].status).toBe('packing')
    const b = ok(t('d1', 1, a.workshop))
    expect(b.workshop.letters[0].status).toBe('ready')
    const c = ok(t('d1', 1, b.workshop))
    expect(c.fx).toEqual([])
    expect(c.workshop.letters[0]).toMatchObject({ status: 'packing' })
    expect(why(t('d2', 0))).toBe('held')
    expect(why(t('d1', 2))).toBe('invalid')
    expect(why(t('d1', -1))).toBe('invalid')
    expect(why(t('d1', 0.5))).toBe('invalid')
    const unopened = send(base())
    expect(why(run(unopened, 'd1', { type: 'togglePacked', letterId: 'L1', index: 0 }))).toBe('invalid')
  })

  it('useSurprise swaps the toy for a surprise that still waits to be packed; a second one swaps it back', () => {
    let w = send(base(), ['car', 'ball'])
    w = ok(run(w, 'd1', { type: 'openLetter', letterId: 'L1' })).workshop
    w = ok(run(w, 'd1', { type: 'togglePacked', letterId: 'L1', index: 0 })).workshop
    const r = ok(run(w, 'd1', { type: 'useSurprise', letterId: 'L1', index: 1 }))
    expect(r.workshop.letters[0].items[1]).toEqual({ toy: 'ball', packed: false, surprise: true })
    expect(r.workshop.letters[0].status).toBe('packing')
    expect(r.fx).toEqual([])
    // Packing the surprise counts toward ready and keeps it a surprise, both ways.
    const packed = ok(run(r.workshop, 'd1', { type: 'togglePacked', letterId: 'L1', index: 1 }))
    expect(packed.workshop.letters[0].items[1]).toEqual({ toy: 'ball', packed: true, surprise: true })
    expect(packed.workshop.letters[0].status).toBe('ready')
    expect(packed.fx).toEqual([{ kind: 'packed', letterId: 'L1' }])
    const unpacked = ok(run(packed.workshop, 'd1', { type: 'togglePacked', letterId: 'L1', index: 1 })).workshop
    expect(unpacked.letters[0].items[1]).toEqual({ toy: 'ball', packed: false, surprise: true })
    expect(unpacked.letters[0].status).toBe('packing')
    // The undo: the wish comes back, unpacked, from a waiting or a packed surprise alike.
    for (const from of [r.workshop, packed.workshop]) {
      const undone = ok(run(from, 'd1', { type: 'useSurprise', letterId: 'L1', index: 1 }))
      expect(undone.workshop.letters[0].items[1]).toEqual({ toy: 'ball', packed: false, surprise: false })
      expect(undone.workshop.letters[0].status).toBe('packing')
      expect(undone.fx).toEqual([])
    }
    expect(why(run(w, 'd2', { type: 'useSurprise', letterId: 'L1', index: 1 }))).toBe('held')
    expect(why(run(w, 'd1', { type: 'useSurprise', letterId: 'L1', index: 9 }))).toBe('invalid')
  })

  it('markReady moves ready → in_sleigh, counts packedTotal, emits sleighFull at capacity, then sleigh_full', () => {
    let w = base()
    for (let i = 0; i < 5; i++) w = send(w)
    const m = (ww: Workshop, id: string) => run(ww, 'd1', { type: 'markReady', letterId: id })
    expect(why(m(w, 'L1'))).toBe('invalid')
    for (const id of ['L1', 'L2', 'L3']) {
      const r = ok(m(pack(w, id), id))
      expect(r.fx).toEqual([{ kind: 'inSleigh', letterId: id }])
      w = r.workshop
    }
    const r4 = ok(m(pack(w, 'L4'), 'L4'))
    expect(r4.fx).toEqual([{ kind: 'inSleigh', letterId: 'L4' }, { kind: 'sleighFull' }])
    w = r4.workshop
    expect([w.packedTotal, sleighCount(w), queueCount(w)]).toEqual([4, 4, 1])
    w = pack(w, 'L5')
    expect(why(m(w, 'L5'))).toBe('sleigh_full')
    expect(w.letters[4].status).toBe('ready')
  })

  it('takeOff flies the sleigh with stops in letter order', () => {
    let w = base()
    kidLetter(w, 'mateo', 'in_sleigh')
    w = send(w)
    w.letters[1].status = 'in_sleigh'
    kidLetter(w, 'yuki', 'in_sleigh')
    kidLetter(w, 'mateo', 'in_sleigh')
    kidLetter(w, 'lukas', 'written')
    const r = ok(applyCommand(w, 'd1', { type: 'takeOff' }, 5000))
    expect(r.workshop.flight).toEqual({ round: 1, startsAt: 8000, endsAt: 8000 + 3 * 3000 + 2000, stops: ['MX', 'JP', 'home'], mode: 'auto', by: 'd1' })
    expect(r.workshop.round).toBe(2)
    expect(r.workshop.letters.filter((l) => l.status === 'flown').map((l) => l.round)).toEqual([1, 1, 1, 1])
    expect(r.workshop.letters[4]).toMatchObject({ status: 'written', round: null })
    expect(r.fx).toEqual([{ kind: 'takeoff' }])
  })

  it('takeOff skips unknown kids and omits home without a family letter', () => {
    const w = kidLetter(kidLetter(base(), 'nobody', 'in_sleigh'), 'yuki', 'in_sleigh')
    expect(ok(run(w, 'd1', { type: 'takeOff' })).workshop.flight!.stops).toEqual(['JP'])
  })

  it('takeOff with only letters from unknown kids still flies, to one stop: home', () => {
    const w = kidLetter(kidLetter(base(), 'nobody', 'in_sleigh'), 'ghost', 'in_sleigh')
    const r = ok(applyCommand(w, 'd1', { type: 'takeOff' }, 5000))
    expect(r.workshop.flight).toEqual({ round: 1, startsAt: 8000, endsAt: 8000 + 3000 + 2000, stops: ['home'], mode: 'auto', by: 'd1' })
  })

  it('takeOff during a flight is rejected with flying, and an empty sleigh with empty', () => {
    const w = kidLetter(base(), 'mateo', 'in_sleigh')
    expect(why(run(base(), 'd1', { type: 'takeOff' }))).toBe('empty')
    const flying = ok(run(w, 'd1', { type: 'takeOff' })).workshop
    expect(why(run(flying, 'd1', { type: 'takeOff' }))).toBe('flying')
  })

  it('takeOff makes a santa flight when a santa device is online, auto otherwise', () => {
    const w = kidLetter(kidLetter(base(), 'mateo', 'in_sleigh'), 'yuki', 'in_sleigh')
    const takeOff = (ww: Workshop) => ok(applyCommand(ww, 'd1', { type: 'takeOff' }, 5000))
    expect(takeOff(w).workshop.flight).toEqual({ round: 1, startsAt: 8000, endsAt: 8000 + 2 * 3000 + 2000, stops: ['MX', 'JP'], mode: 'auto', by: 'd1' })
    expect(takeOff(santa(structuredClone(w), 'd3', 0, false)).workshop.flight!.mode).toBe('auto')
    const r = takeOff(santa(structuredClone(w), 'd3'))
    expect(r.workshop.flight).toEqual({
      round: 1, startsAt: 8000, endsAt: 8000 + 2 * 90_000 + 2000, stops: ['MX', 'JP'],
      mode: 'santa', pilot: 'd3', reached: 0, movedAt: 8000, by: 'd1',
    })
    expect(r.workshop.letters.map((l) => l.status)).toEqual(['flown', 'flown'])
    expect(r.fx).toEqual([{ kind: 'takeoff' }])
  })

  it('takeOff picks the santa who pressed, else the santa seen last', () => {
    const w = kidLetter(base(), 'mateo', 'in_sleigh')
    santa(santa(santa(santa(w, 'd3', 100), 'd4', 300), 'd5', 200), 'd6', 900, false)
    const pilot = (by: string) => ok(applyCommand(w, by, { type: 'takeOff' }, 5000)).workshop.flight!.pilot
    expect(pilot('d5')).toBe('d5')
    expect(pilot('d1')).toBe('d4')
    expect(pilot('d6')).toBe('d4')
    const tie = santa(santa(base(), 'a1', 50), 'b1', 50)
    expect(choosePilot(tie, 'd1')).toBe('a1')
    expect(choosePilot(base(), 'd1')).toBeNull()
  })

  it('dropGift advances reached and emits dropped with the stop', () => {
    const w = santaFlight()
    expect(why(drop(w, 0, 7999))).toBe('invalid')
    const r = ok(drop(w, 0, 10_000))
    expect(r.workshop.flight).toEqual({ ...w.flight!, reached: 1, movedAt: 10_000 })
    expect(r.fx).toEqual([{ kind: 'dropped', stop: 'MX' }])
    expect(r.workshop.version).toBe(w.version + 1)
  })

  it('rejects a drop for a stop already reached', () => {
    const w = ok(drop(santaFlight(), 0, 10_000)).workshop
    expect(why(drop(w, 0, 10_100))).toBe('invalid')
    expect(why(drop(w, 2, 10_100))).toBe('invalid')
    expect(why(drop(w, 1.5, 10_100))).toBe('invalid')
    const done = ok(drop(w, 1, 12_000)).workshop
    expect(why(drop(done, 2, 12_100))).toBe('invalid')
    expect(why(drop(done, 1, 12_100))).toBe('invalid')
  })

  it('refuses dropGift from a non-pilot', () => {
    const w = santa(santaFlight(), 'd4')
    expect(why(drop(w, 0, 10_000, 'd4'))).toBe('held')
    expect(why(drop(w, 0, 10_000, 'd1'))).toBe('held')
    expect(why(drop(w, 5, 10_000, 'd4'))).toBe('held')
  })

  it('the last drop sets endsAt to now + SANTA_TAIL_MS: the longer landing at home', () => {
    expect(SANTA_TAIL_MS).toBe(4500)
    const w = ok(drop(santaFlight(), 0, 10_000)).workshop
    const r = ok(drop(w, 1, 15_000))
    expect(r.workshop.flight).toMatchObject({ mode: 'santa', reached: 2, movedAt: 15_000, endsAt: 19_500 })
    expect(r.fx).toEqual([{ kind: 'dropped', stop: 'JP' }])
    expect(ok(botTick(r.workshop, 19_499, () => 0)!).workshop.flight).not.toBeNull()
    const landed = ok(botTick(r.workshop, 19_500, () => 0)!)
    expect(landed.workshop.flight).toBeNull()
    expect(landed.fx).toContainEqual({ kind: 'landed' })
  })

  it('takeOff records the device that pressed it, for every new flight', () => {
    expect(santaFlight().flight!.by).toBe('d3')
    const w = kidLetter(base(), 'mateo', 'in_sleigh')
    expect(ok(run(w, 'd1', { type: 'takeOff' })).workshop.flight!.by).toBe('d1')
    expect(ok(run(santa(w, 'd3'), 'd1', { type: 'takeOff' })).workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3', by: 'd1' })
  })

  // An auto flight to MX, JP and DE: the elf d1 takes off at 5000 with no santa online; it starts at 8000.
  const autoFlight = (withSanta = true) => {
    const w = base()
    for (const kid of ['mateo', 'yuki', 'lukas']) kidLetter(w, kid, 'in_sleigh')
    const flown = ok(applyCommand(w, 'd1', { type: 'takeOff' }, 5000)).workshop
    return withSanta ? santa(flown, 'd3') : flown
  }
  const retake = (w: Workshop, now: number, by = 'd3') => applyCommand(w, by, { type: 'takeControl' }, now)

  it('takeControl gives an auto flight to the santa, from the stops the auto flight has passed', () => {
    const w = autoFlight()
    expect(w.flight).toMatchObject({ mode: 'auto', startsAt: 8000, endsAt: 8000 + flightMs(3) })
    const now = 8000 + FLIGHT_STOP_MS + 200
    const r = ok(retake(w, now))
    expect(r.workshop.flight).toEqual({
      round: 1, stops: ['MX', 'JP', 'DE'], by: 'd1', startsAt: 8000,
      mode: 'santa', pilot: 'd3', reached: 1, movedAt: now, endsAt: now + 2 * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS,
    })
    expect(r.fx).toEqual([])
    expect(r.workshop.version).toBe(w.version + 1)
    expect(r.workshop.updatedAt).toBe(now)
    // At the very start nothing is passed yet: the whole flight is the santa's.
    expect(ok(retake(w, 8000)).workshop.flight).toMatchObject({ reached: 0, movedAt: 8000, endsAt: 8000 + 3 * SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS })
    // The pilot can drop the next gift at once.
    const next = ok(drop(r.workshop, 1, now + 100)).workshop
    expect(next.flight).toMatchObject({ reached: 2, movedAt: now + 100 })
  })

  it('takeControl is invalid in the countdown, past the last stop, in the tail, after the landing, or when the santa already steers (Review Focus 1)', () => {
    const w = autoFlight()
    expect(why(retake(w, 7999))).toBe('invalid')
    // The auto flight drops the last gift halfway through the last stop: from then on it is flying home.
    expect(ok(retake(w, 8000 + 2.5 * FLIGHT_STOP_MS - 1)).workshop.flight).toMatchObject({ reached: 2 })
    expect(why(retake(w, 8000 + 2.5 * FLIGHT_STOP_MS))).toBe('invalid')
    expect(why(retake(w, 8000 + 3 * FLIGHT_STOP_MS + 500))).toBe('invalid')
    expect(why(retake(w, w.flight!.endsAt))).toBe('invalid')
    expect(why(retake(santa(base(), 'd3'), 8000))).toBe('invalid')
    // A santa flight is already steered: a second press, or one that comes just before the autopilot's, changes nothing.
    const taken = ok(retake(w, 9000)).workshop
    expect(why(retake(taken, 9100))).toBe('invalid')
    expect(why(retake(santaFlight(), 9000))).toBe('invalid')
    // Never a santa flight past its stops or with its fuse in the past.
    for (let now = 8000; now < w.flight!.endsAt; now += 250) {
      const r = retake(w, now)
      if (!r.ok) continue
      expect(r.workshop.flight!.reached!).toBeLessThan(3)
      expect(r.workshop.flight!.endsAt).toBeGreaterThan(now)
    }
  })

  it('takeControl is held for a device that may not fly', () => {
    const w = autoFlight()
    // With a santa online, neither the elf who pressed nor the letters phone.
    expect(why(retake(w, 9000, 'd1'))).toBe('held')
    expect(why(retake(w, 9000, 'd2'))).toBe('held')
    // An offline santa.
    expect(why(retake(disconnectDevice(w, 'd3', 8500), 9000))).toBe('held')
    // With no santa online, the elf who pressed Take off flies it.
    const alone = autoFlight(false)
    expect(ok(retake(alone, 9000, 'd1')).workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd1', reached: 0 })
    expect(why(retake(alone, 9000, 'd2'))).toBe('held')
  })

  it('a stored flight without mode behaves as auto', () => {
    const w = santa(kidLetter(base(), 'mateo', 'flown', { round: 1 }), 'd3')
    w.flight = { round: 1, startsAt: 8000, endsAt: 13_000, stops: ['MX'] }
    w.round = 2
    expect(why(drop(w, 0, 10_000))).toBe('invalid')
    const landed = ok(botTick(w, 13_000, () => 0)!)
    expect(landed.workshop.flight).toBeNull()
    expect(landed.fx.slice(0, 2)).toEqual([{ kind: 'landed' }, { kind: 'thanked', letterId: 'L1' }])
    // A flight that took off with no santa, and no flight at all, refuse a drop the same way.
    const auto = ok(applyCommand(kidLetter(base(), 'mateo', 'in_sleigh'), 'd1', { type: 'takeOff' }, 5000)).workshop
    expect(why(drop(auto, 0, 10_000, 'd1'))).toBe('invalid')
    expect(why(drop(base(), 0, 10_000, 'd1'))).toBe('invalid')
  })

  it('deliver: flown family letter → delivered; kid letter or not flown → invalid', () => {
    let w = send(base())
    kidLetter(w, 'mateo', 'flown')
    const d = (ww: Workshop, id: string) => run(ww, 'd1', { type: 'deliver', letterId: id })
    expect(why(d(w, 'L1'))).toBe('invalid')
    expect(why(d(w, 'L2'))).toBe('invalid')
    w.letters[0].status = 'flown'
    const r = ok(d(w, 'L1'))
    expect(r.workshop.letters[0].status).toBe('delivered')
    expect(r.fx).toEqual([{ kind: 'delivered', letterId: 'L1' }])
  })

  it('thank needs cookies = toys and carrots = reindeer, otherwise count', () => {
    let w = send(base(), ['car', 'ball'])
    w.letters[0].status = 'delivered'
    const th = (cookies: number, carrots: number, ww = w) => run(ww, 'd2', { type: 'thank', letterId: 'L1', cookies, carrots })
    expect(why(th(1, 2))).toBe('count')
    expect(why(th(2, 1))).toBe('count')
    const r = ok(th(2, 2))
    expect(r.workshop.letters[0]).toMatchObject({ status: 'thanked', thanks: { cookies: 2, carrots: 2 } })
    expect(r.fx).toEqual([{ kind: 'thanked', letterId: 'L1' }])
    w = send(base())
    expect(why(th(1, 2, w))).toBe('invalid')
  })

  it('updateSettings clamps sleighSize to 2..6 and ignores unknown keys and bad enums', () => {
    const w = base()
    const u = (patch: object) => ok(run(w, 'd1', { type: 'updateSettings', patch: patch as never })).workshop.settings
    expect(u({ sleighSize: 9 }).sleighSize).toBe(6)
    expect(u({ sleighSize: 0 }).sleighSize).toBe(2)
    expect(u({ sleighSize: 3.6 }).sleighSize).toBe(4)
    expect(u({ worldLetters: 'lots' })).toEqual(w.settings)
    expect(u({ foo: 1 })).toEqual(w.settings)
    expect(u({ lang: 'pl', showOnMap: false, worldLetters: 'off' })).toEqual({ worldLetters: 'off', sleighSize: 4, lang: 'pl', showOnMap: false })
    expect(u({ lang: 'xx', showOnMap: 'no' })).toEqual(w.settings)
  })

  it('newGame clears letters and flight, resets round, keeps people, devices and settings', () => {
    let w = kidLetter(base(), 'mateo', 'in_sleigh')
    w = ok(run(w, 'd1', { type: 'takeOff' })).workshop
    w.nextKidAt = 99
    w.recentKids = ['mateo']
    const r = ok(run(w, 'd1', { type: 'newGame' })).workshop
    expect([r.letters, r.flight, r.round, r.nextKidAt, r.recentKids]).toEqual([[], null, 1, null, []])
    expect([r.people, r.devices, r.settings]).toEqual([w.people, w.devices, w.settings])
  })

  it('prune: thanked are evicted first, oldest first', () => {
    const w = base()
    for (let i = 0; i < 39; i++) kidLetter(w, 'mateo', i % 2 ? 'thanked' : 'flown')
    const w1 = send(w)
    expect(w1.letters).toHaveLength(40)
    const w2 = ok(run(w1, 'd2', { type: 'sendLetter', personId: 'p_ania01', toys: ['car'] })).workshop
    expect(w2.letters).toHaveLength(40)
    expect(w2.letters.map((l) => l.id)).not.toContain('L2')
    expect(w2.letters.map((l) => l.id)).toContain('L1')
    expect(w2.letters.at(-1)!.id).toBe('L41')
  })

  it('prune: with no thanked, the oldest delivered and then flown go', () => {
    const w = base()
    kidLetter(w, 'mateo', 'flown')
    kidLetter(w, 'mateo', 'delivered')
    for (let i = 0; i < 40; i++) kidLetter(w, 'mateo', 'flown')
    prune(w)
    expect(w.letters).toHaveLength(40)
    expect(w.letters.map((l) => l.id)).not.toContain('L2')
    expect(w.letters.map((l) => l.id)).not.toContain('L1')
    expect(w.letters.map((l) => l.id)).toContain('L3')
    expect(w.letters.filter((l) => l.status === 'delivered')).toHaveLength(0)
  })

  it('prune: open letters are never evicted', () => {
    const w = base()
    for (let i = 0; i < 20; i++) kidLetter(w, 'mateo', 'written')
    for (let i = 0; i < 25; i++) kidLetter(w, 'mateo', 'thanked')
    const r = ok(run(w, 'd1', { type: 'setRole', role: 'elf' })).workshop
    expect(r.letters).toHaveLength(40)
    expect(r.letters.filter((l) => l.status === 'written')).toHaveLength(20)
    for (let i = 0; i < 25; i++) kidLetter(w, 'mateo', 'flown')
    prune(w)
    expect(w.letters.filter((l) => l.status === 'written')).toHaveLength(20)
    expect(w.letters).toHaveLength(40)
  })

  it('never mutates its input and bumps version only on success', () => {
    const w = send(base())
    const snap = JSON.stringify(w)
    const r = ok(run(w, 'd1', { type: 'openLetter', letterId: 'L1' }, 4321))
    expect(JSON.stringify(w)).toBe(snap)
    expect(r.workshop.version).toBe(w.version + 1)
    expect(r.workshop.updatedAt).toBe(4321)
    expect(r.workshop).not.toBe(w)
    why(run(w, 'd1', { type: 'openLetter', letterId: 'nope' }))
    expect(JSON.stringify(w)).toBe(snap)
    connectDevice(w, { deviceId: 'z', role: null, personId: null }, 9)
    disconnectDevice(w, 'd1', 9)
    expect(JSON.stringify(w)).toBe(snap)
  })
})
