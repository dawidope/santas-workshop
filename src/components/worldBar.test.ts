import { describe, expect, it } from 'vitest'
import { worldLines } from './worldLines.ts'

describe('worldLines', () => {
  it('always shows packed today', () => {
    expect(worldLines({ packedToday: 12, open: null, countries: null, recent: [] }, 'en', 0)).toEqual(['Gifts packed today in all workshops: 12'])
  })

  it('shows open workshops and a recent takeoff', () => {
    expect(worldLines({ packedToday: 3, open: 14, countries: 6, recent: [{ country: 'CA', at: 60_000 }] }, 'en', 90_000))
      .toEqual(['Gifts packed today in all workshops: 3', 'Workshops open right now: 14 in 6 countries', 'A sleigh just took off from Canada!'])
  })

  it('says "1 country" when all the open workshops share one', () => {
    expect(worldLines({ packedToday: 3, open: 2, countries: 1, recent: [] }, 'en', 0))
      .toEqual(['Gifts packed today in all workshops: 3', 'Workshops open right now: 2 in 1 country'])
  })

  it('hides takeoffs older than 2 minutes', () => {
    const world = { packedToday: 3, open: null, countries: null, recent: [{ country: 'CA', at: 60_000 }] }
    expect(worldLines(world, 'en', 60_000 + 119_999)).toHaveLength(2)
    expect(worldLines(world, 'en', 60_000 + 120_000)).toEqual(['Gifts packed today in all workshops: 3'])
  })

  it('speaks only of the latest takeoff', () => {
    const world = { packedToday: 0, open: null, countries: null, recent: [{ country: 'CA', at: 1000 }, { country: 'JP', at: 500 }] }
    expect(worldLines(world, 'en', 2000)).toEqual(['Gifts packed today in all workshops: 0', 'A sleigh just took off from Canada!'])
    expect(worldLines(world, 'en', 121_000)).toEqual(['Gifts packed today in all workshops: 0'])
  })

  it('falls back to the code for a country it cannot name', () => {
    const world = { packedToday: 0, open: null, countries: null, recent: [{ country: '??', at: 0 }] }
    expect(worldLines(world, 'en', 1)[1]).toBe('A sleigh just took off from ??!')
  })
})
