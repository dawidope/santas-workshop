import { describe, expect, it, vi } from 'vitest'
import { createWorkshop } from '../shared/reducer.ts'
import { DEMO_TTL_MS, TTL_MS } from '../shared/rules.ts'
import { BlobsStore, MemoryStore, RECENT_CMDS, fromBlob, loadLive } from './store.ts'

const blobs = vi.hoisted(() => ({
  get: vi.fn(async (_key: string, _opts?: unknown): Promise<unknown> => null),
  set: vi.fn(async (_key: string, _value: string) => {}),
  setJSON: vi.fn(async (_key: string, _value: unknown) => {}),
  delete: vi.fn(async (_key: string) => {}),
}))
vi.mock('@netlify/blobs', () => ({ getStore: () => blobs }))

const mk = (demo: boolean) => createWorkshop({ code: 'PINE-42', demo, country: 'PL', homeSpot: null, now: 0 })

describe('MemoryStore', () => {
  it('MemoryStore returns copies and deletes', async () => {
    const s = new MemoryStore()
    const w = mk(false)
    await s.put(w)
    w.country = 'US'
    const a = await s.get('PINE-42')
    expect(a?.country).toBe('PL')
    a!.country = 'DE'
    expect((await s.get('PINE-42'))?.country).toBe('PL')
    await s.delete('PINE-42')
    expect(await s.get('PINE-42')).toBeNull()
    expect(await s.getCounter('x')).toBe(0)
    await s.putCounter('x', 4)
    expect(await s.getCounter('x')).toBe(4)
    expect(await s.ping()).toBe(true)
  })
  it('loadLive returns null and deletes an expired workshop (7 d, demo 2 h)', async () => {
    const s = new MemoryStore()
    await s.put(mk(false))
    expect((await loadLive(s, 'PINE-42', TTL_MS))?.code).toBe('PINE-42')
    expect(await loadLive(s, 'PINE-42', TTL_MS + 1)).toBeNull()
    expect(await s.get('PINE-42')).toBeNull()
    await s.put(mk(true))
    expect(await loadLive(s, 'PINE-42', DEMO_TTL_MS)).not.toBeNull()
    expect(await loadLive(s, 'PINE-42', DEMO_TTL_MS + 1)).toBeNull()
    expect(await s.get('PINE-42')).toBeNull()
  })
})

describe('BlobsStore.ping', () => {
  it('only reads: a health check never writes a blob', async () => {
    const s = new BlobsStore()
    expect(await s.ping()).toBe(true)
    expect(blobs.get).toHaveBeenCalled()
    expect(blobs.set).not.toHaveBeenCalled()
    expect(blobs.setJSON).not.toHaveBeenCalled()
  })

  it('throws when Blobs cannot be read', async () => {
    blobs.get.mockRejectedValueOnce(new Error('blobs down'))
    await expect(new BlobsStore().ping()).rejects.toThrow('blobs down')
  })
})

describe('the stored workshop and its remembered commands', () => {
  it('writes both in one blob and reads them back', async () => {
    const w = mk(false)
    await new BlobsStore().put(w, ['d1:c1', 'd2:c1'])
    expect(blobs.setJSON).toHaveBeenLastCalledWith('PINE-42', { workshop: w, cmdIds: ['d1:c1', 'd2:c1'] })
    blobs.get.mockResolvedValueOnce({ workshop: w, cmdIds: ['d1:c1', 'd2:c1'] })
    expect(await new BlobsStore().load('PINE-42')).toEqual({ workshop: w, cmdIds: ['d1:c1', 'd2:c1'] })
    blobs.get.mockResolvedValueOnce({ workshop: w, cmdIds: [] })
    expect(await new BlobsStore().get('PINE-42')).toEqual(w)
  })

  it('reads a bare workshop saved before the commands were kept', () => {
    const w = mk(true)
    expect(fromBlob(w)).toEqual({ workshop: w, cmdIds: [] })
    expect(fromBlob(null)).toBeNull()
  })

  it('keeps only strings, and only the last ones', () => {
    const w = mk(false)
    const many = Array.from({ length: RECENT_CMDS + 5 }, (_, i) => `d1:c${i}`)
    expect(fromBlob({ workshop: w, cmdIds: [...many, 7, null] })!.cmdIds).toEqual(many.slice(5))
    expect(fromBlob({ workshop: w, cmdIds: 'x' })!.cmdIds).toEqual([])
  })

  it('MemoryStore keeps the commands apart from the workshop', async () => {
    const s = new MemoryStore()
    await s.put(mk(false), ['d1:c1'])
    expect(await s.get('PINE-42')).not.toHaveProperty('cmdIds')
    expect((await s.load('PINE-42'))!.cmdIds).toEqual(['d1:c1'])
    await s.put(mk(false))
    expect((await s.load('PINE-42'))!.cmdIds).toEqual([])
  })
})
