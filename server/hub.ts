import { botTick } from '../shared/bots.ts'
import { autopilot, flightMode } from '../shared/pilot.ts'
import type { ClientMsg, Command, Fx, ServerMsg } from '../shared/protocol.ts'
import { applyCommand, connectDevice, disconnectDevice } from '../shared/reducer.ts'
import type { Result } from '../shared/reducer.ts'
import {
  DROP_EMPTY_MS, HELLO_TIMEOUT_MS, LIVE_EVERY_MS, MAX_MSG_BYTES, PERSIST_DEBOUNCE_MS, PERSIST_MAX_WAIT_MS, PERSIST_RETRY_MS,
  STEER_PER_SEC, WORLD_EVERY_MS,
} from '../shared/rules.ts'
import type { Role, Workshop } from '../shared/types.ts'
import { TokenBucket } from './ratelimit.ts'
import { loadSnapshot, RECENT_CMDS } from './store.ts'
import type { Snapshot, Store } from './store.ts'
import type { OpenRoom, World } from './world.ts'

export interface SocketLike {
  send(data: string): void
  close(code?: number, reason?: string): void
  addEventListener(type: 'message', fn: (e: { data: unknown }) => void): void
  addEventListener(type: 'close', fn: () => void): void
}

export interface HubDeps { store: Store; world: World; random: () => number; now?: () => number }

const TICK_MS = 1000
/**
 * Commands one socket may send: 30 at once, then 20 a second. Far above any child's tapping. The burst stays above
 * the client's resend queue (MAX_QUEUE = 20 in src/net/socket.ts), which is flushed all at once on reconnect.
 */
const CMD_BURST = 30
const CMD_PER_SEC = 20
/**
 * A room just loaded has not saved its remembered commands yet. Its first save writes them, whatever they are, so
 * a list in the store that was not trusted (newer than its workshop) is replaced and never trusted later.
 */
const UNSAVED = Symbol('unsaved')
const ROLES: readonly string[] = ['letters', 'elf', 'santa', 'board']
const DEVICE_ID = /^[A-Za-z0-9_-]{1,64}$/
const ID_MAX = 64
/** The map a steer is on: its viewBox, as in src/art/project.ts. */
const MAP_W = 1200
const MAP_H = 600

type Timer = ReturnType<typeof setTimeout>
type Hello = Extract<ClientMsg, { t: 'hello' }>
type Steer = { x: number; y: number; at: number }

interface Client {
  socket: SocketLike
  code: string
  helloTimer: Timer | null
  greeted: boolean // a valid hello arrived (joining is queued)
  closed: boolean // closed by either side: nothing more is read from it or sent to it
  room: Room | null // set while joined; cleared on leave or when replaced by a newer socket
  deviceId: string | null
  cmds: TokenBucket // this socket's allowance of commands
  steers: TokenBucket // this socket's allowance of steers, apart from its commands
}

interface Room {
  code: string
  w: Workshop
  clients: Set<Client>
  cmdIds: string[] // recently applied `${deviceId}:${cmdId}`, for deduplication; saved beside the workshop, never sent
  dedupeSaved: string | null | typeof UNSAVED // the newest of cmdIds when they were last saved
  persistTimer: Timer | null // the next save: the debounce, or a retry after a failed one
  unsavedSince: number | null // when the first change no save has taken yet happened
  failures: number // saves that failed in a row; while > 0 the timer is a retry
  dropTimer: Timer | null
  savedVersion: number
  saving: Promise<void> // writes run one after another, never out of order
  // The flight's steering, kept only here: never in the state, never saved. Forgotten when the flight is over.
  lastSteer: Steer | null // the pilot's last steer, for a socket that joins mid-flight
  lastSteerAt: number | null // for the autopilot: when the pilot last steered (after a restart: the restart)
  // For the demo page's plate (`live`, demo rooms only): messages sent to this room's sockets since it loaded, and
  // when the last `live` went out.
  sent: number
  liveAt: number
}

const utf8 = new TextDecoder()
const utf8Out = new TextEncoder()

function readFrame(data: unknown): { text: string; bytes: number } | null {
  // UTF-8 never takes fewer bytes than UTF-16 units, so a string longer than the limit needs no encoding to refuse.
  if (typeof data === 'string') return { text: data, bytes: data.length > MAX_MSG_BYTES ? data.length : utf8Out.encode(data).byteLength }
  let view: Uint8Array | null = null
  if (data instanceof ArrayBuffer) view = new Uint8Array(data)
  else if (ArrayBuffer.isView(data)) view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  if (!view) return null
  return { text: view.byteLength > MAX_MSG_BYTES ? '' : utf8.decode(view), bytes: view.byteLength }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function parse(text: string): ClientMsg | null {
  let m: unknown
  try { m = JSON.parse(text) } catch { return null }
  if (!isRecord(m)) return null
  if (m.t === 'hello') {
    const { deviceId, role = null, personId = null } = m
    if (typeof deviceId !== 'string' || !DEVICE_ID.test(deviceId)) return null
    if (role !== null && (typeof role !== 'string' || !ROLES.includes(role))) return null
    if (personId !== null && (typeof personId !== 'string' || personId.length > ID_MAX)) return null
    return { t: 'hello', deviceId, role: role as Role | null, personId }
  }
  if (m.t === 'cmd') {
    const { cmdId, cmd } = m
    if (typeof cmdId !== 'string' || cmdId.length < 1 || cmdId.length > ID_MAX) return null
    if (!isRecord(cmd) || typeof cmd.type !== 'string') return null
    return { t: 'cmd', cmdId, cmd: cmd as unknown as Command }
  }
  if (m.t === 'steer') {
    // Never a bad message: a steer with no number is no place on the map, and the hub drops it silently.
    const coord = (v: unknown) => (typeof v === 'number' ? v : Number.NaN)
    return { t: 'steer', x: coord(m.x), y: coord(m.y) }
  }
  return null
}

// NaN and the infinities (JSON's 1e999) fail these comparisons, so they are off the map too.
const onMap = (x: number, y: number): boolean => x >= 0 && x <= MAP_W && y >= 0 && y <= MAP_H

export class Hub {
  private store: Store
  private world: World
  private random: () => number
  private now: () => number
  private rooms = new Map<string, Room>()
  private clients = new Set<Client>() // every attached socket that is not closed yet
  private queues = new Map<string, Promise<void>>()
  private tickTimer: ReturnType<typeof setInterval> | null = null
  private worldTimer: ReturnType<typeof setInterval> | null = null
  private closing: number | null = null
  private bornAt: number // when this server instance started, for the uptime in `live`

  constructor(deps: HubDeps) {
    this.store = deps.store
    this.world = deps.world
    this.random = deps.random
    this.now = deps.now ?? (() => Date.now())
    this.bornAt = this.now()
  }

  attach(code: string, socket: SocketLike): void {
    const client: Client = {
      socket, code, helloTimer: null, greeted: false, closed: false, room: null, deviceId: null,
      cmds: new TokenBucket(CMD_BURST, CMD_PER_SEC, this.now()),
      steers: new TokenBucket(STEER_PER_SEC, STEER_PER_SEC, this.now()),
    }
    if (this.closing !== null) {
      client.closed = true
      try { socket.close(this.closing) } catch { /* already closed */ }
      return
    }
    this.clients.add(client)
    client.helloTimer = setTimeout(() => {
      client.helloTimer = null
      if (!client.greeted) this.kick(client, 4000)
    }, HELLO_TIMEOUT_MS)
    socket.addEventListener('message', (e) => this.onMessage(client, e.data))
    socket.addEventListener('close', () => this.gone(client))
  }

  start(): void {
    if (this.tickTimer) return
    this.tickTimer = setInterval(() => this.tick(), TICK_MS)
    this.worldTimer = setInterval(() => this.broadcastWorld(), WORLD_EVERY_MS)
  }

  stop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer)
    if (this.worldTimer) clearInterval(this.worldTimer)
    this.tickTimer = null
    this.worldTimer = null
  }

  // Bots run only where someone is watching. Pure and synchronous, so it never interleaves with a command.
  tick(): void {
    if (this.closing !== null) return
    const now = this.now()
    for (const room of this.rooms.values()) {
      if (room.clients.size === 0) continue
      // The autopilot first: a santa flight it takes over goes on as an auto flight, which botTick lands in time.
      this.step(room, 'autopilot', () => autopilot(room.w, now, room.lastSteerAt))
      this.step(room, 'botTick', () => botTick(room.w, now, this.random))
      // A demo room's plate keeps counting up even while nothing changes.
      if (room.w.demo && now - room.liveAt >= LIVE_EVERY_MS) this.sendLive(room)
    }
  }

  // One change the tick makes to a room, committed like a command's. One that throws is logged and skipped.
  private step(room: Room, name: string, change: () => Result | null): void {
    let r: Result | null
    try {
      r = change()
    } catch (err) {
      console.error(`[hub] ${name} failed in ${room.code}`, err)
      return
    }
    if (r?.ok) this.commit(room, r.workshop, r.fx)
  }

  // Whether the workshop is in memory, so the HTTP side can skip a store read.
  hasRoom(code: string): boolean {
    return this.rooms.has(code)
  }

  openRooms(): OpenRoom[] {
    const open: OpenRoom[] = []
    for (const room of this.rooms.values()) {
      if (![...room.clients].some((c) => !c.closed)) continue
      open.push({ country: room.w.country, showOnMap: room.w.settings.showOnMap })
    }
    return open
  }

  async closeAll(code = 1012): Promise<void> {
    this.closing = code
    this.stop()
    // Let loads and commands already queued finish, so what they changed gets saved.
    while (this.queues.size > 0) await Promise.all([...this.queues.values()])
    const rooms = [...this.rooms.values()]
    for (const room of rooms) {
      if (room.dropTimer) clearTimeout(room.dropTimer)
      room.dropTimer = null
    }
    await Promise.all(rooms.map((room) => this.persist(room)))
    try {
      await this.world.flush()
    } catch (err) {
      console.error('[hub] could not save the world counter', err)
    }
    // Close only after saving: clients reconnect at once and may land on a fresh instance.
    for (const client of [...this.clients]) this.kick(client, code)
  }

  // --- sockets ---

  private onMessage(client: Client, data: unknown): void {
    if (client.closed || this.closing !== null) return
    const frame = readFrame(data)
    if (frame && frame.bytes > MAX_MSG_BYTES) {
      this.kick(client, 1009)
      return
    }
    const msg = frame ? parse(frame.text) : null
    if (!msg || (msg.t === 'hello') === client.greeted) {
      this.send(client, { t: 'error', reason: 'bad_message' })
      return
    }
    if (msg.t === 'hello') {
      client.greeted = true
      this.clearHelloTimer(client)
      void this.run(client.code, () => this.join(client, msg))
    } else if (msg.t === 'steer') {
      this.steer(client, msg.x, msg.y)
    } else if (!client.cmds.take(this.now())) {
      // Too many too fast: refused like any other command the state does not allow; the state stays the truth.
      this.send(client, { t: 'error', cmdId: msg.cmdId, reason: 'rate' })
    } else {
      void this.run(client.code, () => this.command(client, msg.cmdId, msg.cmd))
    }
  }

  // Server-side close. The socket's own close event later finds the client already gone.
  private kick(client: Client, code: number): void {
    const open = !client.closed
    this.gone(client)
    if (open) {
      try { client.socket.close(code) } catch { /* already closed */ }
    }
  }

  private gone(client: Client): void {
    if (client.closed) return
    client.closed = true
    this.clearHelloTimer(client)
    this.clients.delete(client)
    // Queued behind this socket's own commands, so a tap sent just before closing still counts.
    if (client.greeted && this.closing === null) void this.run(client.code, () => this.leave(client))
  }

  private clearHelloTimer(client: Client): void {
    if (client.helloTimer) clearTimeout(client.helloTimer)
    client.helloTimer = null
  }

  private send(client: Client, msg: ServerMsg): void {
    this.sendRaw(client, JSON.stringify(msg))
  }

  private sendRaw(client: Client, data: string): void {
    if (client.closed) return
    try {
      client.socket.send(data)
      if (client.room) client.room.sent += 1
    } catch { /* socket gone */ }
  }

  /**
   * Demo rooms only: the server's own numbers to every socket of the room, for the demo page's plate. `sent` counts
   * this message too, once per socket it goes to.
   */
  private sendLive(room: Room): void {
    if (!room.w.demo) return
    const now = this.now()
    room.liveAt = now
    const open = [...room.clients].filter((c) => !c.closed)
    const msg = JSON.stringify({ t: 'live', sockets: open.length, sent: room.sent + open.length, upMs: now - this.bornAt } satisfies ServerMsg)
    for (const c of open) this.sendRaw(c, msg)
  }

  // --- per-room work, one task at a time ---

  // Everything a socket does to a room runs in order through one promise chain per code,
  // because the first hello waits for the store.
  private run(code: string, task: () => void | Promise<void>): Promise<void> {
    const next = (this.queues.get(code) ?? Promise.resolve())
      .then(task)
      .catch((err: unknown) => { console.error(`[hub] task failed in ${code || '(no code)'}`, err) })
    this.queues.set(code, next)
    void next.then(() => { if (this.queues.get(code) === next) this.queues.delete(code) })
    return next
  }

  private async join(client: Client, hello: Hello): Promise<void> {
    let room = this.rooms.get(client.code)
    if (!room) {
      let saved: Snapshot | null
      try {
        saved = client.code ? await loadSnapshot(this.store, client.code, this.now()) : null
      } catch (err) {
        console.error(`[hub] could not load ${client.code}`, err)
        this.kick(client, 1011)
        return
      }
      if (!saved) {
        this.send(client, { t: 'error', reason: 'not_found' })
        this.kick(client, 4004)
        return
      }
      room = this.restore(client.code, saved)
    }
    // A socket that closed while the room loaded joins no one, and replaces no other socket of its device.
    if (client.closed) {
      if (room.clients.size === 0) this.emptied(room)
      return
    }
    for (const other of room.clients) {
      if (other.deviceId !== hello.deviceId) continue
      room.clients.delete(other)
      other.room = null
      this.kick(other, 4001)
    }
    const r = connectDevice(room.w, hello, this.now())
    if (!r.ok) {
      this.send(client, { t: 'error', reason: r.reason })
      this.kick(client, 1008)
      if (room.clients.size === 0) this.emptied(room)
      return
    }
    client.room = room
    client.deviceId = hello.deviceId
    room.clients.add(client)
    if (room.dropTimer) clearTimeout(room.dropTimer)
    room.dropTimer = null
    this.commit(room, r.workshop, r.fx)
    // A screen that joins mid-flight finds the sleigh where the pilot's finger last was, not at the pole.
    const f = room.w.flight
    if (room.lastSteer && f && flightMode(f) === 'santa') this.send(client, { t: 'steer', ...room.lastSteer })
    if (this.roleOf(room, client) === 'board') this.send(client, { t: 'world', world: this.world.view(this.openRooms()) })
  }

  private command(client: Client, cmdId: string, cmd: Command): void {
    const room = client.room
    if (!room || client.deviceId === null) return
    // cmdIds are only unique per device (each client counts its own), so the key carries the device.
    const key = `${client.deviceId}:${cmdId}`
    if (room.cmdIds.includes(key)) {
      this.send(client, { t: 'ack', cmdId })
      return
    }
    let r: Result
    try {
      r = applyCommand(room.w, client.deviceId, cmd, this.now())
    } catch {
      r = { ok: false, reason: 'invalid' }
    }
    if (!r.ok) {
      this.send(client, { t: 'error', cmdId, reason: r.reason })
      return
    }
    room.cmdIds.push(key)
    if (room.cmdIds.length > RECENT_CMDS) room.cmdIds.shift()
    this.send(client, { t: 'ack', cmdId })
    this.commit(room, r.workshop, r.fx)
  }

  /**
   * The pilot's finger, relayed to the room's other sockets as it is: not a change of state, so no version and no
   * save. Dropped silently when the socket is over its allowance, is not the pilot's, the flight is not a started
   * santa flight, or the point is off the map.
   */
  private steer(client: Client, x: number, y: number): void {
    const room = client.room
    const now = this.now()
    if (!room || !client.steers.take(now)) return
    const f = room.w.flight
    if (!f || flightMode(f) !== 'santa' || f.pilot !== client.deviceId || now < f.startsAt || !onMap(x, y)) return
    room.lastSteer = { x, y, at: now }
    room.lastSteerAt = now
    const msg = JSON.stringify({ t: 'steer', x, y, at: now } satisfies ServerMsg)
    for (const c of room.clients) if (c !== client) this.sendRaw(c, msg)
  }

  private leave(client: Client): void {
    const room = client.room
    if (!room || client.deviceId === null) return
    client.room = null
    room.clients.delete(client)
    const next = disconnectDevice(room.w, client.deviceId, this.now())
    if (next !== room.w) this.commit(room, next, [])
    if (room.clients.size === 0) this.emptied(room)
  }

  // --- room state ---

  // A workshop from the store: nobody is connected to this instance yet. The commands it applied come back too.
  private restore(code: string, { workshop: w, cmdIds }: Snapshot): Room {
    const now = this.now()
    const f = w.flight
    const room: Room = {
      code,
      // A device saved online was online up to the restart: a pilot's grace counts from now, not from its connect.
      w: { ...w, devices: w.devices.map((d) => ({ ...d, online: false, lastSeen: d.online ? now : d.lastSeen })) },
      clients: new Set(),
      cmdIds: cmdIds.slice(-RECENT_CMDS),
      dedupeSaved: UNSAVED,
      persistTimer: null,
      unsavedSince: null,
      failures: 0,
      dropTimer: null,
      savedVersion: w.version,
      saving: Promise.resolve(),
      // Where the finger was is lost with the restart. When it last moved is unknown too: the restart counts as the
      // pilot's last activity, so the child gets the full 60 s from now (not the 20 s for never steering). A restart
      // during the countdown is older than the start, so there the 20 s from the start still apply, as without one.
      lastSteer: null,
      lastSteerAt: f && flightMode(f) === 'santa' ? now : null,
      sent: 0,
      liveAt: now,
    }
    this.rooms.set(code, room)
    return room
  }

  private commit(room: Room, workshop: Workshop, fx: Fx[]): void {
    // A steer belongs to its flight: once that flight has landed (or another has begun), it is forgotten.
    if (workshop.flight?.round !== room.w.flight?.round) {
      room.lastSteer = null
      room.lastSteerAt = null
    } else if ((workshop.flight?.pilot ?? null) !== (room.w.flight?.pilot ?? null)) {
      // Another pilot, or none (the autopilot), or the reins taken back: the last finger is no longer where the sleigh
      // is. Its time may stay: after a retake `handoverAt` counts from the retake (`movedAt`), never from older steers.
      room.lastSteer = null
    }
    room.w = workshop
    const state = JSON.stringify({ t: 'state', now: this.now(), workshop } satisfies ServerMsg)
    for (const c of room.clients) this.sendRaw(c, state)
    if (fx.length > 0) {
      const msg = JSON.stringify({ t: 'fx', fx } satisfies ServerMsg)
      for (const c of room.clients) this.sendRaw(c, msg)
    }
    this.sendLive(room)
    for (const f of fx) {
      if (f.kind === 'inSleigh') this.world.addPacked(1)
      else if (f.kind === 'takeoff') this.world.recordTakeoff({ country: workshop.country, showOnMap: workshop.settings.showOnMap })
    }
    this.schedulePersist(room)
  }

  private roleOf(room: Room, client: Client): Role | null {
    return room.w.devices.find((d) => d.id === client.deviceId)?.role ?? null
  }

  private broadcastWorld(): void {
    let msg: string | null = null
    for (const room of this.rooms.values()) {
      for (const c of room.clients) {
        if (c.closed || this.roleOf(room, c) !== 'board') continue
        msg ??= JSON.stringify({ t: 'world', world: this.world.view(this.openRooms()) } satisfies ServerMsg)
        this.sendRaw(c, msg)
      }
    }
  }

  /**
   * Saves 2 s after the last change, but never later than 10 s after the first unsaved one, so taps that go on and
   * on still get saved. While a save is failing, its retry is the next save: a change does not bring it closer.
   */
  private schedulePersist(room: Room): void {
    if (room.failures > 0 && room.persistTimer) return
    const now = this.now()
    room.unsavedSince ??= now
    const wait = Math.max(0, Math.min(PERSIST_DEBOUNCE_MS, room.unsavedSince + PERSIST_MAX_WAIT_MS - now))
    this.persistIn(room, wait)
  }

  private persistIn(room: Room, ms: number): void {
    if (room.persistTimer) clearTimeout(room.persistTimer)
    room.persistTimer = setTimeout(() => {
      room.persistTimer = null
      void this.persist(room)
    }, ms)
  }

  // Saves the current state unless that version is already saved. Resolves false if the write failed; it is then
  // tried again after 2 s, 5 s, then every 10 s, until a save gets through (closeAll saves once, with no retry).
  private persist(room: Room): Promise<boolean> {
    if (room.persistTimer) clearTimeout(room.persistTimer)
    room.persistTimer = null
    room.unsavedSince = null
    // Taken together: every command remembered here is one whose change is in this state.
    const w = room.w
    const cmdIds = [...room.cmdIds]
    const job = room.saving.then(async () => {
      if (w.version <= room.savedVersion) return true
      try {
        await this.store.put(w)
        room.savedVersion = w.version
        room.failures = 0
      } catch (err) {
        console.error(`[hub] could not save ${room.code}`, err)
        room.failures += 1
        if (this.closing === null) this.persistIn(room, PERSIST_RETRY_MS[Math.min(room.failures, PERSIST_RETRY_MS.length) - 1])
        return false
      }
      // The commands only after their state: the saved list may lag the saved workshop (a resend is then applied
      // again), never lead it (a resend acked without its change). A failed write just forgets.
      const newest = cmdIds.at(-1) ?? null
      if (newest !== room.dedupeSaved) {
        try {
          await this.store.putDedupe(room.code, { createdAt: w.createdAt, version: w.version, cmdIds })
          room.dedupeSaved = newest
        } catch (err) {
          console.error(`[hub] could not save the remembered commands of ${room.code}`, err)
        }
      }
      return true
    })
    room.saving = job.then(() => undefined)
    return job
  }

  private emptied(room: Room): void {
    void this.persist(room)
    this.dropLater(room)
  }

  // A room nobody is in leaves memory after 60 s, but only once it is saved; until then its retries go on, and the
  // drop is tried again 60 s later.
  private dropLater(room: Room): void {
    if (room.dropTimer) return
    room.dropTimer = setTimeout(() => {
      room.dropTimer = null
      void this.run(room.code, async () => {
        if (room.clients.size > 0 || this.rooms.get(room.code) !== room) return
        if (await this.persist(room)) this.rooms.delete(room.code)
        else this.dropLater(room)
      })
    }, DROP_EMPTY_MS)
  }
}
