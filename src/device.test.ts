import { describe, expect, it } from 'vitest'
import { getDeviceId, lastWorkshop, recallSeat, rememberSeat } from './device.ts'

function fakeStorage(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size },
  }
}

describe('device', () => {
  it('creates and persists a device id', () => {
    const s = fakeStorage()
    const a = getDeviceId('', s)
    expect(a.length).toBeGreaterThan(8)
    expect(getDeviceId('', s)).toBe(a)
    expect(s.getItem('sw:device')).toBe(a)
  })
  it('survives a storage that throws', () => {
    const bad = { ...fakeStorage(), getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } } as Storage
    const a = getDeviceId('', bad)
    expect(a.length).toBeGreaterThan(8)
    expect(getDeviceId('', bad)).toBe(a)
  })
  it('uses ?device= without persisting it', () => {
    const s = fakeStorage()
    expect(getDeviceId('?device=demo-tv-ab12', s)).toBe('demo-tv-ab12')
    expect(s.getItem('sw:device')).toBeNull()
  })
  it('remembers seats per device and code', () => {
    const s = fakeStorage()
    rememberSeat(s, 'd1', 'PINE-42', { role: 'elf', personId: null })
    rememberSeat(s, 'd1', 'FIR-11', { role: 'letters', personId: 'p1' })
    expect(recallSeat(s, 'd1', 'PINE-42')).toEqual({ role: 'elf', personId: null })
    expect(recallSeat(s, 'd1', 'FIR-11')).toEqual({ role: 'letters', personId: 'p1' })
    expect(recallSeat(s, 'd2', 'PINE-42')).toBeNull()
    expect(lastWorkshop(s, 'd1')).toBe('FIR-11')
    expect(lastWorkshop(s, 'd2')).toBeNull()
  })
  it('never throws from seat memory when storage throws', () => {
    const boom = () => { throw new Error('x') }
    const bad = { ...fakeStorage(), getItem: boom, setItem: boom } as Storage
    expect(() => rememberSeat(bad, 'd1', 'PINE-42', { role: 'elf', personId: null })).not.toThrow()
    expect(recallSeat(bad, 'd1', 'PINE-42')).toBeNull()
    expect(lastWorkshop(bad, 'd1')).toBeNull()
  })
})
