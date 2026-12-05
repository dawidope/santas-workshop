import { beforeEach, describe, expect, it } from 'vitest'
import { createWorkshop } from '../shared/reducer.ts'
import { DEMO_TTL_MS } from '../shared/rules.ts'
import { createApp } from './app.ts'
import type { SocketLike } from './hub.ts'
import { MemoryStore } from './store.ts'

let store: MemoryStore
let now: number
let ip: string
let attached: { code: string; socket: SocketLike }[]
let app: ReturnType<typeof createApp>
const fakeSocket = {} as SocketLike

beforeEach(() => {
  store = new MemoryStore()
  now = 1_000_000
  ip = '1.1.1.1'
  attached = []
  let i = 0
  app = createApp({
    store, now: () => now,
    random: () => { i += 1; return ((i * 0.137) % 1) },
    ip: () => ip,
    geo: () => ({ country: 'PL', lat: 52.4, lon: 16.9 }),
    upgrade: () => ({ socket: fakeSocket, response: new Response('upgraded', { status: 200 }) }),
    attach: (code, socket) => { attached.push({ code, socket }) },
  })
})

const post = (path: string) => app.request(path, { method: 'POST' })

describe('app', () => {
  it('creates a workshop with country and a 5° home spot', async () => {
    const res = await post('/api/workshops')
    expect(res.status).toBe(201)
    const { code } = await res.json() as { code: string }
    expect(code).toMatch(/^[A-Z]{3,6}-[2-9]{2}$/)
    expect(await store.get(code)).toMatchObject({ demo: false, country: 'PL', homeSpot: { lat: 50, lon: 15 } })
  })
  it('creates a demo workshop with many world letters', async () => {
    const res = await post('/api/demo')
    expect(res.status).toBe(201)
    const { code } = await res.json() as { code: string }
    const w = await store.get(code)
    expect(w).toMatchObject({ demo: true, settings: { worldLetters: 'many', sleighSize: 3 } })
    expect(w?.people[0].name).toBe('You')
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
  it('rejects /ws without upgrade with 426 and attaches upgraded sockets', async () => {
    expect((await app.request('/ws/PINE-42')).status).toBe(426)
    const res = await app.request('/ws/pine%2042', { headers: { Upgrade: 'WebSocket' } })
    expect(res.status).toBe(200)
    expect(attached).toEqual([{ code: 'PINE-42', socket: fakeSocket }])
    await app.request('/ws/junk', { headers: { upgrade: 'websocket' } })
    expect(attached[1].code).toBe('')
  })
  it('reports health', async () => {
    const res = await app.request('/api/health')
    expect(await res.json()).toEqual({ ok: true, blobs: true })
  })
})
