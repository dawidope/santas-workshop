import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkshopSocket, type ConnStatus, type WebSocketLike } from './socket.ts'
import type { ClientMsg, ServerMsg } from '../../shared/protocol.ts'

class FakeWS implements WebSocketLike {
  readyState = 0
  sent: ClientMsg[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: ((e: { code: number }) => void) | null = null
  closed = false
  send(d: string) { this.sent.push(JSON.parse(d)) }
  close() { this.closed = true }
  open() { this.readyState = 1; this.onopen?.() }
  recv(m: ServerMsg) { this.onmessage?.({ data: JSON.stringify(m) }) }
  drop(code = 1006) { this.readyState = 3; this.onclose?.({ code }) }
}

let sockets: FakeWS[]
let statuses: ConnStatus[]
let msgs: ServerMsg[]
const hello = (): ClientMsg => ({ t: 'hello', deviceId: 'd1', role: 'elf', personId: null })

function make(probe?: () => Promise<number>) {
  const s = new WorkshopSocket({
    url: 'ws://x/ws/PINE-42',
    hello,
    onMessage: (m) => msgs.push(m),
    onStatus: (st) => statuses.push(st),
    create: () => { const w = new FakeWS(); sockets.push(w); return w },
    probe,
  })
  return s
}
const stateMsg = { t: 'state', now: 1, workshop: {} } as unknown as ServerMsg
const flush = async () => { await vi.advanceTimersByTimeAsync(0) }

beforeEach(() => { vi.useFakeTimers(); sockets = []; statuses = []; msgs = [] })
afterEach(() => { vi.useRealTimers() })

describe('WorkshopSocket', () => {
  it('sends hello first on every open', () => {
    const s = make(async () => 200)
    sockets[0].open()
    expect(sockets[0].sent).toEqual([hello()])
    sockets[0].recv(stateMsg)
    sockets[0].drop()
    vi.advanceTimersByTime(500)
    sockets[1].open()
    expect(sockets[1].sent[0]).toEqual(hello())
    s.close()
  })

  it('flushes queued commands after reconnecting, in order, after hello', () => {
    const s = make(async () => 200)
    const a = s.send({ type: 'takeOff' })
    const b = s.send({ type: 'newGame' })
    expect(a).not.toBe(b)
    sockets[0].open()
    expect(sockets[0].sent.map((m) => m.t)).toEqual(['hello', 'cmd', 'cmd'])
    expect((sockets[0].sent[1] as { cmdId: string }).cmdId).toBe(a)
    expect((sockets[0].sent[2] as { cmdId: string }).cmdId).toBe(b)
    s.send({ type: 'takeOff' })
    expect(sockets[0].sent).toHaveLength(4)
    s.close()
  })

  it('backs off 0.5, 1, 2, 4, 8, 8 s', async () => {
    const s = make(async () => 200)
    for (const [i, d] of [500, 1000, 2000, 4000, 8000, 8000].entries()) {
      sockets[i].drop()
      await flush()
      await vi.advanceTimersByTimeAsync(d - 1)
      expect(sockets).toHaveLength(i + 1)
      await vi.advanceTimersByTimeAsync(1)
      expect(sockets).toHaveLength(i + 2)
    }
    s.close()
  })

  it('resets the backoff after a state message', async () => {
    const s = make(async () => 200)
    sockets[0].drop(); await flush(); await vi.advanceTimersByTimeAsync(500)
    sockets[1].drop(); await flush(); await vi.advanceTimersByTimeAsync(1000)
    sockets[2].open(); sockets[2].recv(stateMsg); sockets[2].drop()
    await vi.advanceTimersByTimeAsync(499)
    expect(sockets).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(sockets).toHaveLength(4)
    s.close()
  })

  it('reconnects 300–800 ms after 1012, so a restarted server is not hit by every screen at once', async () => {
    const s = make(async () => 200)
    sockets[0].open()
    sockets[0].drop(1012)
    await flush()
    expect(statuses.at(-1)).toBe('connecting')
    await vi.advanceTimersByTimeAsync(299)
    expect(sockets).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(501)
    expect(sockets).toHaveLength(2)
    s.close()
  })

  it('spreads the reconnects after 1012 across the window', async () => {
    const spy = vi.spyOn(Math, 'random')
    try {
      for (const [r, ms] of [[0, 300], [0.999, 800]] as const) {
        spy.mockReturnValue(r)
        sockets = []
        const s = make(async () => 200)
        sockets[0].open()
        sockets[0].drop(1012)
        await vi.advanceTimersByTimeAsync(ms - 1)
        expect(sockets).toHaveLength(1)
        await vi.advanceTimersByTimeAsync(1)
        expect(sockets).toHaveLength(2)
        s.close()
      }
    } finally {
      spy.mockRestore()
    }
  })

  it('stops retrying after 4004 with not_found, and after 4001 with replaced', async () => {
    const s = make(async () => 200)
    sockets[0].drop(4004)
    await vi.advanceTimersByTimeAsync(20000)
    expect(sockets).toHaveLength(1)
    expect(statuses.at(-1)).toBe('not_found')
    const s2 = make(async () => 200)
    sockets[1].open(); sockets[1].recv(stateMsg)
    sockets[1].drop(4001)
    await vi.advanceTimersByTimeAsync(20000)
    expect(sockets).toHaveLength(2)
    expect(statuses.at(-1)).toBe('replaced')
    s.close(); s2.close()
  })

  it('reconnectNow skips the wait', async () => {
    const s = make(async () => 200)
    sockets[0].drop()
    await flush()
    s.reconnectNow()
    expect(sockets).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(10000)
    expect(sockets).toHaveLength(2)
    s.close()
  })

  it('steer is sent only while open and never queued or resent', () => {
    const s = make()
    s.steer(1, 2) // still connecting
    sockets[0].open()
    expect(sockets[0].sent).toEqual([hello()])
    s.steer(10, 20)
    expect(sockets[0].sent[1]).toEqual({ t: 'steer', x: 10, y: 20 })
    sockets[0].recv(stateMsg)
    sockets[0].drop()
    s.steer(3, 4) // closed
    vi.advanceTimersByTime(500)
    sockets[1].open()
    expect(sockets[1].sent).toEqual([hello()])
    s.close()
  })

  it('keeps at most 20 queued commands, dropping the oldest', () => {
    const s = make()
    const ids = Array.from({ length: 25 }, () => s.send({ type: 'takeOff' }))
    sockets[0].open()
    const sent = sockets[0].sent.slice(1).map((m) => (m as { cmdId: string }).cmdId)
    expect(sent).toEqual(ids.slice(5))
    s.close()
  })

  it('probes after a close before any state and stops on 404', async () => {
    const probe = vi.fn(async () => 404)
    const s = make(probe)
    sockets[0].drop(1006)
    await flush()
    expect(probe).toHaveBeenCalledTimes(1)
    expect(statuses.at(-1)).toBe('not_found')
    await vi.advanceTimersByTimeAsync(20000)
    expect(sockets).toHaveLength(1)
    s.close()
  })

  it('stops on a 400 probe too', async () => {
    const s = make(async () => 400)
    sockets[0].drop(1006)
    await flush()
    expect(statuses.at(-1)).toBe('not_found')
    s.close()
  })

  it('retries at max backoff after 429', async () => {
    const s = make(async () => 429)
    sockets[0].drop(1006)
    await flush()
    expect(statuses.at(-1)).toBe('offline')
    await vi.advanceTimersByTimeAsync(7999)
    expect(sockets).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(sockets).toHaveLength(2)
    s.close()
  })

  it('keeps retrying when the probe says 200', async () => {
    const probe = vi.fn(async () => 200)
    const s = make(probe)
    sockets[0].drop(1006)
    await flush()
    await vi.advanceTimersByTimeAsync(500)
    expect(sockets).toHaveLength(2)
    expect(statuses.at(-1)).toBe('offline')
    s.close()
  })

  it('does not probe when a state was received, and never retries after close()', async () => {
    const probe = vi.fn(async () => 200)
    const s = make(probe)
    sockets[0].open(); sockets[0].recv(stateMsg)
    sockets[0].drop()
    expect(probe).not.toHaveBeenCalled()
    s.close()
    await vi.advanceTimersByTimeAsync(20000)
    expect(sockets).toHaveLength(1)
  })

  it('ignores a probe result that lands after close()', async () => {
    let resolve!: (n: number) => void
    const s = make(() => new Promise<number>((r) => { resolve = r }))
    sockets[0].drop(1006)
    s.close()
    resolve(200)
    await vi.advanceTimersByTimeAsync(20000)
    expect(sockets).toHaveLength(1)
  })

  it('resends an un-acked command after a drop, same cmdId, after hello', async () => {
    const s = make(async () => 200)
    sockets[0].open(); sockets[0].recv(stateMsg)
    const id = s.send({ type: 'takeOff' })
    sockets[0].drop()
    await vi.advanceTimersByTimeAsync(500)
    sockets[1].open()
    expect(sockets[1].sent.map((m) => m.t)).toEqual(['hello', 'cmd'])
    expect((sockets[1].sent[1] as { cmdId: string }).cmdId).toBe(id)
    s.close()
  })

  it('does not resend after ack or error with that cmdId', async () => {
    const s = make(async () => 200)
    sockets[0].open(); sockets[0].recv(stateMsg)
    const a = s.send({ type: 'takeOff' })
    const b = s.send({ type: 'newGame' })
    sockets[0].recv({ t: 'ack', cmdId: a })
    sockets[0].recv({ t: 'error', cmdId: b, reason: 'flying' })
    sockets[0].drop()
    await vi.advanceTimersByTimeAsync(500)
    sockets[1].open()
    expect(sockets[1].sent.map((m) => m.t)).toEqual(['hello'])
    s.close()
  })

  it('sleep() lets go of the socket and stays away until reconnectNow(), which resends what is still pending', async () => {
    const s = make(async () => 200)
    sockets[0].open(); sockets[0].recv(stateMsg)
    const id = s.send({ type: 'takeOff' })
    s.sleep()
    expect(sockets[0].closed).toBe(true)
    expect(statuses.at(-1)).toBe('offline')
    const queued = s.send({ type: 'newGame' })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sockets).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
    s.reconnectNow()
    expect(sockets).toHaveLength(2)
    expect(statuses.at(-1)).toBe('connecting')
    sockets[1].open()
    expect(sockets[1].sent.map((m) => m.t)).toEqual(['hello', 'cmd', 'cmd'])
    expect(sockets[1].sent.slice(1).map((m) => (m as { cmdId: string }).cmdId)).toEqual([id, queued])
    s.close()
  })

  it('sleep() also stops a retry or a probe that is on its way', async () => {
    const s = make(() => new Promise<number>(() => {}))
    sockets[0].drop(1006)
    await flush()
    s.sleep()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(sockets).toHaveLength(1)
    s.close()
  })

  it('sleep() leaves a workshop that is gone, or played elsewhere, as it is', async () => {
    const s = make(async () => 200)
    sockets[0].drop(4004)
    s.sleep()
    s.reconnectNow()
    expect(statuses.at(-1)).toBe('not_found')
    expect(sockets).toHaveLength(1)
    s.close()
  })

  it('leaves no probe timer behind after close()', async () => {
    const s = make(() => new Promise<number>(() => {}))
    sockets[0].drop(1006)
    await flush()
    expect(vi.getTimerCount()).toBe(1)
    s.close()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('retries after ~5 s when the probe never resolves', async () => {
    const s = make(() => new Promise<number>(() => {}))
    sockets[0].drop(1006)
    await vi.advanceTimersByTimeAsync(4999)
    expect(sockets).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(500)
    expect(sockets).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(sockets).toHaveLength(2)
    s.close()
  })
})
