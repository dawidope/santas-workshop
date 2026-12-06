import { getContext, onShutdown, onStart, upgradeWebSocket } from '@netlify/server'
import type { Config } from '@netlify/server'
import { createApp } from '../../server/app.ts'
import { Hub } from '../../server/hub.ts'
import type { SocketLike } from '../../server/hub.ts'
import { BlobsStore } from '../../server/store.ts'
import { Sweeper, sweepIfDue } from '../../server/sweep.ts'
import { World } from '../../server/world.ts'

const now = () => Date.now()
const random = () => Math.random()
const store = new BlobsStore()
const world = new World({ store, now })
const hub = new Hub({ store, world, random, now })
// Expired workshops (children's names) are deleted at start, then every 6 hours for the whole site (`sweep/last` in
// the counters store), not only when someone looks one up. A failed sweep is tried again in 15 minutes.
const sweeper = new Sweeper(() => sweepIfDue(store, now(), (code) => hub.hasRoom(code)))

onStart(async () => {
  // A Blobs hiccup must not stop the instance from starting; the counter then starts from 0.
  try {
    await world.load()
  } catch (err) {
    console.error('[world] could not load the packed counter', err)
  }
  hub.start()
  // The first sweep runs beside the traffic, not before it: the instance does not wait for it. Errors are logged.
  try {
    sweeper.start()
  } catch (err) {
    console.error('[sweep] could not start sweeping', err)
  }
})
onShutdown(() => {
  sweeper.stop()
  return hub.closeAll(1012)
})

// Blobs may have no credentials outside a request: until a sweep has worked on this instance, the first request
// runs one inside it, kept alive by waitUntil and never holding up the response.
function sweepFromRequest(): void {
  const late = sweeper.fromRequest()
  if (!late) return
  try {
    getContext().waitUntil(late)
  } catch {
    /* no request context: the promise runs on its own, and never rejects */
  }
}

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

export default (req: Request) => {
  sweepFromRequest()
  return app.fetch(req)
}

export const config: Config = { region: 'fra', path: ['/api/*', '/ws/*'] }
