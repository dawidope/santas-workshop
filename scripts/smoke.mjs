// End-to-end smoke test: one full round over HTTP and WebSockets (Node 24: global fetch and WebSocket).
//
//   node scripts/smoke.mjs                      BASE defaults to http://localhost:8893
//   BASE=http://localhost:5174 node scripts/smoke.mjs   through the Vite proxy
//   CODE=PINE-427                               use an existing workshop instead of creating one
//   STOP_AT=sent|packing|inSleigh|flown         stop after that step, close the sockets and print one JSON line
//                                               {"code":"…","letters":"<deviceId>","elf":"<deviceId>"}
//
// Progress goes to stderr; stdout gets only `SMOKE PASSED` or the STOP_AT JSON line. Any failure exits 1.

const BASE = (process.env.BASE ?? 'http://localhost:8893').replace(/\/+$/, '')
const STOP_AT = process.env.STOP_AT || null
const STOPS = ['sent', 'packing', 'inSleigh', 'flown']
const rnd = Math.random().toString(36).slice(2, 8)
const LETTERS = `smoke-letters-${rnd}`
const ELF = `smoke-elf-${rnd}`
const PERSON = 'p_smoke1'
const WAIT_MS = 8000
const started = Date.now()

const log = (msg) => process.stderr.write(`[smoke +${((Date.now() - started) / 1000).toFixed(1)}s] ${msg}\n`)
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

// One device on one WebSocket. Every server message goes into `log`; waits scan it from an index.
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

  lastState() {
    for (let i = this.log.length - 1; i >= 0; i--) if (this.log[i].t === 'state') return this.log[i].workshop
    return null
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
  check(!STOP_AT || STOPS.includes(STOP_AT), `STOP_AT must be one of ${STOPS.join(', ')}`)
  let code = null

  const stop = async (step) => {
    if (STOP_AT !== step) return false
    await Promise.all(devices.map((d) => d.close()))
    process.stdout.write(JSON.stringify({ code, letters: LETTERS, elf: ELF }) + '\n')
    return true
  }
  const letterIn = (w, id, status) => {
    const l = w.letters.find((x) => x.id === id)
    check(l, `letter ${id} is missing from the workshop`)
    check(l.status === status, `letter ${id} should be ${status}, is ${l.status}`)
    log(`  ${id}: ${status}`)
    return l
  }

  // 1. Health and a workshop
  const health = await http('/api/health')
  check(health.status === 200 && health.body?.ok === true, `GET /api/health → ${health.status} ${health.text.slice(0, 120)}`)
  check(health.body.blobs === true, `GET /api/health: Blobs round trip failed (${health.text})`)
  log(`health ok, blobs ok at ${BASE}`)
  if (process.env.CODE) {
    const found = await http(`/api/workshops/${encodeURIComponent(process.env.CODE)}`)
    check(found.status === 200, `GET /api/workshops/${process.env.CODE} → ${found.status} ${found.text.slice(0, 120)}`)
    code = found.body.code
    log(`using workshop ${code}`)
  } else {
    const made = await http('/api/workshops', { method: 'POST' })
    check(made.status === 201 && typeof made.body?.code === 'string', `POST /api/workshops → ${made.status} ${made.text.slice(0, 120)}`)
    code = made.body.code
    log(`created workshop ${code}`)
  }

  // 2. Socket A (letters): a person writes a letter
  const kid = new Device(LETTERS, code)
  devices.push(kid)
  let w = await kid.hello('letters')
  log(`${LETTERS} joined (version ${w.version})`)
  w = w.people.some((p) => p.id === PERSON)
    ? await kid.cmd({ type: 'selectPerson', personId: PERSON })
    : await kid.cmd({ type: 'addPerson', person: { id: PERSON, name: 'Smoke', avatar: 'fox' } })
  check(w.devices.find((d) => d.id === LETTERS)?.personId === PERSON, `${LETTERS} should be ${PERSON}`)
  const before = new Set(w.letters.map((l) => l.id))
  w = await kid.cmd({ type: 'sendLetter', personId: PERSON, toys: ['car', 'ball'] })
  const sent = w.letters.find((l) => !before.has(l.id) && l.from.kind === 'person' && l.from.personId === PERSON)
  check(sent, 'the new letter is not in the workshop')
  const id = sent.id
  letterIn(w, id, 'written')
  if (await stop('sent')) return

  // 3. Socket B (elf): pack it, load the sleigh, take off
  const elf = new Device(ELF, code)
  devices.push(elf)
  w = await elf.hello('elf')
  log(`${ELF} joined`)
  w = await elf.cmd({ type: 'updateSettings', patch: { worldLetters: 'off', sleighSize: 2 } })
  check(w.settings.worldLetters === 'off' && w.settings.sleighSize === 2, `settings not applied: ${JSON.stringify(w.settings)}`)
  w = await elf.cmd({ type: 'openLetter', letterId: id })
  check(letterIn(w, id, 'packing').elfDeviceId === ELF, `${ELF} should hold ${id}`)
  w = await elf.cmd({ type: 'togglePacked', letterId: id, index: 0 })
  check(letterIn(w, id, 'packing').items[0].packed === true, 'first toy should be packed')
  if (await stop('packing')) return
  w = await elf.cmd({ type: 'togglePacked', letterId: id, index: 1 })
  letterIn(w, id, 'ready')
  w = await elf.cmd({ type: 'markReady', letterId: id })
  letterIn(w, id, 'in_sleigh')
  if (await stop('inSleigh')) return
  w = await elf.cmd({ type: 'takeOff' })
  letterIn(w, id, 'flown')
  check(w.flight !== null, 'takeOff should start a flight')

  // 4. Wait for the landing on the server clock, then deliver and thank
  const { endsAt } = w.flight
  const waitMs = endsAt + 1000 - (Date.now() + elf.offset)
  log(`flight to ${w.flight.stops.join(', ')} lands in ${(waitMs / 1000).toFixed(1)} s`)
  await sleep(Math.max(0, waitMs))
  if (elf.lastState().flight !== null) {
    await elf.waitFor(elf.log.length, (m) => m.t === 'state' && m.workshop.flight === null, 'landing', 3000)
  }
  w = elf.lastState()
  check(w.flight === null, 'the sleigh should have landed')
  letterIn(w, id, 'flown')
  if (await stop('flown')) return
  w = await elf.cmd({ type: 'deliver', letterId: id })
  const delivered = letterIn(w, id, 'delivered')
  w = await kid.cmd({ type: 'thank', letterId: id, cookies: delivered.items.length, carrots: delivered.reindeer })
  const thanked = letterIn(w, id, 'thanked')
  check(thanked.thanks?.cookies === 2 && thanked.thanks?.carrots === delivered.reindeer, `thanks recorded wrong: ${JSON.stringify(thanked.thanks)}`)

  await Promise.all(devices.map((d) => d.close()))
  log(`done in ${((Date.now() - started) / 1000).toFixed(1)} s`)
  process.stdout.write('SMOKE PASSED\n')
}

// Exit by letting the event loop drain (process.exitCode), not process.exit(): on Windows, process.exit()
// while fetch and WebSocket handles are still closing can abort Node with a libuv assertion (exit 127).
const overall = setTimeout(() => {
  process.stderr.write('SMOKE FAILED: gave up after 60 s\n')
  process.exit(1)
}, 60_000)
overall.unref()

main().then(
  () => { process.exitCode = 0 },
  async (err) => {
    process.stderr.write(`SMOKE FAILED: ${err instanceof SmokeError ? err.message : err.stack ?? err}\n`)
    process.exitCode = 1
    await Promise.all(devices.map((d) => d.close()))
  },
)
