import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command, ServerMsg } from '../shared/protocol.ts'
import {
  COUNTDOWN_MS, DEMO_TTL_MS, DROP_EMPTY_MS, FLIGHT_TAIL_MS, HELLO_TIMEOUT_MS, LIVE_EVERY_MS, MAX_DEVICES, MAX_MSG_BYTES,
  PERSIST_DEBOUNCE_MS, PERSIST_MAX_WAIT_MS, PERSIST_RETRY_MS, PILOT_GRACE_MS, PILOT_IDLE_MS, PILOT_START_IDLE_MS,
  SANTA_LEG_MAX_MS, SANTA_TAIL_MS, STEER_PER_SEC, WORLD_EVERY_MS,
} from '../shared/rules.ts'
import { base, kidLetter } from '../shared/testkit.ts'
import type { Role, Workshop } from '../shared/types.ts'
import { Hub } from './hub.ts'
import type { SocketLike } from './hub.ts'
import { MemoryStore } from './store.ts'
import { World } from './world.ts'

type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>

class FakeSocket implements SocketLike {
  sent: ServerMsg[] = []
  closed: number | null = null
  private messageFns: ((e: { data: unknown }) => void)[] = []
  private closeFns: (() => void)[] = []

  send(data: string): void {
    if (this.closed === null) this.sent.push(JSON.parse(data) as ServerMsg)
  }
  close(code = 1000): void {
    if (this.closed !== null) return
    this.closed = code
    // Like a real socket, the close event arrives a little later.
    void Promise.resolve().then(() => { for (const fn of this.closeFns) fn() })
  }
  addEventListener(type: 'message' | 'close', fn: ((e: { data: unknown }) => void) | (() => void)): void {
    if (type === 'message') this.messageFns.push(fn)
    else this.closeFns.push(fn as () => void)
  }

  // Client side
  receive(data: unknown): void {
    const raw = typeof data === 'string' || data instanceof Uint8Array || data instanceof ArrayBuffer ? data : JSON.stringify(data)
    for (const fn of this.messageFns) fn({ data: raw })
  }
  hello(deviceId: string, role: Role | null = null, personId: string | null = null): void {
    this.receive({ t: 'hello', deviceId, role, personId })
  }
  cmd(cmdId: string, cmd: Command): void { this.receive({ t: 'cmd', cmdId, cmd }) }
  steer(x: number, y: number): void { this.receive({ t: 'steer', x, y }) }
  hangUp(): void { this.close(1001) }

  of<T extends ServerMsg['t']>(t: T): Msg<T>[] { return this.sent.filter((m): m is Msg<T> => m.t === t) }
  last<T extends ServerMsg['t']>(t: T): Msg<T> { return this.of(t)[this.of(t).length - 1] }
  mark(): number { return this.sent.length }
  since(i: number): ServerMsg[] { return this.sent.slice(i) }
}

const T0 = Date.UTC(2026, 11, 5, 12, 0, 0)
const settle = () => vi.advanceTimersByTimeAsync(0)
const online = (s: FakeSocket, id: string) => s.last('state').workshop.devices.find((d) => d.id === id)?.online

let store: MemoryStore
let world: World
let hub: Hub

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
  store = new MemoryStore()
  world = new World({ store, now: () => Date.now() })
  hub = new Hub({ store, world, random: () => 0.5 })
})
afterEach(() => {
  hub.stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// PINE-42 from the testkit stamped at T0, with bots quiet. The stored copy has d1 (elf) and d2 (letters) online.
async function stored(edit?: (w: Workshop) => void): Promise<Workshop> {
  const w = base()
  w.createdAt = T0
  w.updatedAt = T0
  w.settings.worldLetters = 'off'
  edit?.(w)
  await store.put(w)
  return w
}

async function join(deviceId: string, role: Role | null = null, code = 'PINE-42'): Promise<FakeSocket> {
  const s = new FakeSocket()
  hub.attach(code, s)
  s.hello(deviceId, role)
  await settle()
  return s
}

const letter = (): Command => ({ type: 'sendLetter', personId: 'p_ania01', toys: ['car', 'ball'] })

describe('Hub', () => {
  it('closes with 4000 when no hello arrives in 5 s', async () => {
    await stored()
    const silent = new FakeSocket()
    const polite = new FakeSocket()
    hub.attach('PINE-42', silent)
    hub.attach('PINE-42', polite)
    await vi.advanceTimersByTimeAsync(HELLO_TIMEOUT_MS - 1000)
    polite.hello('d1', 'elf')
    await vi.advanceTimersByTimeAsync(999)
    expect(silent.closed).toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    expect(silent.closed).toBe(4000)
    expect(silent.sent).toEqual([])
    expect(polite.closed).toBeNull()
    expect(online(polite, 'd1')).toBe(true)
  })

  it('closes 4004 for an unknown code', async () => {
    await stored((w) => { w.code = 'STAR-22'; w.demo = true; w.updatedAt = T0 - DEMO_TTL_MS - 1 })
    for (const code of ['MINT-77', 'STAR-22', '']) {
      const s = await join('d1', 'elf', code)
      expect(s.sent).toEqual([{ t: 'error', reason: 'not_found' }])
      expect(s.closed).toBe(4004)
    }
    expect(await store.get('STAR-22')).toBeNull()
  })

  it('broadcasts state with server now after hello', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    expect(elf.sent.map((m) => m.t)).toEqual(['state'])
    expect(elf.last('state').now).toBe(T0)
    expect(elf.last('state').workshop.devices.map((d) => [d.id, d.online])).toEqual([['d1', true], ['d2', false]])
    vi.advanceTimersByTime(1500)
    const santa = await join('d3', 'santa')
    expect(santa.last('state').now).toBe(T0 + 1500)
    expect(elf.last('state')).toEqual(santa.last('state'))
    expect(elf.last('state').workshop.devices[2]).toMatchObject({ id: 'd3', role: 'santa', online: true })
  })

  it('applies a command, acks it, broadcasts state then fx', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    const kid = await join('d2', 'letters')
    const e0 = elf.mark()
    const k0 = kid.mark()
    kid.cmd('c1', letter())
    await settle()
    expect(kid.since(k0).map((m) => m.t)).toEqual(['ack', 'state', 'fx'])
    expect(kid.since(k0)[0]).toEqual({ t: 'ack', cmdId: 'c1' })
    expect(elf.since(e0).map((m) => m.t)).toEqual(['state', 'fx'])
    expect(elf.last('fx').fx).toEqual([{ kind: 'newLetter', letterId: 'L1' }])
    expect(elf.last('state').workshop.letters).toMatchObject([{ id: 'L1', status: 'written' }])
    const k1 = kid.mark()
    kid.cmd('c2', { type: 'selectPerson', personId: 'p_ania01' })
    await settle()
    expect(kid.since(k1).map((m) => m.t)).toEqual(['ack', 'state'])
  })

  it('acks a duplicate cmdId without applying it twice', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    const kid = await join('d2', 'letters')
    kid.cmd('c1', letter())
    await settle()
    const e1 = elf.mark()
    const k1 = kid.mark()
    kid.cmd('c1', letter())
    await settle()
    expect(kid.since(k1)).toEqual([{ t: 'ack', cmdId: 'c1' }])
    expect(elf.since(e1)).toEqual([])
    // The same tap retried from a fresh connection of the device is still applied once.
    const again = await join('d2', 'letters')
    const a1 = again.mark()
    again.cmd('c1', letter())
    await settle()
    expect(again.since(a1)).toEqual([{ t: 'ack', cmdId: 'c1' }])
    expect(again.last('state').workshop.letters).toHaveLength(1)
  })

  it('deduplicates per device, so two devices may use the same cmdId', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    const kid = await join('d2', 'letters')
    kid.cmd('c1', letter())
    await settle()
    const e0 = elf.mark()
    elf.cmd('c1', { type: 'openLetter', letterId: 'L1' })
    await settle()
    expect(elf.since(e0).map((m) => m.t)).toEqual(['ack', 'state'])
    expect(elf.last('state').workshop.letters[0]).toMatchObject({ status: 'packing', elfDeviceId: 'd1' })
  })

  it('sends an error only to the sender for a rejected command', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    const kid = await join('d2', 'letters')
    const e0 = elf.mark()
    const k0 = kid.mark()
    elf.cmd('c9', { type: 'openLetter', letterId: 'L99' })
    await settle()
    expect(elf.since(e0)).toEqual([{ t: 'error', cmdId: 'c9', reason: 'not_found' }])
    expect(kid.since(k0)).toEqual([])
  })

  it('two takeOff commands from two devices start one flight', async () => {
    await stored((w) => { kidLetter(w, 'yuki', 'in_sleigh') })
    const elf = new FakeSocket()
    const kid = new FakeSocket()
    hub.attach('PINE-42', elf)
    hub.attach('PINE-42', kid)
    // Both devices tap at once, while the workshop is still loading from the store.
    elf.hello('d1', 'elf')
    kid.hello('d2', 'letters')
    elf.cmd('t1', { type: 'takeOff' })
    kid.cmd('t2', { type: 'takeOff' })
    await settle()
    expect(elf.of('ack')).toEqual([{ t: 'ack', cmdId: 't1' }])
    expect(elf.of('error')).toEqual([])
    expect(kid.of('ack')).toEqual([])
    expect(kid.of('error')).toEqual([{ t: 'error', cmdId: 't2', reason: 'flying' }])
    const w = kid.last('state').workshop
    expect(w.flight?.round).toBe(1)
    expect(w.round).toBe(2)
    expect(kid.of('fx').flatMap((m) => m.fx)).toEqual([{ kind: 'takeoff' }])
  })

  it('keeps the socket open after bad JSON and closes 1009 for a 5 KB message', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    const kid = await join('d2', 'letters')
    const e0 = elf.mark()
    elf.receive('{not json')
    elf.receive({ t: 'shout' })
    elf.receive({ t: 'cmd', cmd: { type: 'takeOff' } })
    elf.receive({ t: 'hello', deviceId: 'd1', role: 'elf', personId: null })
    await settle()
    expect(elf.since(e0)).toEqual(Array(4).fill({ t: 'error', reason: 'bad_message' }))
    expect(elf.closed).toBeNull()
    // Binary frames are UTF-8 text; exactly MAX_MSG_BYTES is still fine.
    const text = (cmdId: string) => JSON.stringify({ t: 'cmd', cmdId, cmd: { type: 'setRole', role: 'elf' } })
    const padded = text('b4').replace('}}', `}, "pad": "${'x'.repeat(MAX_MSG_BYTES - text('b4').length - 11)}"}`)
    expect(Buffer.byteLength(padded)).toBe(MAX_MSG_BYTES)
    const e1 = elf.mark()
    elf.receive(new TextEncoder().encode(text('b1')))
    elf.receive(Buffer.from(text('b2')))
    elf.receive(new TextEncoder().encode(text('b3')).buffer)
    elf.receive(padded)
    await settle()
    expect(elf.since(e1).filter((m) => m.t !== 'state')).toEqual(['b1', 'b2', 'b3', 'b4'].map((cmdId) => ({ t: 'ack', cmdId })))
    // Size is measured in bytes: 2100 two-byte characters are 4200 bytes.
    elf.receive('ż'.repeat(2100))
    await settle()
    expect(elf.closed).toBe(1009)
    expect(online(kid, 'd1')).toBe(false)
    const big = await join('d1', 'elf')
    big.receive(Buffer.alloc(5 * 1024, 'x'))
    expect(big.closed).toBe(1009)
  })

  it('replaces an older socket of the same device with 4001', async () => {
    await stored()
    const old = await join('d1', 'elf')
    const kid = await join('d2', 'letters')
    const fresh = await join('d1', 'elf')
    expect(old.closed).toBe(4001)
    expect(fresh.closed).toBeNull()
    await settle()
    expect(online(kid, 'd1')).toBe(true)
    expect(kid.last('state').workshop.devices).toHaveLength(2)
    const k0 = kid.mark()
    old.cmd('x1', { type: 'setRole', role: 'santa' })
    await settle()
    expect(kid.since(k0)).toEqual([])
    fresh.cmd('x2', { type: 'setRole', role: 'santa' })
    await settle()
    expect(fresh.of('ack')).toEqual([{ t: 'ack', cmdId: 'x2' }])
    fresh.hangUp()
    await settle()
    expect(online(kid, 'd1')).toBe(false)
  })

  it('persists 2 s after the last change and on closeAll, which closes sockets with 1012', async () => {
    await stored()
    const saved = async () => (await store.get('PINE-42'))!.version
    const kid = await join('d2', 'letters')
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect(await saved()).toBe(kid.last('state').workshop.version)
    const v0 = await saved()
    kid.cmd('c1', letter())
    await vi.advanceTimersByTimeAsync(1000)
    kid.cmd('c2', { type: 'sendLetter', personId: 'p_ania01', toys: ['doll'] })
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS - 1)
    expect(await saved()).toBe(v0)
    await vi.advanceTimersByTimeAsync(1)
    expect(await saved()).toBe(kid.last('state').workshop.version)
    const elf = await join('d1', 'elf')
    elf.cmd('c3', { type: 'openLetter', letterId: 'L1' })
    await settle()
    world.addPacked(1)
    await hub.closeAll()
    expect(await saved()).toBe(elf.last('state').workshop.version)
    expect((await store.get('PINE-42'))!.letters[0].status).toBe('packing')
    expect(await store.getCounter('packed-2026-12-05')).toBe(1)
    expect([kid.closed, elf.closed]).toEqual([1012, 1012])
    const late = new FakeSocket()
    hub.attach('PINE-42', late)
    expect(late.closed).toBe(1012)
  })

  it('restores a workshop from the store with devices offline and still lands the flight', async () => {
    await stored((w) => {
      kidLetter(w, 'yuki', 'flown', { round: 1 })
      kidLetter(w, 'mateo', 'packing', { elfDeviceId: 'd1' })
      w.round = 2
      w.flight = { round: 1, startsAt: T0 - 1000, endsAt: T0 + 4000, stops: ['JP'] }
    })
    const kid = await join('d2', 'letters')
    const w = kid.last('state').workshop
    expect(w.devices.map((d) => [d.id, d.online])).toEqual([['d1', false], ['d2', true]])
    expect(w.letters[1]).toMatchObject({ id: 'L2', status: 'packing', elfDeviceId: 'd1' })
    expect(w.flight).toMatchObject({ round: 1, endsAt: T0 + 4000 })
    const k0 = kid.mark()
    hub.tick()
    expect(kid.since(k0)).toEqual([])
    vi.advanceTimersByTime(4000)
    hub.tick()
    expect(kid.since(k0).map((m) => m.t)).toEqual(['state', 'fx'])
    expect(kid.last('state').workshop.flight).toBeNull()
    expect(kid.last('state').workshop.letters[0].status).toBe('thanked')
    expect(kid.last('fx').fx).toEqual([{ kind: 'landed' }, { kind: 'thanked', letterId: 'L1' }])
  })

  it('ticks bots only for rooms with sockets and broadcasts their changes', async () => {
    await stored((w) => { w.settings.worldLetters = 'many' })
    await stored((w) => { w.code = 'STAR-22'; w.country = 'US'; w.settings.worldLetters = 'many' })
    const elf = await join('d1', 'elf')
    const gone = await join('d1', 'elf', 'STAR-22')
    gone.hangUp()
    await settle()
    expect(hub.openRooms()).toEqual([{ country: 'PL', showOnMap: true }])
    const e0 = elf.mark()
    hub.tick()
    expect(elf.since(e0).map((m) => m.t)).toEqual(['state'])
    expect(elf.last('state').workshop.nextKidAt).toBe(T0 + 6000)
    vi.advanceTimersByTime(6000)
    const e1 = elf.mark()
    hub.tick()
    expect(elf.since(e1).map((m) => m.t)).toEqual(['state', 'fx'])
    expect(elf.last('fx').fx).toEqual([{ kind: 'newLetter', letterId: 'L1' }])
    expect(elf.last('state').workshop.letters[0].from.kind).toBe('kid')
    // STAR-22 stayed in memory without sockets and was never ticked.
    const back = await join('d2', 'letters', 'STAR-22')
    expect(back.last('state').workshop.nextKidAt).toBeNull()
    expect(back.last('state').workshop.letters).toEqual([])
  })

  it('sends world every 5 s to board sockets only', async () => {
    await stored()
    world.addPacked(2)
    const board = await join('d3', 'board')
    const elf = await join('d1', 'elf')
    expect(board.sent.map((m) => m.t)).toEqual(['state', 'world', 'state'])
    expect(board.last('world').world).toEqual({ packedToday: 2, open: null, countries: null, recent: [] })
    hub.start()
    await vi.advanceTimersByTimeAsync(WORLD_EVERY_MS - 1)
    expect(board.of('world')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(board.of('world')).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(WORLD_EVERY_MS)
    expect(board.of('world')).toHaveLength(3)
    expect(elf.of('world')).toHaveLength(0)
    hub.stop()
    await vi.advanceTimersByTimeAsync(3 * WORLD_EVERY_MS)
    expect(board.of('world')).toHaveLength(3)
    // The server remembers the role, so a board that reconnects without one still gets the world.
    const again = await join('d3')
    expect(again.of('world')).toHaveLength(1)
  })

  it('drops an empty room from memory 60 s after the last socket closes', async () => {
    await stored()
    const get = vi.spyOn(store, 'get')
    const first = await join('d1', 'elf')
    expect(get).toHaveBeenCalledTimes(1)
    first.hangUp()
    await settle()
    expect((await store.get('PINE-42'))!.devices[0]).toMatchObject({ id: 'd1', online: false })
    await vi.advanceTimersByTimeAsync(DROP_EMPTY_MS - 1)
    get.mockClear()
    const second = await join('d1', 'elf')
    expect(get).not.toHaveBeenCalled()
    second.hangUp()
    await settle()
    expect(hub.hasRoom('PINE-42')).toBe(true)
    await vi.advanceTimersByTimeAsync(DROP_EMPTY_MS)
    expect(hub.hasRoom('PINE-42')).toBe(false)
    const third = await join('d1', 'elf')
    expect(get).toHaveBeenCalledTimes(1)
    // Nothing is lost on the way through the store: offline (+1), then online again (+1).
    expect(third.last('state').workshop.version).toBe(second.last('state').workshop.version + 2)
  })

  it('remembers applied commands across a drop from memory: a resend after the reload is acked, not applied again', async () => {
    await stored()
    const kid = await join('d2', 'letters')
    kid.cmd('c1', letter())
    await settle()
    expect(kid.last('state').workshop.letters).toHaveLength(1)
    kid.hangUp()
    await settle()
    await vi.advanceTimersByTimeAsync(DROP_EMPTY_MS)
    expect(hub.hasRoom('PINE-42')).toBe(false)
    // The tap's ack was lost with the connection, so the phone sends it again once it is back.
    const back = await join('d2', 'letters')
    const b0 = back.mark()
    back.cmd('c1', letter())
    await settle()
    expect(back.since(b0)).toEqual([{ t: 'ack', cmdId: 'c1' }])
    expect(back.last('state').workshop.letters).toHaveLength(1)
    // The same cmdId from another device is its own command.
    const elf = await join('d1', 'elf')
    elf.cmd('c1', { type: 'openLetter', letterId: 'L1' })
    await settle()
    expect(elf.last('state').workshop.letters[0].status).toBe('packing')
  })

  it('remembers applied commands across a restart (1012) onto a fresh instance', async () => {
    await stored()
    const kid = await join('d2', 'letters')
    kid.cmd('c1', letter())
    await settle()
    await hub.closeAll()
    hub = new Hub({ store, world, random: () => 0.5 })
    const back = await join('d2', 'letters')
    const b0 = back.mark()
    back.cmd('c1', letter())
    await settle()
    expect(back.since(b0)).toEqual([{ t: 'ack', cmdId: 'c1' }])
    expect(back.last('state').workshop.letters).toHaveLength(1)
  })

  it('saves the workshop bare, exactly the state the screens got, and the commands beside it', async () => {
    await stored()
    const kid = await join('d2', 'letters')
    kid.cmd('c1-secret', letter())
    await settle()
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    const w = kid.last('state').workshop
    expect(await store.get('PINE-42')).toEqual(w)
    expect(JSON.stringify(kid.sent)).not.toContain('d2:c1-secret')
    expect(await store.getDedupe('PINE-42')).toEqual({ createdAt: w.createdAt, version: w.version, cmdIds: ['d2:c1-secret'] })
  })

  it('writes the remembered commands after the workshop, and only when there is something new to remember', async () => {
    await stored()
    const put = vi.spyOn(store, 'put')
    const putDedupe = vi.spyOn(store, 'putDedupe')
    const kid = await join('d2', 'letters')
    // The first save after a load writes the list as it is (here empty), so an untrusted one in the store goes.
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect(put).toHaveBeenCalledTimes(1)
    expect(putDedupe).toHaveBeenCalledTimes(1)
    expect(putDedupe.mock.calls[0][1].cmdIds).toEqual([])
    expect(putDedupe.mock.invocationCallOrder[0]).toBeGreaterThan(put.mock.invocationCallOrder[0])
    kid.cmd('c1', letter())
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect(put).toHaveBeenCalledTimes(2)
    expect(putDedupe).toHaveBeenCalledTimes(2)
    expect(putDedupe.mock.invocationCallOrder[1]).toBeGreaterThan(put.mock.invocationCallOrder[1])
    // Nothing new to remember: the workshop is saved, the list is not written again.
    kid.hangUp()
    await settle()
    expect(put).toHaveBeenCalledTimes(3)
    expect(putDedupe).toHaveBeenCalledTimes(2)
  })

  it('never trusts a list newer than its workshop, not even once the workshop has caught up', async () => {
    const w = await stored()
    // A list saved for a later version of this workshop than the one in the store (a save that went back in time):
    // 'd2:ghost' was never applied to this state.
    await store.putDedupe('PINE-42', { createdAt: w.createdAt, version: w.version + 3, cmdIds: ['d2:ghost'] })
    // Screens come and go, no command at all, until the workshop's version has passed the list's.
    for (let i = 0; i < 3; i++) {
      const s = await join('d2', 'letters')
      s.hangUp()
      await settle()
    }
    await hub.closeAll()
    expect((await store.get('PINE-42'))!.version).toBeGreaterThan(w.version + 3)
    hub = new Hub({ store, world, random: () => 0.5 })
    const back = await join('d2', 'letters')
    const b0 = back.mark()
    back.cmd('ghost', letter())
    await settle()
    expect(back.since(b0).map((m) => m.t)).toEqual(['ack', 'state', 'fx'])
    expect(back.last('state').workshop.letters).toHaveLength(1)
  })

  it('deletes a ghost list at load, so it never pairs with a later version, even when every list write fails', async () => {
    const w = await stored()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await store.putDedupe('PINE-42', { createdAt: w.createdAt, version: w.version + 3, cmdIds: ['d2:ghost'] })
    vi.spyOn(store, 'putDedupe').mockRejectedValue(new Error('blobs hiccup'))
    const first = await join('d2', 'letters')
    expect(await store.getDedupe('PINE-42')).toBeNull()
    first.hangUp()
    await settle()
    for (let i = 0; i < 3; i++) {
      const s = await join('d2', 'letters')
      s.hangUp()
      await settle()
    }
    await hub.closeAll()
    expect((await store.get('PINE-42'))!.version).toBeGreaterThan(w.version + 3)
    hub = new Hub({ store, world, random: () => 0.5 })
    const back = await join('d2', 'letters')
    const b0 = back.mark()
    back.cmd('ghost', letter())
    await settle()
    expect(back.since(b0).map((m) => m.t)).toEqual(['ack', 'state', 'fx'])
  })

  it('a workshop with no remembered commands, or whose dedupe read fails, still opens', async () => {
    await stored()
    vi.spyOn(store, 'getDedupe').mockRejectedValueOnce(new Error('blobs hiccup'))
    const kid = await join('d2', 'letters')
    expect(kid.closed).toBeNull()
    kid.cmd('c1', letter())
    await settle()
    expect(kid.of('ack')).toEqual([{ t: 'ack', cmdId: 'c1' }])
    expect(kid.last('state').workshop.letters).toHaveLength(1)
  })

  it('a failed dedupe write only forgets: the workshop is saved, and a resend is applied, never acked without its change', async () => {
    await stored()
    vi.spyOn(store, 'putDedupe').mockRejectedValue(new Error('blobs hiccup'))
    const kid = await join('d2', 'letters')
    kid.cmd('c1', letter())
    await settle()
    kid.hangUp()
    await settle()
    await vi.advanceTimersByTimeAsync(DROP_EMPTY_MS)
    expect(hub.hasRoom('PINE-42')).toBe(false)
    expect((await store.get('PINE-42'))!.letters).toHaveLength(1)
    const back = await join('d2', 'letters')
    const b0 = back.mark()
    back.cmd('c1', letter())
    await settle()
    expect(back.since(b0).map((m) => m.t)).toEqual(['ack', 'state', 'fx'])
    expect(back.last('state').workshop.letters).toHaveLength(2)
  })

  it('remembers the last 100 commands of a room', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    for (let i = 0; i < 105; i++) {
      elf.cmd(`s${i}`, { type: 'setRole', role: 'elf' })
      await vi.advanceTimersByTimeAsync(100)
    }
    await hub.closeAll()
    const ids = (await store.getDedupe('PINE-42'))!.cmdIds
    expect(ids).toHaveLength(100)
    expect(ids[0]).toBe('d1:s5')
    expect(ids.at(-1)).toBe('d1:s104')
  })

  it('answers rate and applies nothing past a burst of 30, then 20 commands a second, from one socket', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    const kid = await join('d2', 'letters')
    const v0 = elf.last('state').workshop.version
    const e0 = elf.mark()
    for (let i = 1; i <= 31; i++) elf.cmd(`r${i}`, { type: 'setRole', role: 'elf' })
    kid.cmd('k1', { type: 'selectPerson', personId: 'p_ania01' })
    await settle()
    const mine = elf.since(e0).filter((m) => m.t !== 'state')
    expect(mine.filter((m) => m.t === 'ack')).toHaveLength(30)
    expect(mine.filter((m) => m.t === 'error')).toEqual([{ t: 'error', cmdId: 'r31', reason: 'rate' }])
    // Thirty from the elf, one from the kid, whose socket has its own allowance.
    expect(kid.of('ack')).toEqual([{ t: 'ack', cmdId: 'k1' }])
    expect(elf.last('state').workshop.version).toBe(v0 + 31)
    // The allowance comes back at 20 a second.
    await vi.advanceTimersByTimeAsync(50)
    elf.cmd('r32', { type: 'setRole', role: 'elf' })
    elf.cmd('r33', { type: 'setRole', role: 'elf' })
    await settle()
    expect(elf.of('ack').at(-1)).toEqual({ t: 'ack', cmdId: 'r32' })
    expect(elf.last('error')).toEqual({ t: 'error', cmdId: 'r33', reason: 'rate' })
  })

  it('takes a full resend queue (20) on reconnect with room to spare', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    for (let i = 1; i <= 25; i++) elf.cmd(`q${i}`, { type: 'setRole', role: 'elf' })
    await settle()
    expect(elf.of('error')).toEqual([])
  })

  it('never limits a child tapping fast: three toys and Ready, again and again', async () => {
    await stored((w) => {
      kidLetter(w, 'yuki', 'packing', { elfDeviceId: 'd1', items: [{ toy: 'car', packed: false, surprise: false }, { toy: 'ball', packed: false, surprise: false }, { toy: 'doll', packed: false, surprise: false }] })
    })
    const elf = await join('d1', 'elf')
    for (let round = 0; round < 10; round++) {
      for (let i = 0; i < 3; i++) {
        elf.cmd(`p${round}-${i}`, { type: 'togglePacked', letterId: 'L1', index: i })
        await vi.advanceTimersByTimeAsync(40)
      }
      elf.cmd(`u${round}`, { type: 'togglePacked', letterId: 'L1', index: 0 })
      await vi.advanceTimersByTimeAsync(40)
    }
    expect(elf.of('error').filter((m) => m.reason === 'rate')).toEqual([])
  })

  it('counts packed gifts and takeoffs into the world', async () => {
    await stored((w) => {
      kidLetter(w, 'yuki', 'ready', { elfDeviceId: 'd1', items: [{ toy: 'car', packed: true, surprise: false }] })
    })
    const elf = await join('d1', 'elf')
    elf.cmd('r1', { type: 'markReady', letterId: 'L1' })
    await settle()
    expect(world.view([]).packedToday).toBe(1)
    elf.cmd('r1', { type: 'markReady', letterId: 'L1' })
    await settle()
    expect(world.view([]).packedToday).toBe(1)
    expect(world.view([]).recent).toEqual([])
    vi.advanceTimersByTime(500)
    elf.cmd('t1', { type: 'takeOff' })
    await settle()
    expect(world.view([]).recent).toEqual([{ country: 'PL', at: T0 + 500 }])
  })
  it('saves at most 10 s after the first unsaved change, however long the taps go on', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    const t0 = Date.now()
    const put = store.put.bind(store)
    const at: number[] = []
    vi.spyOn(store, 'put').mockImplementation(async (w) => { at.push(Date.now() - t0); return put(w) })
    // A tap every second for 25 s: the quiet 2 s never comes.
    for (let i = 0; i < 25; i++) {
      elf.cmd(`s${i}`, { type: 'setRole', role: 'elf' })
      await vi.advanceTimersByTimeAsync(1000)
    }
    expect(PERSIST_MAX_WAIT_MS).toBe(10_000)
    expect(at).toEqual([10_000, 20_000])
    // Once the taps stop, the trailing save comes 2 s after the last one, with everything in it.
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect(at).toEqual([10_000, 20_000, 26_000])
    expect((await store.get('PINE-42'))!.version).toBe(elf.last('state').workshop.version)
  })

  it('retries a failed save after 2 s, then 5 s, then 10 s, without waiting for a new change', async () => {
    await stored()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const t0 = Date.now()
    const put = store.put.bind(store)
    const at: number[] = []
    let fails = 3
    vi.spyOn(store, 'put').mockImplementation(async (w) => {
      at.push(Date.now() - t0)
      if (fails-- > 0) throw new Error('blobs down')
      return put(w)
    })
    const kid = await join('d2', 'letters')
    // A change while a retry is waiting does not bring the retry closer; the retry saves it too.
    await vi.advanceTimersByTimeAsync(2500)
    kid.cmd('c1', letter())
    await vi.advanceTimersByTimeAsync(30_000)
    expect(PERSIST_RETRY_MS).toEqual([2000, 5000, 10_000])
    expect(at).toEqual([2000, 4000, 9000, 19_000])
    const saved = (await store.get('PINE-42'))!
    expect(saved.version).toBe(kid.last('state').workshop.version)
    expect(saved.letters).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(at).toHaveLength(4)
  })

  it('closes the 13th screen with 1008 while all 12 are playing, and leaves the 12 alone', async () => {
    await stored((w) => { w.devices = [] })
    const twelve: FakeSocket[] = []
    for (let i = 1; i <= MAX_DEVICES; i++) twelve.push(await join(`x${i}`, 'letters'))
    const m = twelve.map((s) => s.mark())
    const late = await join('x13', 'letters')
    expect(late.sent).toEqual([{ t: 'error', reason: 'full' }])
    expect(late.closed).toBe(1008)
    expect(twelve.map((s) => s.closed)).toEqual(Array(MAX_DEVICES).fill(null))
    expect(twelve.map((s, i) => s.since(m[i]))).toEqual(Array(MAX_DEVICES).fill([]))
    expect(twelve[0].last('state').workshop.devices.map((d) => d.id)).not.toContain('x13')
  })

  it('closes 1011 when the store cannot load the workshop, and loads it on the next try', async () => {
    await stored()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(store, 'get').mockRejectedValueOnce(new Error('blobs down'))
    const first = await join('d1', 'elf')
    expect(first.closed).toBe(1011)
    expect(first.sent).toEqual([])
    expect(hub.hasRoom('PINE-42')).toBe(false)
    const again = await join('d1', 'elf')
    expect(again.closed).toBeNull()
    expect(online(again, 'd1')).toBe(true)
  })

  it('a socket that closes while its room is loading does not join, nor push out its device\'s other socket', async () => {
    await stored()
    const get = store.get.bind(store)
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    vi.spyOn(store, 'get').mockImplementation(async (code) => { await gate; return get(code) })
    const kept = new FakeSocket()
    const gone = new FakeSocket()
    hub.attach('PINE-42', kept)
    hub.attach('PINE-42', gone)
    kept.hello('d1', 'elf')
    gone.hello('d1', 'elf')
    gone.hangUp()
    await settle()
    release()
    await settle()
    expect(kept.closed).toBeNull()
    expect(online(kept, 'd1')).toBe(true)
    expect(gone.sent).toEqual([])
  })

  it('a room loaded for a socket that closed meanwhile is dropped like any empty room', async () => {
    await stored()
    const get = store.get.bind(store)
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    vi.spyOn(store, 'get').mockImplementation(async (code) => { await gate; return get(code) })
    const s = new FakeSocket()
    hub.attach('PINE-42', s)
    s.hello('d1', 'elf')
    s.hangUp()
    await settle()
    release()
    await settle()
    expect(hub.hasRoom('PINE-42')).toBe(true)
    await vi.advanceTimersByTimeAsync(DROP_EMPTY_MS)
    expect(hub.hasRoom('PINE-42')).toBe(false)
  })

  it('keeps an empty room whose save fails, retries the save, and drops the room once it is saved', async () => {
    await stored()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const kid = await join('d2', 'letters')
    kid.cmd('c1', letter())
    await settle()
    const put = vi.spyOn(store, 'put').mockRejectedValue(new Error('blobs down'))
    kid.hangUp()
    await settle()
    await vi.advanceTimersByTimeAsync(DROP_EMPTY_MS)
    // Still in memory: its letter is saved nowhere else.
    expect(hub.hasRoom('PINE-42')).toBe(true)
    expect((await store.get('PINE-42'))!.letters).toHaveLength(0)
    // Blobs is back: a retry saves the room without anyone touching it, and the next drop lets it go.
    put.mockRestore()
    await vi.advanceTimersByTimeAsync(PERSIST_RETRY_MS.at(-1)!)
    expect((await store.get('PINE-42'))!.letters).toHaveLength(1)
    expect(hub.hasRoom('PINE-42')).toBe(true)
    await vi.advanceTimersByTimeAsync(DROP_EMPTY_MS)
    expect(hub.hasRoom('PINE-42')).toBe(false)
  })

  it('measures a text frame without Buffer, which only Node has', async () => {
    await stored()
    const elf = await join('d1', 'elf')
    vi.stubGlobal('Buffer', undefined)
    elf.cmd('t1', { type: 'setRole', role: 'elf' })
    await settle()
    expect(elf.of('ack')).toEqual([{ t: 'ack', cmdId: 't1' }])
    // 2100 two-byte characters: 2100 UTF-16 units, but 4200 bytes.
    elf.receive('ż'.repeat(2100))
    expect(elf.closed).toBe(1009)
  })
})

// Santa d3, elf d1 and board d4 on PINE-42. The elf takes off with Yuki's and Mateo's letters (JP, MX), so d3, the
// only santa online, steers. Resolves once the countdown is over and the flight has started.
async function santaFlight(edit?: (w: Workshop) => void) {
  await stored((w) => {
    kidLetter(w, 'yuki', 'in_sleigh')
    kidLetter(w, 'mateo', 'in_sleigh')
    edit?.(w)
  })
  const pilot = await join('d3', 'santa')
  const elf = await join('d1', 'elf')
  const board = await join('d4', 'board')
  elf.cmd('t1', { type: 'takeOff' })
  await settle()
  const flight = board.last('state').workshop.flight!
  expect(flight).toMatchObject({ mode: 'santa', pilot: 'd3', stops: ['JP', 'MX'], startsAt: T0 + COUNTDOWN_MS })
  await vi.advanceTimersByTimeAsync(COUNTDOWN_MS)
  return { pilot, elf, board, flight }
}

// PINE-42 as saved just before a restart, mid santa flight to JP: the pilot d3 was online, though the lastSeen
// saved with it is from when it connected, an hour before.
async function restoredFlight(startsAt: number): Promise<void> {
  await stored((w) => {
    kidLetter(w, 'yuki', 'flown', { round: 1 })
    w.round = 2
    w.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: T0 - 3_600_000 })
    w.flight = {
      round: 1, startsAt, endsAt: startsAt + SANTA_LEG_MAX_MS + FLIGHT_TAIL_MS, stops: ['JP'],
      mode: 'santa', pilot: 'd3', reached: 0, movedAt: startsAt,
    }
  })
}

describe('Hub: santa steering', () => {
  it('relays steer from the pilot to the others, not to the sender', async () => {
    const { pilot, elf, board, flight } = await santaFlight()
    const [p0, e0, b0] = [pilot.mark(), elf.mark(), board.mark()]
    vi.advanceTimersByTime(500)
    pilot.steer(612.5, 140)
    // The map's edges are on the map.
    pilot.steer(0, 0)
    pilot.steer(1200, 600)
    await settle()
    const at = flight.startsAt + 500
    const relayed = [{ t: 'steer', x: 612.5, y: 140, at }, { t: 'steer', x: 0, y: 0, at }, { t: 'steer', x: 1200, y: 600, at }]
    expect(board.since(b0)).toEqual(relayed)
    expect(elf.since(e0)).toEqual(relayed)
    expect(pilot.since(p0)).toEqual([])
  })

  it('ignores steer from a non-pilot or outside a santa flight', async () => {
    await stored((w) => { kidLetter(w, 'yuki', 'in_sleigh') })
    const pilot = await join('d3', 'santa')
    const elf = await join('d1', 'elf')
    const board = await join('d4', 'board')
    pilot.steer(600, 100) // no flight yet
    elf.cmd('t1', { type: 'takeOff' })
    await settle()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    await vi.advanceTimersByTimeAsync(COUNTDOWN_MS - 1)
    pilot.steer(600, 100) // still counting down
    await vi.advanceTimersByTimeAsync(1)
    // A second santa only watches, and the elf has no sleigh to steer.
    const other = await join('d5', 'santa')
    other.steer(600, 100)
    elf.steer(600, 100)
    // Off the map, too far to be a number, not a number, or none at all.
    for (const [x, y] of [[-1, 100], [1201, 100], [600, -1], [600, 601]]) pilot.steer(x, y)
    pilot.receive('{"t":"steer","x":1e999,"y":100}')
    pilot.receive({ t: 'steer', x: '600', y: 100 })
    pilot.receive({ t: 'steer', x: 600 })
    await settle()
    expect(board.of('steer')).toEqual([])
    // Silently: no error goes back either.
    expect([pilot, elf, other].flatMap((s) => s.of('error'))).toEqual([])
    // The pilot on the map is relayed...
    pilot.steer(600, 100)
    await settle()
    expect(board.of('steer')).toHaveLength(1)
    // ...until the autopilot has the sleigh.
    vi.advanceTimersByTime(PILOT_IDLE_MS + 1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'auto', pilot: null })
    pilot.steer(610, 100)
    await settle()
    expect(board.of('steer')).toHaveLength(1)
  })

  it('drops steer above 15 per second per socket', async () => {
    const { pilot, board } = await santaFlight()
    expect(STEER_PER_SEC).toBe(15)
    for (let i = 0; i < 20; i++) pilot.steer(i, 100)
    await settle()
    expect(board.of('steer').map((m) => m.x)).toEqual([...Array(15).keys()])
    // The allowance comes back at 15 a second.
    await vi.advanceTimersByTimeAsync(1000)
    for (let i = 20; i < 40; i++) pilot.steer(i, 100)
    await settle()
    expect(board.of('steer')).toHaveLength(30)
    expect(pilot.of('error')).toEqual([])
    // Commands have an allowance of their own: the gift still drops.
    pilot.cmd('g1', { type: 'dropGift', index: 0 })
    await settle()
    expect(pilot.of('ack')).toEqual([{ t: 'ack', cmdId: 'g1' }])
    // The pilot's next socket, after a Wi-Fi blip, starts with a full allowance.
    const again = await join('d3', 'santa')
    for (let i = 40; i < 50; i++) again.steer(i, 100)
    await settle()
    expect(board.of('steer')).toHaveLength(40)
  })

  it('steer does not bump version nor persist', async () => {
    const { pilot, board } = await santaFlight()
    // The takeOff is saved by now.
    const v = board.last('state').workshop.version
    expect((await store.get('PINE-42'))!.version).toBe(v)
    const put = vi.spyOn(store, 'put')
    const putDedupe = vi.spyOn(store, 'putDedupe')
    const b0 = board.mark()
    for (let i = 0; i < 10; i++) {
      pilot.steer(100 + i * 50, 300)
      await vi.advanceTimersByTimeAsync(100)
    }
    await vi.advanceTimersByTimeAsync(PERSIST_MAX_WAIT_MS)
    expect(board.since(b0).map((m) => m.t)).toEqual(Array(10).fill('steer'))
    expect(put).not.toHaveBeenCalled()
    expect(putDedupe).not.toHaveBeenCalled()
  })

  it('sends the last steer to a socket that joins mid-flight', async () => {
    const { pilot, flight } = await santaFlight()
    // Before the first steer the sleigh waits at the pole: nothing to send.
    const early = await join('d2', 'letters')
    expect(early.sent.map((m) => m.t)).toEqual(['state'])
    pilot.steer(500, 200)
    vi.advanceTimersByTime(300)
    pilot.steer(520, 210)
    await settle()
    const tv = await join('d5', 'board')
    expect(tv.sent.map((m) => m.t)).toEqual(['state', 'steer', 'world'])
    expect(tv.last('steer')).toEqual({ t: 'steer', x: 520, y: 210, at: flight.startsAt + 300 })
  })

  it('ticks the autopilot with lastSteerAt', async () => {
    const { pilot, elf, board, flight } = await santaFlight()
    vi.advanceTimersByTime(15_000)
    pilot.steer(600, 200)
    await settle()
    // Past the 20 s a pilot who never steers is given, but this one has steered.
    vi.advanceTimersByTime(PILOT_START_IDLE_MS)
    hub.tick()
    vi.advanceTimersByTime(PILOT_IDLE_MS - PILOT_START_IDLE_MS)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    // 60 s after the last steer the autopilot takes over, committed like a bot's change: a state to every screen, saved.
    vi.advanceTimersByTime(1)
    const b0 = board.mark()
    hub.tick()
    expect(board.since(b0).map((m) => m.t)).toEqual(['state'])
    const now = flight.startsAt + 15_000 + PILOT_IDLE_MS + 1
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'auto', pilot: null, reached: 0, startsAt: now })
    expect(elf.last('state')).toEqual(board.last('state'))
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect((await store.get('PINE-42'))!.flight).toMatchObject({ mode: 'auto', startsAt: now })
  })

  it('restored room does not hand over before the grace', async () => {
    await restoredFlight(T0 - 5000)
    const board = await join('d4', 'board')
    // Online up to the restart: the grace counts from now, not from the lastSeen saved an hour ago.
    expect(board.last('state').workshop.devices.find((d) => d.id === 'd3')).toMatchObject({ online: false, lastSeen: T0 })
    hub.tick()
    vi.advanceTimersByTime(PILOT_GRACE_MS - 1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    // The phone is back within the grace, and the child steers on.
    const pilot = await join('d3', 'santa')
    pilot.steer(700, 150)
    await settle()
    expect(board.last('steer')).toEqual({ t: 'steer', x: 700, y: 150, at: T0 + PILOT_GRACE_MS - 1 })
    vi.advanceTimersByTime(30_000)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
  })

  it('hands a restored room to the autopilot once the pilot stays away past the grace', async () => {
    await restoredFlight(T0 - 5000)
    const board = await join('d4', 'board')
    vi.advanceTimersByTime(PILOT_GRACE_MS)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    vi.advanceTimersByTime(1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'auto', pilot: null, startsAt: T0 + PILOT_GRACE_MS + 1 })
  })

  it('counts a restored flight idle from the restart with the 60 s threshold, and has no steer to send', async () => {
    await restoredFlight(T0 - 10_000)
    const pilot = await join('d3', 'santa')
    const board = await join('d4', 'board')
    // 10 s since the start and no steer known. A restarted hub cannot tell whether the child steered, so the
    // restart counts as the last activity: 60 s from now, not 20 s from the start, nor 60 s from the start.
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    expect([pilot, board].flatMap((s) => s.of('steer'))).toEqual([])
    vi.advanceTimersByTime(PILOT_START_IDLE_MS - 10_000 + 1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    vi.advanceTimersByTime(PILOT_IDLE_MS - PILOT_START_IDLE_MS)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    vi.advanceTimersByTime(10_000 - 1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    vi.advanceTimersByTime(1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'auto', pilot: null, startsAt: T0 + PILOT_IDLE_MS + 1 })
  })

  it('runs the autopilot before the bots in a tick, so the bots already see the auto flight', async () => {
    const { elf, board } = await santaFlight()
    // The world's letters come on just before the tick in which the pilot, who never steered, loses the sleigh.
    elf.cmd('s1', { type: 'updateSettings', patch: { worldLetters: 'many' } })
    await settle()
    vi.advanceTimersByTime(PILOT_START_IDLE_MS + 1)
    const b0 = board.mark()
    hub.tick()
    // One state per change, in the order the tick made them: the handover first, then the bots' next letter.
    const states = board.since(b0).filter((m): m is Msg<'state'> => m.t === 'state')
    expect(states.map((m) => [m.workshop.flight?.mode, m.workshop.nextKidAt !== null])).toEqual([['auto', false], ['auto', true]])
  })

  it('forgets the last steer once the flight is over, so the next flight starts at the pole', async () => {
    const { pilot, elf, board } = await santaFlight((w) => {
      kidLetter(w, 'lukas', 'ready', { elfDeviceId: 'd1', items: [{ toy: 'car', packed: true, surprise: false }] })
    })
    pilot.steer(400, 300)
    pilot.cmd('g1', { type: 'dropGift', index: 0 })
    pilot.cmd('g2', { type: 'dropGift', index: 1 })
    await settle()
    vi.advanceTimersByTime(SANTA_TAIL_MS)
    hub.tick()
    expect(board.last('fx').fx[0]).toEqual({ kind: 'landed' })
    expect(board.last('state').workshop.flight).toBeNull()
    elf.cmd('r1', { type: 'markReady', letterId: 'L3' })
    elf.cmd('t2', { type: 'takeOff' })
    await settle()
    expect(board.last('state').workshop.flight).toMatchObject({ round: 2, mode: 'santa', pilot: 'd3', stops: ['DE'] })
    await vi.advanceTimersByTimeAsync(COUNTDOWN_MS)
    const tv = await join('d5', 'board')
    expect(tv.sent.map((m) => m.t)).toEqual(['state', 'world'])
  })
})

describe('Hub: take the reins back', () => {
  it('a santa retakes an auto flight through the hub; a screen joining after it gets no steer from before', async () => {
    const { pilot, board } = await santaFlight()
    pilot.steer(400, 300)
    await settle()
    // The pilot leaves the sleigh alone: the autopilot has it.
    vi.advanceTimersByTime(PILOT_IDLE_MS + 1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'auto', pilot: null })
    vi.advanceTimersByTime(500)
    pilot.cmd('r1', { type: 'takeControl' })
    await settle()
    expect(pilot.last('ack')).toEqual({ t: 'ack', cmdId: 'r1' })
    const now = T0 + COUNTDOWN_MS + PILOT_IDLE_MS + 501
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3', reached: 0, movedAt: now })
    // The finger of the first stint is not where the sleigh is now.
    const tv = await join('d5', 'board')
    expect(tv.of('steer')).toEqual([])
    // The retake counts as activity: the autopilot waits a full minute again.
    vi.advanceTimersByTime(PILOT_IDLE_MS)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
    vi.advanceTimersByTime(1)
    hub.tick()
    expect(board.last('state').workshop.flight).toMatchObject({ mode: 'auto' })
  })
})

describe('Hub: live numbers for the demo page', () => {
  it('sends a demo room `live` after every commit, to every socket: open sockets, messages sent so far, uptime', async () => {
    await stored((w) => { w.demo = true })
    const phone = await join('d2', 'letters')
    // The state, then `live`, which counts itself.
    expect(phone.sent).toEqual([phone.sent[0], { t: 'live', sockets: 1, sent: 2, upMs: 0 }])
    vi.advanceTimersByTime(1500)
    const tv = await join('d4', 'board')
    // A state to each of the two (4 so far), then `live` to each (6); the TV's world comes after.
    expect(tv.sent.map((m) => m.t)).toEqual(['state', 'live', 'world'])
    expect(tv.last('live')).toEqual({ t: 'live', sockets: 2, sent: 6, upMs: 1500 })
    expect(phone.last('live')).toEqual(tv.last('live'))
    const p0 = phone.mark()
    phone.cmd('c1', letter())
    await settle()
    expect(phone.since(p0).map((m) => m.t)).toEqual(['ack', 'state', 'fx', 'live'])
    // world 7, ack 8, two states 10, two fx 12, two lives 14.
    expect(phone.last('live')).toEqual({ t: 'live', sockets: 2, sent: 14, upMs: 1500 })
    // A socket that hangs up is no longer counted.
    tv.hangUp()
    await settle()
    expect(phone.last('live')).toMatchObject({ sockets: 1, sent: 16 })
  })

  it('sends a demo room `live` on the tick once LIVE_EVERY_MS has passed without one', async () => {
    await stored((w) => { w.demo = true })
    const phone = await join('d2', 'letters')
    expect(phone.of('live')).toHaveLength(1)
    vi.advanceTimersByTime(LIVE_EVERY_MS - 1)
    hub.tick()
    expect(phone.of('live')).toHaveLength(1)
    vi.advanceTimersByTime(1)
    hub.tick()
    expect(phone.of('live')).toHaveLength(2)
    expect(phone.last('live')).toEqual({ t: 'live', sockets: 1, sent: 3, upMs: LIVE_EVERY_MS })
    // And again with the hub's own timer.
    hub.start()
    await vi.advanceTimersByTimeAsync(LIVE_EVERY_MS)
    expect(phone.of('live')).toHaveLength(3)
    expect(phone.last('live')).toMatchObject({ sent: 4, upMs: 2 * LIVE_EVERY_MS })
  })

  it('never sends `live` to a family room', async () => {
    await stored()
    const phone = await join('d2', 'letters')
    const tv = await join('d4', 'board')
    phone.cmd('c1', letter())
    await settle()
    hub.start()
    await vi.advanceTimersByTimeAsync(3 * LIVE_EVERY_MS)
    expect([...phone.sent, ...tv.sent].filter((m) => m.t === 'live')).toEqual([])
  })
})
