import { describe, expect, it } from 'vitest'
import { botTick } from './bots.ts'
import { KIDS } from './kids.ts'
import { TOYS } from './catalog.ts'
import { RECENT_KIDS } from './rules.ts'
import { base, kidLetter, ok } from './testkit.ts'

const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }
const lcg = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const res = (r: ReturnType<typeof botTick>) => ok(r!)

describe('botTick', () => {
  it('schedules the next kid letter 8-20 s ahead in few mode', () => {
    expect(res(botTick(base(), 1000, seq(0))).workshop.nextKidAt).toBe(9000)
    expect(res(botTick(base(), 1000, seq(0.5))).workshop.nextKidAt).toBe(15000)
  })
  it('uses 4-8 s in many mode', () => {
    const w = base(); w.settings.worldLetters = 'many'
    expect(res(botTick(w, 1000, seq(0))).workshop.nextKidAt).toBe(5000)
  })
  it('slows to 60-120 s (few) and 30-60 s (many) while the family writes', () => {
    const w = base(); w.lastFamilyLetterAt = 900_000
    expect(res(botTick(w, 1_000_000, seq(0))).workshop.nextKidAt).toBe(1_060_000)
    w.settings.worldLetters = 'many'
    expect(res(botTick(w, 1_000_000, seq(0))).workshop.nextKidAt).toBe(1_030_000)
    const old = base(); old.lastFamilyLetterAt = 100
    expect(res(botTick(old, 1_000_000, seq(0))).workshop.nextKidAt).toBe(1_008_000)
  })
  it('adds a kid letter when due', () => {
    const w = base(); w.nextKidAt = 9000
    const r = res(botTick(w, 9000, seq(0.3)))
    const l = r.workshop.letters[0]
    expect(l.id).toBe('L1')
    expect(r.workshop.seq).toBe(1)
    expect(l.from.kind).toBe('kid')
    expect(l.status).toBe('written')
    expect(l.items.length).toBeGreaterThanOrEqual(1)
    expect(l.items.length).toBeLessThanOrEqual(3)
    expect(new Set(l.items.map((i) => i.toy)).size).toBe(l.items.length)
    expect(l.items.every((i) => TOYS.some((t) => t.id === i.toy) && !i.packed && !i.surprise)).toBe(true)
    expect(l.reindeer).toBeGreaterThanOrEqual(1)
    expect(l.reindeer).toBeLessThanOrEqual(3)
    expect(r.fx).toEqual([{ kind: 'newLetter', letterId: 'L1' }])
    expect(r.workshop.nextKidAt).toBeNull()
    expect(l.from.kind === 'kid' && r.workshop.recentKids[0] === l.from.kidId).toBe(true)
    expect(r.workshop.version).toBe(w.version + 1)
    expect(r.workshop.updatedAt).toBe(9000)
    expect(w.letters.length).toBe(0)
  })
  it('never picks one of the last 6 kids', () => {
    let w = base(); w.settings.worldLetters = 'many'
    const random = lcg(7)
    let now = 0
    for (let i = 0; i < 200; i++) {
      now += 10_000
      const before = w.recentKids.slice(0, RECENT_KIDS)
      w.letters = []
      w.nextKidAt = now
      const r = res(botTick(w, now, random))
      const l = r.workshop.letters[0]
      const kid = l.from.kind === 'kid' ? l.from.kidId : ''
      expect(KIDS.some((k) => k.id === kid)).toBe(true)
      expect(before).not.toContain(kid)
      expect(r.workshop.recentKids.length).toBeLessThanOrEqual(RECENT_KIDS)
      w = r.workshop
    }
  })
  it('does nothing when worldLetters is off or the queue is full', () => {
    const off = base(); off.settings.worldLetters = 'off'
    expect(botTick(off, 1000, seq(0))).toBeNull()
    off.nextKidAt = 5000
    const r = res(botTick(off, 9000, seq(0)))
    expect(r.workshop.nextKidAt).toBeNull()
    expect(r.workshop.letters.length).toBe(0)
    const full = kidLetter(kidLetter(base(), 'mateo', 'written'), 'yuki', 'packing')
    expect(botTick(full, 1000, seq(0))).toBeNull()
    full.nextKidAt = 500
    const r2 = res(botTick(full, 1000, seq(0)))
    expect(r2.workshop.nextKidAt).toBeNull()
    expect(r2.workshop.letters.length).toBe(2)
    expect(r2.fx).toEqual([])
  })
  it('lands the flight: kid letters are thanked, family letters stay flown', () => {
    const w = base()
    w.settings.worldLetters = 'off'
    w.round = 2
    w.flight = { round: 1, startsAt: 0, endsAt: 5000, stops: ['MX', 'home'] }
    kidLetter(w, 'mateo', 'flown', { round: 1, items: [{ toy: 'car', packed: true, surprise: false }, { toy: 'ball', packed: true, surprise: false }], reindeer: 2 })
    kidLetter(w, 'yuki', 'flown', { round: 1 })
    kidLetter(w, 'lukas', 'flown', { round: 0 })
    kidLetter(w, 'ingrid', 'written')
    w.letters.push({ ...structuredClone(w.letters[0]), id: 'Lfam', from: { kind: 'person', personId: 'p_ania01' } })
    expect(botTick(w, 4999, seq(0))).toBeNull()
    const r = res(botTick(w, 5000, seq(0)))
    expect(r.workshop.flight).toBeNull()
    expect(r.fx).toEqual([{ kind: 'landed' }, { kind: 'thanked', letterId: 'L1' }, { kind: 'thanked', letterId: 'L2' }])
    const byId = (id: string) => r.workshop.letters.find((l) => l.id === id)!
    expect(byId('L1').status).toBe('thanked')
    expect(byId('L1').thanks).toEqual({ cookies: 2, carrots: 2 })
    expect(byId('L3').status).toBe('flown')
    expect(byId('L4').status).toBe('written')
    expect(byId('Lfam').status).toBe('flown')
    expect(w.flight).not.toBeNull()
  })
  it('returns null when nothing changes', () => {
    const w = base(); w.nextKidAt = 9000
    expect(botTick(w, 8999, seq(0))).toBeNull()
  })
})
