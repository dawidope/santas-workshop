import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createWorkshop } from '../shared/reducer.ts'
import { DEMO_TTL_MS } from '../shared/rules.ts'
import { createApp, isLoopback } from './app.ts'
import type { SocketLike } from './hub.ts'
import { MemoryStore } from './store.ts'

let store: MemoryStore
let now: number
let ip: string
let attached: { code: string; socket: SocketLike }[]
let upgrades: number
let rooms: Set<string>
let app: ReturnType<typeof createApp>
let geo: { country: string | null; lat: number | null; lon: number | null }
const fakeSocket = {} as SocketLike

beforeEach(() => {
  store = new MemoryStore()
  now = 1_000_000
  ip = '1.1.1.1'
  attached = []
  upgrades = 0
  rooms = new Set()
  geo = { country: 'PL', lat: 52.4, lon: 16.9 }
  app = makeApp(false)
})

/** The app as deployed (`exemptLoopback` off), or as `netlify dev` runs it (on). */
function makeApp(exemptLoopback: boolean, random?: () => number) {
  let i = 0
  return createApp({
    exemptLoopback,
    store, now: () => now,
    random: random ?? (() => { i += 1; return ((i * 0.137) % 1) }),
    ip: () => ip,
    geo: () => geo,
    upgrade: () => { upgrades += 1; return { socket: fakeSocket, response: new Response('upgraded', { status: 200 }) } },
    attach: (code, socket) => { attached.push({ code, socket }) },
    hasRoom: (code) => rooms.has(code),
  })
}

const post = (path: string) => app.request(path, { method: 'POST' })
const ws = (path: string) => app.request(path, { headers: { Upgrade: 'websocket' } })

describe('app', () => {
  it('creates a workshop with country and a 5° home spot', async () => {
    const res = await post('/api/workshops')
    expect(res.status).toBe(201)
    const { code } = await res.json() as { code: string }
    expect(code).toMatch(/^[A-Z]{3,6}-[2-9]{3}$/)
    expect(await store.get(code)).toMatchObject({ demo: false, country: 'PL', homeSpot: { lat: 50, lon: 15 } })
  })
  it('treats a home spot of exactly 0/0 as unknown', async () => {
    geo = { country: 'PL', lat: 0, lon: 0 }
    const { code } = await (await post('/api/workshops')).json() as { code: string }
    expect(await store.get(code)).toMatchObject({ country: 'PL', homeSpot: null })
  })
  it('treats a NaN or infinite latitude or longitude as unknown', async () => {
    for (const [lat, lon] of [[NaN, 16.9], [52.4, NaN], [Infinity, 16.9], [52.4, -Infinity]]) {
      geo = { country: 'PL', lat, lon }
      const { code } = await (await post('/api/workshops')).json() as { code: string }
      expect(await store.get(code), `${lat}/${lon}`).toMatchObject({ country: 'PL', homeSpot: null })
    }
  })
  it('two creates at once never share a code: the one that writes second takes the next free code', async () => {
    // The first two codes drawn (one for each request) are the same, PINE-222; after that, GLOW-666.
    let calls = 0
    app = makeApp(false, () => (++calls <= 8 ? 0 : 0.5))
    // Both requests find PINE-222 free before either has written it.
    const get = store.get.bind(store)
    let arrived = 0
    let release!: () => void
    const both = new Promise<void>((r) => { release = r })
    vi.spyOn(store, 'get').mockImplementation(async (code) => {
      const w = await get(code)
      if (++arrived === 2) release()
      if (arrived <= 2) await both
      return w
    })
    const [a, b] = await Promise.all([post('/api/workshops'), post('/api/demo')])
    expect([a.status, b.status]).toEqual([201, 201])
    const codes = [(await a.json() as { code: string }).code, (await b.json() as { code: string }).code]
    expect(codes.sort()).toEqual(['GLOW-666', 'PINE-222'])
    expect(await store.get('PINE-222')).not.toBeNull()
    expect(await store.get('GLOW-666')).not.toBeNull()
    expect([(await store.get('PINE-222'))!.demo, (await store.get('GLOW-666'))!.demo].sort()).toEqual([false, true])
  })
  it('creates a workshop under a code whose old workshop has expired', async () => {
    app = makeApp(false, () => 0)
    await store.put(createWorkshop({ code: 'PINE-222', demo: true, country: null, homeSpot: null, now: now - DEMO_TTL_MS - 1 }))
    const res = await post('/api/workshops')
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ code: 'PINE-222' })
    expect(await store.get('PINE-222')).toMatchObject({ demo: false, createdAt: now })
  })
  it('creates a demo workshop with many world letters', async () => {
    const res = await post('/api/demo')
    expect(res.status).toBe(201)
    const { code } = await res.json() as { code: string }
    const w = await store.get(code)
    expect(w).toMatchObject({ demo: true, settings: { worldLetters: 'many', sleighSize: 3 } })
    expect(w?.people[0].name).toBe('You')
  })
  it('looks up three-digit codes, and two-digit ones from before', async () => {
    await store.put(createWorkshop({ code: 'PINE-427', demo: false, country: null, homeSpot: null, now }))
    await store.put(createWorkshop({ code: 'STAR-42', demo: false, country: null, homeSpot: null, now }))
    expect(await (await app.request('/api/workshops/' + encodeURIComponent('pine 427'))).json()).toEqual({ code: 'PINE-427', demo: false })
    expect(await (await app.request('/api/workshops/star42')).json()).toEqual({ code: 'STAR-42', demo: false })
    expect((await ws('/ws/PINE-427')).status).toBe(200)
  })
  it('looks up codes case-insensitively and returns 404 for unknown', async () => {
    await store.put(createWorkshop({ code: 'PINE-42', demo: false, country: null, homeSpot: null, now }))
    const ok = await app.request('/api/workshops/' + encodeURIComponent('pine 42'))
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ code: 'PINE-42', demo: false })
    const miss = await app.request('/api/workshops/STAR-22')
    expect(miss.status).toBe(404)
    expect(await miss.json()).toEqual({ error: 'not_found' })
    const bad = await app.request('/api/workshops/junk')
    expect(bad.status).toBe(400)
    expect(await bad.json()).toEqual({ error: 'bad_code' })
  })
  it('returns 404 for an expired demo', async () => {
    await store.put(createWorkshop({ code: 'PINE-42', demo: true, country: null, homeSpot: null, now }))
    now += DEMO_TTL_MS + 1
    expect((await app.request('/api/workshops/PINE-42')).status).toBe(404)
    expect(await store.get('PINE-42')).toBeNull()
  })
  it('limits creation to 20 per hour per IP', async () => {
    for (let i = 0; i < 10; i++) expect((await post('/api/workshops')).status).toBe(201)
    for (let i = 0; i < 10; i++) expect((await post('/api/demo')).status).toBe(201)
    const res = await post('/api/workshops')
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'rate' })
    ip = '2.2.2.2'
    expect((await post('/api/workshops')).status).toBe(201)
    ip = '1.1.1.1'
    now += 3_600_001
    expect((await post('/api/workshops')).status).toBe(201)
  })
  it('limits unknown-code lookups to 30 per 10 minutes per IP', async () => {
    await store.put(createWorkshop({ code: 'PINE-42', demo: false, country: null, homeSpot: null, now }))
    for (let i = 0; i < 30; i++) expect((await app.request('/api/workshops/STAR-22')).status).toBe(404)
    const res = await app.request('/api/workshops/STAR-22')
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'rate' })
    expect((await app.request('/api/workshops/PINE-42')).status).toBe(200)
    now += 600_001
    expect((await app.request('/api/workshops/STAR-22')).status).toBe(404)
  })
  it('rejects /ws without upgrade with 426 and attaches upgraded sockets for known codes', async () => {
    await store.put(createWorkshop({ code: 'PINE-42', demo: false, country: null, homeSpot: null, now }))
    expect((await app.request('/ws/PINE-42')).status).toBe(426)
    const res = await app.request('/ws/pine%2042', { headers: { Upgrade: 'WebSocket' } })
    expect(res.status).toBe(200)
    expect(attached).toEqual([{ code: 'PINE-42', socket: fakeSocket }])
    // A room the hub already holds needs no store read.
    rooms.add('STAR-22')
    const get = vi.spyOn(store, 'get')
    expect((await ws('/ws/STAR-22')).status).toBe(200)
    expect(get).not.toHaveBeenCalled()
    expect(attached[1].code).toBe('STAR-22')
  })
  it('answers /ws for an unknown, malformed or expired code with 404 and no upgrade', async () => {
    await store.put(createWorkshop({ code: 'PINE-42', demo: true, country: null, homeSpot: null, now: now - DEMO_TTL_MS - 1 }))
    for (const path of ['/ws/MINT-77', '/ws/junk', '/ws/PINE-42']) {
      const res = await ws(path)
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'not_found' })
    }
    expect(upgrades).toBe(0)
    expect(attached).toEqual([])
  })
  it('counts /ws misses against the same per-IP lookup limit: the 31st miss is 429', async () => {
    await store.put(createWorkshop({ code: 'PINE-42', demo: false, country: null, homeSpot: null, now }))
    for (let i = 0; i < 20; i++) expect((await ws('/ws/MINT-77')).status).toBe(404)
    for (let i = 0; i < 10; i++) expect((await app.request('/api/workshops/MINT-77')).status).toBe(404)
    const res = await ws('/ws/STAR-22')
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'rate' })
    expect(upgrades).toBe(0)
    expect((await ws('/ws/PINE-42')).status).toBe(200)
    ip = '2.2.2.2'
    expect((await ws('/ws/STAR-22')).status).toBe(404)
  })
  it('does not limit a loopback client in local dev', async () => {
    app = makeApp(true)
    for (const local of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
      expect(isLoopback(local), local).toBe(true)
      ip = local
      for (let i = 0; i < 35; i++) expect((await app.request('/api/workshops/STAR-22')).status).toBe(404)
      for (let i = 0; i < 35; i++) expect((await ws('/ws/MINT-77')).status).toBe(404)
    }
    for (let i = 0; i < 21; i++) expect((await post(i % 2 ? '/api/demo' : '/api/workshops')).status).toBe(201)
  })
  it('limits a loopback client like any other when not in local dev (the default)', async () => {
    for (const local of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
      ip = local
      for (let i = 0; i < 30; i++) expect((await app.request('/api/workshops/STAR-22')).status).toBe(404)
      expect((await app.request('/api/workshops/STAR-22')).status, local).toBe(429)
      expect((await ws('/ws/MINT-77')).status, local).toBe(429)
    }
    ip = '127.0.0.1'
    for (let i = 0; i < 20; i++) expect((await post('/api/workshops')).status).toBe(201)
    expect((await post('/api/workshops')).status).toBe(429)
  })
  it('still limits a client whose address is unknown, or merely looks local', async () => {
    for (const other of ['unknown', '', 'localhost', '127.0.0.2', '10.0.0.1', '192.168.1.5']) expect(isLoopback(other), other).toBe(false)
    app = makeApp(true)
    ip = 'unknown'
    for (let i = 0; i < 20; i++) expect((await post('/api/workshops')).status).toBe(201)
    expect((await post('/api/workshops')).status).toBe(429)
    for (let i = 0; i < 30; i++) expect((await app.request('/api/workshops/STAR-22')).status).toBe(404)
    expect((await app.request('/api/workshops/STAR-22')).status).toBe(429)
  })
  it('reports health', async () => {
    const res = await app.request('/api/health')
    expect(await res.json()).toEqual({ ok: true, blobs: true })
  })
  it('reports health with blobs: false when the store cannot be reached', async () => {
    store.ping = async () => { throw new Error('blobs down') }
    const res = await app.request('/api/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, blobs: false })
  })
})
