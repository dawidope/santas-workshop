import { getContext, onShutdown, onStart, upgradeWebSocket } from '@netlify/server'
import type { Config } from '@netlify/server'
import { createApp } from '../../server/app.ts'
import { Hub } from '../../server/hub.ts'
import type { SocketLike } from '../../server/hub.ts'
import { BlobsStore } from '../../server/store.ts'
import { startSweeping, sweep } from '../../server/sweep.ts'
import { World } from '../../server/world.ts'

const now = () => Date.now()
const random = () => Math.random()
const store = new BlobsStore()
const world = new World({ store, now })
const hub = new Hub({ store, world, random, now })
let stopSweeping: (() => void) | null = null

onStart(async () => {
  // A Blobs hiccup must not stop the instance from starting; the counter then starts from 0.
  try {
    await world.load()
  } catch (err) {
    console.error('[world] could not load the packed counter', err)
  }
  hub.start()
  // Expired workshops (children's names) are deleted now and every 6 hours, not only when someone looks one up.
  // The first sweep runs beside the traffic, not before it: the instance does not wait for it. Errors are logged.
  try {
    stopSweeping = startSweeping(() => sweep(store, now(), (code) => hub.hasRoom(code)))
  } catch (err) {
    console.error('[sweep] could not start sweeping', err)
  }
})
onShutdown(() => {
  stopSweeping?.()
  return hub.closeAll(1012)
})

const app = createApp({
  store,
  now,
  random,
  ip: (req) => {
    try {
      const ip = getContext().ip
      if (ip) return ip
    } catch { /* outside a request */ }
    return req.headers.get('x-nf-client-connection-ip') ?? 'unknown'
  },
  geo: () => {
    try {
      const geo = getContext().geo
      return { country: geo?.country?.code ?? null, lat: geo?.latitude ?? null, lon: geo?.longitude ?? null }
    } catch {
      return { country: null, lat: null, lon: null }
    }
  },
  upgrade: (req) => {
    const { socket, response } = upgradeWebSocket(req, { idleTimeout: 30 })
    socket.binaryType = 'arraybuffer' // binary frames arrive as ArrayBuffer (decoded as UTF-8), not Blob
    // A browser-style WebSocket: its events carry `data` and fire 'close', but EventTarget's typing is wider.
    return { socket: socket as unknown as SocketLike, response }
  },
  attach: (code, socket) => hub.attach(code, socket),
  hasRoom: (code) => hub.hasRoom(code),
  // `netlify dev` sets NETLIFY_DEV=true for the server process; a deploy never has it.
  exemptLoopback: process.env.NETLIFY_DEV === 'true',
})

export default (req: Request) => app.fetch(req)

export const config: Config = { region: 'fra', path: ['/api/*', '/ws/*'] }
