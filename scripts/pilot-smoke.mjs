// End-to-end smoke test of a flight the santa steers, over HTTP and WebSockets (Node 24: global fetch and WebSocket).
//
//   node scripts/pilot-smoke.mjs                            BASE defaults to http://localhost:8893
//   BASE=http://localhost:5174 node scripts/pilot-smoke.mjs  through the Vite proxy
//
// A new workshop with three devices: santa, elf and board. The elf writes and packs a letter, sets the sleigh to 2
// and takes off; the santa, the only one online, is the pilot. It steers ten times (the board must see at least 8),
// drops every gift, and the board sees the landing.
//
// Progress goes to stderr; stdout gets only `PILOT SMOKE PASSED`. Any failure exits 1.

const BASE = (process.env.BASE ?? 'http://localhost:8893').replace(/\/+$/, '')
const rnd = Math.random().toString(36).slice(2, 8)
const SANTA = `pilot-santa-${rnd}`
const ELF = `pilot-elf-${rnd}`
const BOARD = `pilot-board-${rnd}`
const PERSON = 'p_pilot1'
const STEERS = 10
const STEER_EVERY_MS = 100 // as often as the santa's phone sends them
const WAIT_MS = 8000
const started = Date.now()

const log = (msg) => process.stderr.write(`[pilot +${((Date.now() - started) / 1000).toFixed(1)}s] ${msg}\n`)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

class SmokeError extends Error {}
function check(ok, what) {
  if (!ok) throw new SmokeError(what)
}

async function http(path, init) {
  let res
  try {
    res = await fetch(BASE + path, init)
  } catch (err) {
    throw new SmokeError(`${init?.method ?? 'GET'} ${path}: cannot reach ${BASE} (${err.cause?.code ?? err.message})`)
  }
  const text = await res.text()
  let body = null
  try { body = JSON.parse(text) } catch { /* not JSON */ }
  return { status: res.status, body, text }
}

// One device on one WebSocket, as in scripts/smoke.mjs. Every server message goes into `log`; waits scan it.
class Device {
  constructor(deviceId, code) {
    this.deviceId = deviceId
    this.log = []
    this.waiters = new Set()
    this.closedWith = null
    this.offset = 0 // server clock minus local clock, from the last state
    this.n = 0
    this.ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/${encodeURIComponent(code)}`)
    this.ws.addEventListener('message', (e) => {
      let msg
      try { msg = JSON.parse(String(e.data)) } catch { msg = { t: 'garbage', data: String(e.data).slice(0, 80) } }
      if (msg.t === 'state') this.offset = msg.now - Date.now()
      this.log.push(msg)
      for (const w of this.waiters) w()
    })
    this.ws.addEventListener('close', (e) => {
      this.closedWith = e.code
      for (const w of this.waiters) w()
    })
  }

  // Resolves with the first message at index >= from that matches. Rejects on close, a stray error or timeout.
  waitFor(from, match, what, ms = WAIT_MS) {
    return new Promise((resolve, reject) => {
      const finish = (fn, value) => { clearTimeout(timer); this.waiters.delete(scan); fn(value) }
      const scan = () => {
        for (let i = from; i < this.log.length; i++) {
          const m = this.log[i]
          if (match(m)) return finish(resolve, { msg: m, index: i })
          if (m.t === 'garbage') return finish(reject, new SmokeError(`${this.deviceId}: non-JSON message ${m.data}`))
          if (m.t === 'error' && m.cmdId === undefined) {
            return finish(reject, new SmokeError(`${this.deviceId}: server error ${m.reason} while waiting for ${what}`))
          }
        }
        if (this.closedWith !== null) {
          finish(reject, new SmokeError(`${this.deviceId}: socket closed (${this.closedWith}) while waiting for ${what}`))
        }
      }
      const timer = setTimeout(() => finish(reject, new SmokeError(`${this.deviceId}: no ${what} within ${ms} ms`)), ms)
      this.waiters.add(scan)
      scan()
    })
  }

  async hello(role) {
    if (this.ws.readyState !== WebSocket.OPEN) {
      await new Promise((resolve, reject) => {
        this.ws.addEventListener('open', resolve, { once: true })
        this.ws.addEventListener('error', () => reject(new SmokeError(`${this.deviceId}: WebSocket to ${this.ws.url} failed`)), { once: true })
      })
    }
    const from = this.log.length
    this.ws.send(JSON.stringify({ t: 'hello', deviceId: this.deviceId, role, personId: null }))
    const { msg } = await this.waitFor(from, (m) => m.t === 'state', 'state after hello')
    return msg.workshop
  }

  // Sends a command, waits for its ack (an error fails) and for the state that follows it.
  async cmd(cmd) {
    const cmdId = `${this.deviceId}-${++this.n}`
    const from = this.log.length
    this.ws.send(JSON.stringify({ t: 'cmd', cmdId, cmd }))
    const { msg, index } = await this.waitFor(from, (m) => (m.t === 'ack' || m.t === 'error') && m.cmdId === cmdId, `ack for ${cmd.type}`)
    if (msg.t === 'error') throw new SmokeError(`${this.deviceId}: ${cmd.type} rejected with ${msg.reason}`)
    const next = await this.waitFor(index + 1, (m) => m.t === 'state', `state after ${cmd.type}`)
    return next.msg.workshop
  }

  // Fire and forget, like the phone: no cmdId, no ack.
  steer(x, y) {
    this.ws.send(JSON.stringify({ t: 'steer', x, y }))
  }

  serverNow() {
    return Date.now() + this.offset
  }

  close() {
    if (this.closedWith !== null) return Promise.resolve()
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, 2000)
      this.ws.addEventListener('close', () => { clearTimeout(timer); resolve() }, { once: true })
      this.ws.close(1000)
    })
  }
}

const devices = []

async function main() {
  // 1. A workshop
  const made = await http('/api/workshops', { method: 'POST' })
  check(made.status === 201 && typeof made.body?.code === 'string', `POST /api/workshops → ${made.status} ${made.text.slice(0, 120)}`)
  const code = made.body.code
  log(`created workshop ${code} at ${BASE}`)

  // 2. Three devices
  const santa = new Device(SANTA, code)
  const elf = new Device(ELF, code)
  const board = new Device(BOARD, code)
  devices.push(santa, elf, board)
  await santa.hello('santa')
  await elf.hello('elf')
  await board.hello('board')
  log('santa, elf and board joined')

  // 3. The elf writes and packs a letter, sets the sleigh to 2 and takes off
  await elf.cmd({ type: 'addPerson', person: { id: PERSON, name: 'Pilot', avatar: 'fox' } })
  let w = await elf.cmd({ type: 'sendLetter', personId: PERSON, toys: ['car', 'ball'] })
  const id = w.letters.find((l) => l.from.kind === 'person' && l.from.personId === PERSON)?.id
  check(id, 'the new letter is not in the workshop')
  w = await elf.cmd({ type: 'updateSettings', patch: { worldLetters: 'off', sleighSize: 2 } })
  check(w.settings.sleighSize === 2, `sleigh size not applied: ${JSON.stringify(w.settings)}`)
  await elf.cmd({ type: 'openLetter', letterId: id })
  await elf.cmd({ type: 'togglePacked', letterId: id, index: 0 })
  await elf.cmd({ type: 'togglePacked', letterId: id, index: 1 })
  await elf.cmd({ type: 'markReady', letterId: id })
  w = await elf.cmd({ type: 'takeOff' })
  log(`${id} packed and in the sleigh; take off`)

  // 4. The santa online is the pilot
  const flight = w.flight
  check(flight !== null, 'takeOff should start a flight')
  check(flight.mode === 'santa', `the flight should be santa's, is ${flight.mode}`)
  check(flight.pilot === SANTA, `the pilot should be ${SANTA}, is ${flight.pilot}`)
  log(`santa flight to ${flight.stops.join(', ')}, pilot ${flight.pilot}`)

  // 5. After the countdown the santa steers ten times; the board sees them, the santa gets none back
  const countdown = flight.startsAt - santa.serverNow()
  log(`countdown: ${(countdown / 1000).toFixed(1)} s`)
  await sleep(Math.max(0, countdown) + 200)
  const b0 = board.log.length
  const s0 = santa.log.length
  for (let i = 0; i < STEERS; i++) {
    santa.steer(600 + i * 20, 40 + i * 25)
    await sleep(STEER_EVERY_MS)
  }
  await sleep(500)
  const seen = board.log.slice(b0).filter((m) => m.t === 'steer')
  log(`board saw ${seen.length} of ${STEERS} steers`)
  check(seen.length >= STEERS - 2, `the board should see at least ${STEERS - 2} steers, saw ${seen.length}`)
  check(seen.every((m) => typeof m.at === 'number' && m.at >= flight.startsAt), `steers without a server time: ${JSON.stringify(seen[0])}`)
  check(!santa.log.slice(s0).some((m) => m.t === 'steer'), 'the santa should not get its own steers back')
  check(board.log.slice(b0).every((m) => m.t !== 'state'), 'a steer should not change the state')

  // 6. A gift for every stop
  for (let i = 0; i < flight.stops.length; i++) {
    const from = board.log.length
    w = await santa.cmd({ type: 'dropGift', index: i })
    check(w.flight?.reached === i + 1, `after drop ${i} reached should be ${i + 1}, is ${w.flight?.reached}`)
    await board.waitFor(from, (m) => m.t === 'fx' && m.fx.some((f) => f.kind === 'dropped'), `dropped fx for stop ${i}`)
    log(`dropped the gift at ${flight.stops[i]}`)
  }

  // 7. The landing
  const { index } = await board.waitFor(board.log.length, (m) => m.t === 'fx' && m.fx.some((f) => f.kind === 'landed'), 'landing')
  const landed = board.log.slice(0, index).findLast((m) => m.t === 'state')
  check(landed?.workshop.flight === null, 'the state before the landing fx should have no flight')
  log('landed')

  await Promise.all(devices.map((d) => d.close()))
  log(`done in ${((Date.now() - started) / 1000).toFixed(1)} s`)
  process.stdout.write('PILOT SMOKE PASSED\n')
}

// Exit by letting the event loop drain (process.exitCode), not process.exit(): on Windows, process.exit()
// while fetch and WebSocket handles are still closing can abort Node with a libuv assertion (exit 127).
const overall = setTimeout(() => {
  process.stderr.write('PILOT SMOKE FAILED: gave up after 60 s\n')
  process.exit(1)
}, 60_000)
overall.unref()

main().then(
  () => { process.exitCode = 0 },
  async (err) => {
    process.stderr.write(`PILOT SMOKE FAILED: ${err instanceof SmokeError ? err.message : err.stack ?? err}\n`)
    process.exitCode = 1
    await Promise.all(devices.map((d) => d.close()))
  },
)
