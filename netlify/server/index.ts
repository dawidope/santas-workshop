import { getStore } from '@netlify/blobs'
import type { Config } from '@netlify/server'
import { Hono } from 'hono'

const app = new Hono()

app.get('/api/health', async (c) => {
  // getStore is called lazily so importing this module never needs a Netlify context.
  const store = getStore({ name: 'workshops', consistency: 'strong' })
  const stamp = String(Date.now())
  await store.set('health/ping', stamp)
  const back = await store.get('health/ping', { type: 'text' })
  return c.json({ ok: true, blobs: back === stamp })
})

export default (req: Request) => app.fetch(req)

export const config: Config = { region: 'fra', path: ['/api/*', '/ws/*'] }
