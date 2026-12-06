import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWorkshop } from '../shared/reducer.ts'
import { DEMO_TTL_MS, TTL_MS } from '../shared/rules.ts'
import type { Workshop } from '../shared/types.ts'
import { BlobsStore, MemoryStore } from './store.ts'
import { SWEEP_EVERY_MS, SWEEP_LAST_KEY, SWEEP_RETRY_MS, Sweeper, sweep, sweepIfDue } from './sweep.ts'
import type { SweepResult } from './sweep.ts'

const blobs = vi.hoisted(() => ({
  get: vi.fn(async (_key: string, _opts?: unknown): Promise<unknown> => null),
  setJSON: vi.fn(async (_key: string, _value: unknown, _opts?: unknown) => ({ modified: true })),
  delete: vi.fn(async (_key: string) => {}),
  list: vi.fn(async (): Promise<{ blobs: { key: string; etag: string }[]; directories: string[] }> => ({ blobs: [], directories: [] })),
}))
vi.mock('@netlify/blobs', () => ({ getStore: () => blobs }))

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0)
const mk = (code: string, demo: boolean, updatedAt: number): Workshop => ({
  ...createWorkshop({ code, demo, country: 'PL', homeSpot: null, now: updatedAt - 1000 }),
  updatedAt,
})
const list = (code: string, w: Workshop) => ({ createdAt: w.createdAt, version: w.version, cmdIds: [`d1:${code}`] })

let error: ReturnType<typeof vi.spyOn>
beforeEach(() => { error = vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => { vi.restoreAllMocks() })

describe('sweep', () => {
  it('deletes expired workshops (demo after 2 h, family after 7 d) with their lists, and keeps the live ones', async () => {
    const s = new MemoryStore()
    const all = [
      mk('PINE-222', true, NOW - DEMO_TTL_MS - 1), // expired demo
      mk('STAR-333', true, NOW - DEMO_TTL_MS), // demo, just inside its 2 h
      mk('SNOW-444', false, NOW - TTL_MS - 1), // expired family workshop
      mk('BELL-555', false, NOW - DEMO_TTL_MS - 1), // family workshop, quiet for 2 h: still live
    ]
    for (const w of all) {
      await s.put(w)
      await s.putDedupe(w.code, list(w.code, w))
    }
    expect(await sweep(s, NOW)).toEqual({ workshops: 2, lists: 0 })
    expect((await s.list()).sort()).toEqual(['BELL-555', 'STAR-333', 'dedupe/BELL-555', 'dedupe/STAR-333'])
  })

  it('deletes a list whose workshop is gone, and never reads a dedupe key as a workshop', async () => {
    const s = new MemoryStore()
    const live = mk('PINE-222', false, NOW)
    await s.put(live)
    await s.putDedupe('PINE-222', list('PINE-222', live))
    await s.putDedupe('MINT-777', list('MINT-777', live))
    const get = vi.spyOn(s, 'get')
    expect(await sweep(s, NOW)).toEqual({ workshops: 0, lists: 1 })
    expect(get.mock.calls.map((c) => c[0])).toEqual(['PINE-222'])
    expect((await s.list()).sort()).toEqual(['PINE-222', 'dedupe/PINE-222'])
  })

  it('leaves a workshop held in memory alone, whatever its blob says, and its list', async () => {
    const s = new MemoryStore()
    const quiet = mk('PINE-222', true, NOW - DEMO_TTL_MS - 1)
    await s.put(quiet)
    await s.putDedupe('PINE-222', list('PINE-222', quiet))
    await s.putDedupe('STAR-333', list('STAR-333', quiet)) // a workshop created here, not saved yet
    const get = vi.spyOn(s, 'get')
    expect(await sweep(s, NOW, (code) => code === 'PINE-222' || code === 'STAR-333')).toEqual({ workshops: 0, lists: 0 })
    expect(get).not.toHaveBeenCalled()
    expect((await s.list()).sort()).toEqual(['PINE-222', 'dedupe/PINE-222', 'dedupe/STAR-333'])
  })

  it('leaves a workshop it cannot read, with its list, and goes on with the others', async () => {
    const s = new MemoryStore()
    const old = mk('PINE-222', true, NOW - DEMO_TTL_MS - 1)
    for (const code of ['PINE-222', 'STAR-333']) {
      await s.put({ ...old, code })
      await s.putDedupe(code, list(code, old))
    }
    const get = s.get.bind(s)
    vi.spyOn(s, 'get').mockImplementation(async (code) => {
      if (code === 'PINE-222') throw new Error('blobs hiccup')
      return get(code)
    })
    expect(await sweep(s, NOW)).toEqual({ workshops: 1, lists: 0 })
    expect((await s.list()).sort()).toEqual(['PINE-222', 'dedupe/PINE-222'])
    expect(error).toHaveBeenCalled()
  })

  it('reads each blob through the tolerant loader: an old { workshop, cmdIds } wrapper is a workshop too', async () => {
    const expired = mk('PINE-222', true, NOW - DEMO_TTL_MS - 1)
    const live = mk('STAR-333', true, NOW)
    const stored: Record<string, unknown> = {
      'PINE-222': { workshop: expired, cmdIds: ['d1:c1'] },
      'STAR-333': { workshop: live, cmdIds: [] },
      'dedupe/PINE-222': list('PINE-222', expired),
    }
    blobs.list.mockResolvedValueOnce({ blobs: Object.keys(stored).map((key) => ({ key, etag: key })), directories: [] })
    blobs.get.mockImplementation(async (key: string) => stored[key] ?? null)
    blobs.delete.mockClear()
    expect(await sweep(new BlobsStore(), NOW)).toEqual({ workshops: 1, lists: 0 })
    expect(blobs.delete.mock.calls.map((c) => c[0]).sort()).toEqual(['PINE-222', 'dedupe/PINE-222'])
    expect(blobs.get.mock.calls.map((c) => c[0]).sort()).toEqual(['PINE-222', 'STAR-333'])
    blobs.get.mockReset()
  })

  it('counts only the workshops it deleted, not one that was gone by the time it was read', async () => {
    const s = new MemoryStore()
    for (const code of ['PINE-222', 'STAR-333']) await s.put(mk(code, true, NOW - DEMO_TTL_MS - 1))
    const get = s.get.bind(s)
    vi.spyOn(s, 'get').mockImplementation(async (code) => (code === 'STAR-333' ? null : get(code)))
    expect(await sweep(s, NOW)).toEqual({ workshops: 1, lists: 0 })
  })

  it('a list whose delete failed with its workshop goes at the next sweep', async () => {
    const expired = mk('PINE-222', true, NOW - DEMO_TTL_MS - 1)
    blobs.get.mockImplementation(async (key: string) => (key === 'PINE-222' ? expired : null))
    blobs.delete.mockClear()
    blobs.delete.mockImplementation(async (key: string) => { if (key.startsWith('dedupe/')) throw new Error('blobs hiccup') })
    blobs.list.mockResolvedValueOnce({ blobs: [{ key: 'PINE-222', etag: 'a' }, { key: 'dedupe/PINE-222', etag: 'b' }], directories: [] })
    expect(await sweep(new BlobsStore(), NOW)).toEqual({ workshops: 1, lists: 0 })
    blobs.delete.mockImplementation(async () => {})
    blobs.list.mockResolvedValueOnce({ blobs: [{ key: 'dedupe/PINE-222', etag: 'b' }], directories: [] })
    expect(await sweep(new BlobsStore(), NOW)).toEqual({ workshops: 0, lists: 1 })
    expect(blobs.delete.mock.calls.map((c) => c[0])).toEqual(['PINE-222', 'dedupe/PINE-222', 'dedupe/PINE-222'])
    blobs.get.mockReset()
  })
})

describe('sweepIfDue: one sweep for the whole site every 6 hours', () => {
  it('runs when no sweep was ever recorded, and records when it finished', async () => {
    const s = new MemoryStore()
    await s.put(mk('PINE-222', true, NOW - DEMO_TTL_MS - 1))
    expect(await sweepIfDue(s, NOW)).toEqual({ workshops: 1, lists: 0 })
    expect(await s.getCounter(SWEEP_LAST_KEY)).toBe(NOW)
  })

  it('is skipped, with one small read, when any instance swept less than 6 hours ago', async () => {
    const s = new MemoryStore()
    await s.putCounter(SWEEP_LAST_KEY, NOW - SWEEP_EVERY_MS + 1)
    const list = vi.spyOn(s, 'list')
    const put = vi.spyOn(s, 'putCounter')
    expect(await sweepIfDue(s, NOW)).toBeNull()
    expect(list).not.toHaveBeenCalled()
    expect(put).not.toHaveBeenCalled()
  })

  it('runs again once the last sweep is 6 hours old', async () => {
    const s = new MemoryStore()
    await s.putCounter(SWEEP_LAST_KEY, NOW - SWEEP_EVERY_MS)
    expect(await sweepIfDue(s, NOW)).toEqual({ workshops: 0, lists: 0 })
    expect(await s.getCounter(SWEEP_LAST_KEY)).toBe(NOW)
  })

  it('records nothing when the sweep fails, so the next try sweeps', async () => {
    const s = new MemoryStore()
    await s.putCounter(SWEEP_LAST_KEY, NOW - SWEEP_EVERY_MS - 1)
    vi.spyOn(s, 'list').mockRejectedValueOnce(new Error('blobs down'))
    await expect(sweepIfDue(s, NOW)).rejects.toThrow('blobs down')
    expect(await s.getCounter(SWEEP_LAST_KEY)).toBe(NOW - SWEEP_EVERY_MS - 1)
  })
})

describe('Sweeper', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  const done: SweepResult = { workshops: 1, lists: 0 }
  /** A run that waits for release(), so a test can hold one in progress. */
  function held() {
    const releases: ((ok: boolean) => void)[] = []
    const run = vi.fn(() => new Promise<SweepResult | null>((resolve, reject) => {
      releases.push((ok) => (ok ? resolve(done) : reject(new Error('blobs down'))))
    }))
    return { run, release: (ok: boolean) => releases.shift()!(ok) }
  }

  it('sweeps at once; after a failure it tries again in 15 minutes, and after a success in 6 hours', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const run = vi.fn(async (): Promise<SweepResult | null> => done)
    run.mockRejectedValueOnce(new Error('blobs down')).mockRejectedValueOnce(new Error('blobs down'))
    const sweeper = new Sweeper(run)
    sweeper.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(run).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalled()
    expect(SWEEP_RETRY_MS).toBe(15 * 60_000)
    await vi.advanceTimersByTimeAsync(SWEEP_RETRY_MS - 1)
    expect(run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(run).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(SWEEP_RETRY_MS)
    expect(run).toHaveBeenCalledTimes(3)
    expect(log).toHaveBeenCalledWith('[sweep] deleted 1 expired workshops and 0 command lists')
    await vi.advanceTimersByTimeAsync(SWEEP_EVERY_MS - 1)
    expect(run).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(run).toHaveBeenCalledTimes(4)
    sweeper.stop()
    await vi.advanceTimersByTimeAsync(3 * SWEEP_EVERY_MS)
    expect(run).toHaveBeenCalledTimes(4)
  })

  it('a skipped run (another instance swept lately) counts as done: the next look is in 6 hours', async () => {
    const run = vi.fn(async (): Promise<SweepResult | null> => null)
    const sweeper = new Sweeper(run)
    sweeper.start()
    await vi.advanceTimersByTimeAsync(SWEEP_RETRY_MS)
    expect(run).toHaveBeenCalledTimes(1)
    expect(sweeper.fromRequest()).toBeNull()
    sweeper.stop()
  })

  it('never runs two sweeps at once, whatever asks for one', async () => {
    const { run, release } = held()
    const sweeper = new Sweeper(run, { everyMs: 1000, retryMs: 1000 })
    sweeper.start()
    const late = sweeper.fromRequest()
    await vi.advanceTimersByTimeAsync(5000)
    expect(run).toHaveBeenCalledTimes(1)
    release(true)
    await late
    await vi.advanceTimersByTimeAsync(0)
    // The first sweep went through: the request has nothing left to do.
    expect(run).toHaveBeenCalledTimes(1)
    sweeper.stop()
  })

  it('the first request sweeps once, inside it, when no sweep has worked on this instance yet', async () => {
    const { run, release } = held()
    const sweeper = new Sweeper(run)
    sweeper.start()
    // The start's sweep is still running (it will fail: no Blobs outside a request), and a request arrives.
    const late = sweeper.fromRequest()
    expect(late).not.toBeNull()
    // Only once per instance.
    expect(sweeper.fromRequest()).toBeNull()
    release(false)
    await vi.advanceTimersByTimeAsync(0)
    // The request's own sweep starts once the failed one is over, not beside it.
    expect(run).toHaveBeenCalledTimes(2)
    release(true)
    await late
    // A success: the next sweep is 6 hours away, not 15 minutes.
    await vi.advanceTimersByTimeAsync(SWEEP_RETRY_MS)
    expect(run).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(SWEEP_EVERY_MS)
    expect(run).toHaveBeenCalledTimes(3)
    sweeper.stop()
  })

  it('a request after a sweep that worked sweeps nothing', async () => {
    const run = vi.fn(async (): Promise<SweepResult | null> => done)
    const sweeper = new Sweeper(run)
    sweeper.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sweeper.fromRequest()).toBeNull()
    expect(run).toHaveBeenCalledTimes(1)
    sweeper.stop()
  })

  it('the request sweep never rejects, even when it fails', async () => {
    const run = vi.fn(async (): Promise<SweepResult | null> => { throw new Error('blobs down') })
    const sweeper = new Sweeper(run)
    const late = sweeper.fromRequest()
    await expect(late).resolves.toBeUndefined()
    expect(run).toHaveBeenCalledTimes(1)
    sweeper.stop()
  })
})
