import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PERSIST_DEBOUNCE_MS } from '../shared/rules.ts'
import { MemoryStore } from './store.ts'
import { World } from './world.ts'

const D1 = Date.UTC(2026, 11, 5, 23, 59, 0)
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('World', () => {
  it('counts packed gifts for today and resets at UTC midnight', async () => {
    let t = D1
    const store = new MemoryStore()
    await store.putCounter('packed-2026-12-05', 10)
    const w = new World({ store, now: () => t })
    await w.load()
    expect(w.view([]).packedToday).toBe(10)
    w.addPacked(3)
    w.addPacked(2)
    expect(w.view([]).packedToday).toBe(15)
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect(await store.getCounter('packed-2026-12-05')).toBe(15)
    t = Date.UTC(2026, 11, 6, 0, 0, 1)
    expect(w.view([]).packedToday).toBe(0)
    w.addPacked(1)
    expect(w.view([]).packedToday).toBe(1)
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect(await store.getCounter('packed-2026-12-06')).toBe(1)
    expect(await store.getCounter('packed-2026-12-05')).toBe(15)
  })
  it('flush writes a pending counter at once and cancels the timer', async () => {
    const store = new MemoryStore()
    const w = new World({ store, now: () => D1 })
    await w.flush()
    expect(await store.getCounter('packed-2026-12-05')).toBe(0)
    w.addPacked(3)
    await w.flush()
    expect(await store.getCounter('packed-2026-12-05')).toBe(3)
    expect(vi.getTimerCount()).toBe(0)
    await store.putCounter('packed-2026-12-05', 99)
    await vi.advanceTimersByTimeAsync(PERSIST_DEBOUNCE_MS)
    expect(await store.getCounter('packed-2026-12-05')).toBe(99)
  })
  it('shows open and countries only with at least 2 visible rooms', () => {
    const w = new World({ store: new MemoryStore(), now: () => D1 })
    expect(w.view([{ country: 'PL', showOnMap: true }]).open).toBeNull()
    const v = w.view([{ country: 'PL', showOnMap: true }, { country: 'US', showOnMap: true }])
    expect(v.open).toBe(2)
    expect(v.countries).toBe(2)
    const hidden = w.view([{ country: 'PL', showOnMap: true }, { country: 'US', showOnMap: false }])
    expect(hidden.open).toBeNull()
    expect(hidden.countries).toBeNull()
    const same = w.view([{ country: 'PL', showOnMap: true }, { country: 'PL', showOnMap: true }, { country: 'US', showOnMap: false }])
    expect(same.open).toBe(2)
    expect(same.countries).toBe(1)
  })
  it('keeps the 5 newest visible takeoffs, newest first', () => {
    let t = 1000
    const w = new World({ store: new MemoryStore(), now: () => t })
    for (const c of ['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7']) { t += 10; w.recordTakeoff({ country: c, showOnMap: true }) }
    w.recordTakeoff({ country: 'HID', showOnMap: false })
    w.recordTakeoff({ country: null, showOnMap: true })
    expect(w.view([]).recent).toEqual([
      { country: 'G7', at: 1070 }, { country: 'F6', at: 1060 }, { country: 'E5', at: 1050 },
      { country: 'D4', at: 1040 }, { country: 'C3', at: 1030 },
    ])
  })
})
