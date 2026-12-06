import { Hono } from 'hono'
import { makeCode, normalizeCode } from '../shared/codes.ts'
import { createWorkshop } from '../shared/reducer.ts'
import { RateLimiter } from './ratelimit.ts'
import type { SocketLike } from './hub.ts'
import { loadLive } from './store.ts'
import type { Store } from './store.ts'

export interface AppDeps {
  store: Store; now: () => number; random: () => number
  ip: (req: Request) => string
  geo: () => { country: string | null; lat: number | null; lon: number | null }
  upgrade: (req: Request) => { socket: SocketLike; response: Response }
  attach: (code: string, socket: SocketLike) => void
  hasRoom: (code: string) => boolean // workshop already in the hub's memory
  /** Local dev only: a loopback client is not rate limited. Off (the default) everywhere else. */
  exemptLoopback?: boolean
}

const snap5 = (n: number) => Math.round(n / 5) * 5

/**
 * The machine itself. Only local dev (`exemptLoopback`) lets it off the limiters: in production an address
 * is never trusted to be local, whatever a header says. Anything else, 'unknown' included, is always counted.
 */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
export const isLoopback = (ip: string) => LOOPBACK.has(ip)

export function createApp(deps: AppDeps): Hono {
  const app = new Hono()
  const creation = new RateLimiter(20, 3_600_000, deps.now)
  const lookups = new RateLimiter(30, 600_000, deps.now)
  /** One more try for this client; false once it is over the limit. In local dev a loopback client is not counted. */
  const allow = (limiter: RateLimiter, req: Request) => {
    const ip = deps.ip(req)
    return (deps.exemptLoopback === true && isLoopback(ip)) || limiter.hit(ip)
  }

  async function create(req: Request, demo: boolean): Promise<Response> {
    if (!allow(creation, req)) return Response.json({ error: 'rate' }, { status: 429 })
    const now = deps.now()
    const { country, lat, lon } = deps.geo()
    // Exactly 0/0 is what mock geo and some providers send for "no idea", not a place in the Gulf of Guinea.
    const known = Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0)
    const homeSpot = known ? { lat: snap5(lat as number), lon: snap5(lon as number) } : null
    for (let i = 0; i < 20; i++) {
      const code = makeCode(deps.random)
      // A live workshop keeps its code; an expired one is deleted here, which frees the code.
      if (await loadLive(deps.store, code, now)) continue
      // Written only if the code is still free: another create may have taken it since the check. Then the next code.
      if (!(await deps.store.create(createWorkshop({ code, demo, country, homeSpot, now })))) continue
      return Response.json({ code }, { status: 201 })
    }
    return Response.json({ error: 'busy' }, { status: 503 })
  }

  app.post('/api/workshops', (c) => create(c.req.raw, false))
  app.post('/api/demo', (c) => create(c.req.raw, true))

  app.get('/api/workshops/:code', async (c) => {
    const code = normalizeCode(c.req.param('code'))
    if (!code) return c.json({ error: 'bad_code' }, 400)
    const w = await loadLive(deps.store, code, deps.now())
    if (w) return c.json({ code: w.code, demo: w.demo })
    if (!allow(lookups, c.req.raw)) return c.json({ error: 'rate' }, 429)
    return c.json({ error: 'not_found' }, 404)
  })

  // Read-only: a health check never writes. A store that cannot be reached is reported, not thrown.
  app.get('/api/health', async (c) => {
    let blobs = false
    try { blobs = await deps.store.ping() } catch { /* blobs: false */ }
    return c.json({ ok: true, blobs })
  })

  // Upgrades only for a live workshop. Misses count against the same per-IP budget as lookups,
  // so the socket route is no faster way to guess codes than GET /api/workshops/:code.
  app.get('/ws/:code', async (c) => {
    if (c.req.header('upgrade')?.toLowerCase() !== 'websocket') return c.body(null, 426)
    const code = normalizeCode(c.req.param('code'))
    const live = code !== null && (deps.hasRoom(code) || (await loadLive(deps.store, code, deps.now())) !== null)
    if (!code || !live) {
      if (!allow(lookups, c.req.raw)) return c.json({ error: 'rate' }, 429)
      return c.json({ error: 'not_found' }, 404)
    }
    const { socket, response } = deps.upgrade(c.req.raw)
    deps.attach(code, socket)
    return response
  })

  return app
}
