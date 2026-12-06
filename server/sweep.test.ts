import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWorkshop } from '../shared/reducer.ts'
import { DEMO_TTL_MS, TTL_MS } from '../shared/rules.ts'
import type { Workshop } from '../shared/types.ts'
import { BlobsStore, MemoryStore } from './store.ts'
import { SWEEP_EVERY_MS, startSweeping, sweep } from './sweep.ts'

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

describe('startSweeping', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('sweeps at once, then every 6 hours; a sweep that fails is logged and the next one still runs', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const run = vi.fn(async () => ({ workshops: 1, lists: 0 }))
    run.mockRejectedValueOnce(new Error('blobs down'))
    const stop = startSweeping(run)
    await vi.advanceTimersByTimeAsync(0)
    expect(run).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalled()
    expect(SWEEP_EVERY_MS).toBe(6 * 3_600_000)
    await vi.advanceTimersByTimeAsync(SWEEP_EVERY_MS - 1)
    expect(run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(run).toHaveBeenCalledTimes(2)
    expect(log).toHaveBeenCalled()
    stop()
    await vi.advanceTimersByTimeAsync(3 * SWEEP_EVERY_MS)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('never runs two sweeps at once', async () => {
    let release!: () => void
    const run = vi.fn(() => new Promise<{ workshops: number; lists: number }>((resolve) => {
      release = () => resolve({ workshops: 0, lists: 0 })
    }))
    const stop = startSweeping(run, 1000)
    await vi.advanceTimersByTimeAsync(2500)
    expect(run).toHaveBeenCalledTimes(1)
    release()
    await vi.advanceTimersByTimeAsync(1000)
    expect(run).toHaveBeenCalledTimes(2)
    stop()
  })
})
