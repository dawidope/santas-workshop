import { describe, expect, it, vi } from 'vitest'
import { createWorkshop } from '../shared/reducer.ts'
import { DEMO_TTL_MS, TTL_MS } from '../shared/rules.ts'
import { BlobsStore, MemoryStore, RECENT_CMDS, asDedupe, fromBlob, keysFor, loadLive, loadSnapshot } from './store.ts'

const blobs = vi.hoisted(() => ({
  get: vi.fn(async (_key: string, _opts?: unknown): Promise<unknown> => null),
  set: vi.fn(async (_key: string, _value: string) => ({ modified: true })),
  setJSON: vi.fn(async (_key: string, _value: unknown, _opts?: unknown) => ({ modified: true })),
  delete: vi.fn(async (_key: string) => {}),
  list: vi.fn(async (): Promise<{ blobs: { key: string; etag: string }[]; directories: string[] }> => ({ blobs: [], directories: [] })),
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

describe('the workshop blob and the remembered commands beside it', () => {
  it('writes the workshop blob bare, exactly the Workshop an older deploy reads', async () => {
    const w = mk(false)
    await new BlobsStore().put(w)
    expect(blobs.setJSON).toHaveBeenLastCalledWith('PINE-42', w)
  })

  it('keeps the commands under a key of their own, dedupe/<code>', async () => {
    const d = { createdAt: 0, version: 3, cmdIds: ['d1:c1', 'd2:c1'] }
    await new BlobsStore().putDedupe('PINE-42', d)
    expect(blobs.setJSON).toHaveBeenLastCalledWith('dedupe/PINE-42', d)
    blobs.get.mockImplementationOnce(async (key: string) => (key === 'dedupe/PINE-42' ? d : null))
    expect(await new BlobsStore().getDedupe('PINE-42')).toEqual(d)
  })

  it('a missing or broken dedupe key is no remembered commands', async () => {
    blobs.get.mockResolvedValueOnce(null)
    expect(await new BlobsStore().getDedupe('PINE-42')).toBeNull()
    blobs.get.mockResolvedValueOnce({ cmdIds: 'x' })
    expect(await new BlobsStore().getDedupe('PINE-42')).toBeNull()
    expect(keysFor(mk(false), null)).toEqual([])
  })

  it('still reads a workshop saved inside a { workshop, cmdIds } wrapper (dev data from before)', async () => {
    const w = mk(true)
    blobs.get.mockResolvedValueOnce({ workshop: w, cmdIds: ['d1:c1'] })
    expect(await new BlobsStore().get('PINE-42')).toEqual(w)
    expect(fromBlob(w)).toEqual(w)
    expect(fromBlob(null)).toBeNull()
  })

  it('trusts the commands only for the same workshop and a state that was saved', () => {
    const w = { ...mk(false), createdAt: 100, version: 7 }
    const d = (createdAt: number, version: number) => ({ createdAt, version, cmdIds: ['d1:c1'] })
    expect(keysFor(w, d(100, 7))).toEqual(['d1:c1'])
    expect(keysFor(w, d(100, 5))).toEqual(['d1:c1'])
    // A newer list than the saved workshop would ack commands whose change was never saved.
    expect(keysFor(w, d(100, 8))).toEqual([])
    // A workshop opened later under the same code.
    expect(keysFor(w, d(99, 3))).toEqual([])
  })

  it('keeps only strings, and only the last ones', () => {
    const many = Array.from({ length: RECENT_CMDS + 5 }, (_, i) => `d1:c${i}`)
    expect(asDedupe({ createdAt: 0, version: 1, cmdIds: [...many, 7, null] })!.cmdIds).toEqual(many.slice(5))
    expect(asDedupe({ createdAt: '0', version: 1, cmdIds: [] })).toBeNull()
  })

  it('an expired workshop goes with its remembered commands', async () => {
    const s = new MemoryStore()
    await s.put(mk(true))
    await s.putDedupe('PINE-42', { createdAt: 0, version: 0, cmdIds: ['d1:c1'] })
    expect(await loadSnapshot(s, 'PINE-42', DEMO_TTL_MS + 1)).toBeNull()
    expect(await s.get('PINE-42')).toBeNull()
    expect(await s.getDedupe('PINE-42')).toBeNull()
    blobs.delete.mockClear()
    await new BlobsStore().delete('PINE-42')
    expect(blobs.delete.mock.calls.map((c) => c[0]).sort()).toEqual(['PINE-42', 'dedupe/PINE-42'])
  })

  it('loadSnapshot reads both; a dedupe read that fails is no remembered commands', async () => {
    const s = new MemoryStore()
    await s.put(mk(false))
    await s.putDedupe('PINE-42', { createdAt: 0, version: 0, cmdIds: ['d1:c1'] })
    expect(await loadSnapshot(s, 'PINE-42', 0)).toEqual({ workshop: mk(false), cmdIds: ['d1:c1'] })
    vi.spyOn(s, 'getDedupe').mockRejectedValueOnce(new Error('blobs hiccup'))
    expect(await loadSnapshot(s, 'PINE-42', 0)).toEqual({ workshop: mk(false), cmdIds: [] })
  })
})

describe('a workshop is created only under a free code', () => {
  it('MemoryStore.create writes a new code and refuses one that is taken, leaving it as it was', async () => {
    const s = new MemoryStore()
    expect(await s.create(mk(false))).toBe(true)
    expect(await s.create({ ...mk(true), country: 'US' })).toBe(false)
    expect(await s.get('PINE-42')).toEqual(mk(false))
  })

  it('BlobsStore.create is a write only if new, and says whether it wrote', async () => {
    const w = mk(false)
    blobs.setJSON.mockResolvedValueOnce({ modified: true })
    expect(await new BlobsStore().create(w)).toBe(true)
    expect(blobs.setJSON).toHaveBeenLastCalledWith('PINE-42', w, { onlyIfNew: true })
    blobs.setJSON.mockResolvedValueOnce({ modified: false })
    expect(await new BlobsStore().create(w)).toBe(false)
  })
})

describe('listing and deleting the remembered commands', () => {
  it('MemoryStore.list gives every key, as BlobsStore does: the codes and their dedupe/<code> keys', async () => {
    const s = new MemoryStore()
    await s.put(mk(false))
    await s.put({ ...mk(false), code: 'STAR-22' })
    await s.putDedupe('PINE-42', { createdAt: 0, version: 0, cmdIds: [] })
    await s.putDedupe('MINT-77', { createdAt: 0, version: 0, cmdIds: [] })
    await s.putCounter('packed-2026-12-05', 3)
    expect((await s.list()).sort()).toEqual(['PINE-42', 'STAR-22', 'dedupe/MINT-77', 'dedupe/PINE-42'])
    await s.deleteDedupe('MINT-77')
    expect((await s.list()).sort()).toEqual(['PINE-42', 'STAR-22', 'dedupe/PINE-42'])
  })

  it('BlobsStore.list gives the keys of the workshops store; deleteDedupe deletes only dedupe/<code>', async () => {
    blobs.list.mockResolvedValueOnce({ blobs: [{ key: 'PINE-42', etag: 'a' }, { key: 'dedupe/PINE-42', etag: 'b' }], directories: [] })
    expect(await new BlobsStore().list()).toEqual(['PINE-42', 'dedupe/PINE-42'])
    blobs.delete.mockClear()
    await new BlobsStore().deleteDedupe('PINE-42')
    expect(blobs.delete.mock.calls.map((c) => c[0])).toEqual(['dedupe/PINE-42'])
  })

  it('a dedupe delete that fails does not fail BlobsStore.delete, nor loadLive of an expired workshop', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    blobs.delete.mockImplementation(async (key: string) => { if (key.startsWith('dedupe/')) throw new Error('blobs hiccup') })
    try {
      await expect(new BlobsStore().delete('PINE-42')).resolves.toBeUndefined()
      blobs.get.mockImplementationOnce(async () => mk(true))
      expect(await loadLive(new BlobsStore(), 'PINE-42', DEMO_TTL_MS + 1)).toBeNull()
      expect(error).toHaveBeenCalled()
      // The workshop's own delete still has to work: that one is not swallowed.
      blobs.delete.mockImplementation(async (key: string) => { if (!key.startsWith('dedupe/')) throw new Error('blobs down') })
      await expect(new BlobsStore().delete('PINE-42')).rejects.toThrow('blobs down')
    } finally {
      blobs.delete.mockImplementation(async () => {})
      error.mockRestore()
    }
  })
})

describe('a list newer than its workshop (a ghost) is deleted when the workshop loads', () => {
  it('deletes it, and trusts none of it', async () => {
    const s = new MemoryStore()
    await s.put({ ...mk(false), version: 5 })
    await s.putDedupe('PINE-42', { createdAt: 0, version: 8, cmdIds: ['d2:ghost'] })
    expect((await loadSnapshot(s, 'PINE-42', 0))!.cmdIds).toEqual([])
    expect(await s.getDedupe('PINE-42')).toBeNull()
  })

  it('leaves a list that is trusted, or one of another workshop under the same code', async () => {
    const s = new MemoryStore()
    await s.put({ ...mk(false), version: 5 })
    const mine = { createdAt: 0, version: 5, cmdIds: ['d2:c1'] }
    await s.putDedupe('PINE-42', mine)
    expect((await loadSnapshot(s, 'PINE-42', 0))!.cmdIds).toEqual(['d2:c1'])
    expect(await s.getDedupe('PINE-42')).toEqual(mine)
    const older = { createdAt: -1, version: 9, cmdIds: ['d2:old'] }
    await s.putDedupe('PINE-42', older)
    expect((await loadSnapshot(s, 'PINE-42', 0))!.cmdIds).toEqual([])
    expect(await s.getDedupe('PINE-42')).toEqual(older)
  })

  it('fails the load when the ghost cannot be deleted, so it never outlives a later save', async () => {
    const s = new MemoryStore()
    await s.put({ ...mk(false), version: 5 })
    await s.putDedupe('PINE-42', { createdAt: 0, version: 8, cmdIds: ['d2:ghost'] })
    vi.spyOn(s, 'deleteDedupe').mockRejectedValueOnce(new Error('blobs hiccup'))
    await expect(loadSnapshot(s, 'PINE-42', 0)).rejects.toThrow('blobs hiccup')
  })
})
