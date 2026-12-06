import type { ClientMsg, Command, ServerMsg } from '../../shared/protocol.ts'

export type ConnStatus = 'connecting' | 'open' | 'offline' | 'not_found' | 'replaced'
export interface WebSocketLike {
  readyState: number
  send(d: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((e: { data: string }) => void) | null
  onclose: ((e: { code: number }) => void) | null
}
export interface SocketOpts {
  url: string
  hello: () => ClientMsg
  onMessage: (m: ServerMsg) => void
  onStatus: (s: ConnStatus) => void
  create?: (url: string) => WebSocketLike
  /** Asks the server about the workshop after a socket died without any state; resolves to an HTTP status (0 = network error). */
  probe?: () => Promise<number>
}

const BACKOFF = [500, 1000, 2000, 4000, 8000]
/** After 1012 (the server restarting) every screen comes back somewhere in this window, not all in the same instant. */
const RESTART_MS: readonly [number, number] = [300, 800]
/** Commands kept for resending; all of them go at once on reconnect. Keep below the server's burst (CMD_BURST = 30 in server/hub.ts). */
const MAX_QUEUE = 20
const PROBE_TIMEOUT = 5000

export function newCmdId(): string {
  const c = globalThis.crypto
  return typeof c?.randomUUID === 'function' ? c.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)
}

/** Default probe: ask the REST endpoint about the code in the socket URL. */
export function defaultProbe(url: string): () => Promise<number> {
  return async () => {
    const code = url.slice(url.lastIndexOf('/') + 1)
    try {
      return (await fetch('/api/workshops/' + code, { signal: AbortSignal.timeout(5000) })).status
    } catch {
      return 0
    }
  }
}

export class WorkshopSocket {
  private opts: SocketOpts
  private ws: WebSocketLike | null = null
  private pending = new Map<string, string>()
  private attempt = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  /** The probe's own 5 s limit, while a probe is out. */
  private probeTimer: ReturnType<typeof setTimeout> | null = null
  private closed = false
  private opened = false
  private gotState = false
  private gen = 0
  private lastStatus: ConnStatus | null = null

  constructor(opts: SocketOpts) {
    this.opts = opts
    this.setStatus('connecting')
    this.connect()
  }

  send(cmd: Command): string {
    const cmdId = newCmdId()
    const data = JSON.stringify({ t: 'cmd', cmdId, cmd } satisfies ClientMsg)
    this.pending.set(cmdId, data)
    if (this.pending.size > MAX_QUEUE) this.pending.delete(this.pending.keys().next().value as string)
    if (this.ws && this.opened) this.ws.send(data)
    return cmdId
  }

  /** The pilot's finger position. Only while open; never queued and never resent (the next one replaces it). */
  steer(x: number, y: number): void {
    if (this.ws && this.opened) this.ws.send(JSON.stringify({ t: 'steer', x, y } satisfies ClientMsg))
  }

  reconnectNow(): void {
    if (this.closed || (this.ws && this.opened)) return
    this.clearTimer()
    this.clearProbe()
    this.gen++
    this.detach()
    if (this.lastStatus === 'not_found' || this.lastStatus === 'replaced') return
    this.attempt = 0
    this.setStatus('connecting')
    this.connect()
  }

  /**
   * Lets go of the connection for a while (a page hidden for long): no retries, no probe. Commands not yet
   * acknowledged stay queued; `reconnectNow()` comes back and resends them after the hello.
   */
  sleep(): void {
    if (this.closed || this.lastStatus === 'not_found' || this.lastStatus === 'replaced') return
    this.gen++
    this.clearTimer()
    this.clearProbe()
    this.detach()
    this.setStatus('offline')
  }

  close(): void {
    this.closed = true
    this.gen++
    this.clearTimer()
    this.clearProbe()
    this.detach()
  }

  private setStatus(s: ConnStatus) {
    this.lastStatus = s
    this.opts.onStatus(s)
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private clearProbe() {
    if (this.probeTimer) clearTimeout(this.probeTimer)
    this.probeTimer = null
  }

  private detach() {
    const ws = this.ws
    this.ws = null
    this.opened = false
    if (!ws) return
    ws.onopen = ws.onmessage = ws.onclose = null
    try { ws.close() } catch { /* already closed */ }
  }

  private connect() {
    if (this.closed) return
    const ws = (this.opts.create ?? ((u) => new WebSocket(u) as unknown as WebSocketLike))(this.opts.url)
    this.ws = ws
    this.opened = false
    this.gotState = false
    ws.onopen = () => {
      this.opened = true
      ws.send(JSON.stringify(this.opts.hello()))
      for (const data of this.pending.values()) ws.send(data)
      this.setStatus('open')
    }
    ws.onmessage = (e) => {
      let m: ServerMsg
      try { m = JSON.parse(e.data) } catch { return }
      if (m.t === 'state') {
        this.gotState = true
        this.attempt = 0
      }
      if ((m.t === 'ack' || m.t === 'error') && m.cmdId) this.pending.delete(m.cmdId)
      this.opts.onMessage(m)
    }
    ws.onclose = (e) => this.onClosed(ws, e.code)
  }

  private onClosed(ws: WebSocketLike, code: number) {
    if (ws !== this.ws || this.closed) return
    const hadState = this.gotState
    this.detach()
    if (code === 4004) return this.setStatus('not_found')
    if (code === 4001) return this.setStatus('replaced')
    if (code === 1012) {
      this.setStatus('connecting')
      const [lo, hi] = RESTART_MS
      return this.retryAfter(lo + Math.floor(Math.random() * (hi - lo + 1)))
    }
    this.setStatus('offline')
    if (hadState) return this.retryAfter(this.nextDelay())
    const gen = ++this.gen
    const probe = this.opts.probe ?? defaultProbe(this.opts.url)
    this.clearProbe()
    const timeout = new Promise<number>((r) => { this.probeTimer = setTimeout(() => r(0), PROBE_TIMEOUT) })
    Promise.race([probe().catch(() => 0), timeout]).then((status) => {
      if (gen !== this.gen || this.closed) return
      this.clearProbe()
      if (status === 404 || status === 400) return this.setStatus('not_found')
      if (status === 429) {
        this.attempt = BACKOFF.length
        return this.retryAfter(BACKOFF[BACKOFF.length - 1])
      }
      this.retryAfter(this.nextDelay())
    })
  }

  private nextDelay(): number {
    return BACKOFF[Math.min(this.attempt++, BACKOFF.length - 1)]
  }

  private retryAfter(ms: number) {
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.timer = null
      this.connect()
    }, ms)
  }
}
