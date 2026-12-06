import { describe, expect, it } from 'vitest'
import { wakeLocker } from './useWakeLock.ts'

function fakeLock() {
  const waiting: { ok: (s: { released: boolean; release: () => Promise<void> }) => void; no: (e: Error) => void }[] = []
  const sentinels: { released: boolean; release: () => Promise<void> }[] = []
  const lock = {
    requests: 0,
    request: (_type: 'screen') => {
      lock.requests += 1
      return new Promise<{ released: boolean; release: () => Promise<void> }>((ok, no) => waiting.push({ ok, no }))
    },
  }
  const grant = () => {
    const s = { released: false, release: async () => { s.released = true } }
    sentinels.push(s)
    waiting.shift()?.ok(s)
    return s
  }
  const refuse = () => waiting.shift()?.no(new Error('NotAllowedError'))
  return { lock, grant, refuse, sentinels }
}
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('wakeLocker', () => {
  it('asks once, however often it is told to while the first request is pending', async () => {
    const f = fakeLock()
    const locker = wakeLocker(f.lock, () => true, () => {})
    void locker.acquire()
    void locker.acquire() // visibilitychange during the pending request
    void locker.acquire()
    expect(f.lock.requests).toBe(1)
    f.grant()
    await settle()
    void locker.acquire()
    expect(f.lock.requests).toBe(1)
    expect(f.sentinels).toHaveLength(1)
  })

  it('asks again when the lock it held has been released by the browser', async () => {
    const f = fakeLock()
    const locker = wakeLocker(f.lock, () => true, () => {})
    void locker.acquire()
    const s = f.grant()
    await settle()
    s.released = true
    void locker.acquire()
    expect(f.lock.requests).toBe(2)
  })

  it('does not ask while the page is hidden', () => {
    const f = fakeLock()
    let visible = false
    const locker = wakeLocker(f.lock, () => visible, () => {})
    void locker.acquire()
    expect(f.lock.requests).toBe(0)
    visible = true
    void locker.acquire()
    expect(f.lock.requests).toBe(1)
  })

  it('releases a lock that arrives after it was let go, and leaks none', async () => {
    const f = fakeLock()
    const locker = wakeLocker(f.lock, () => true, () => {})
    void locker.acquire()
    locker.release()
    const s = f.grant()
    await settle()
    expect(s.released).toBe(true)
    void locker.acquire()
    expect(f.lock.requests).toBe(1)
  })

  it('releases the lock it holds', async () => {
    const f = fakeLock()
    const locker = wakeLocker(f.lock, () => true, () => {})
    void locker.acquire()
    const s = f.grant()
    await settle()
    locker.release()
    await settle()
    expect(s.released).toBe(true)
  })

  it('reports a refusal once and can ask again afterwards', async () => {
    const f = fakeLock()
    let refused = 0
    const locker = wakeLocker(f.lock, () => true, () => { refused += 1 })
    void locker.acquire()
    f.refuse()
    await settle()
    expect(refused).toBe(1)
    void locker.acquire()
    expect(f.lock.requests).toBe(2)
  })
})
