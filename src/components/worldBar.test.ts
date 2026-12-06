import { describe, expect, it } from 'vitest'
import { countryInSentence, countryName, newsLeftMs, TAKEOFF_NEWS_MS, worldItems, worldLines } from './worldLines.ts'

describe('countryInSentence', () => {
  it('puts "the" before the countries that take it in English', () => {
    expect(countryInSentence('en', 'US')).toBe('the United States')
    expect(countryInSentence('en', 'NL')).toBe('the Netherlands')
    expect(countryInSentence('en', 'PH')).toBe('the Philippines')
    expect(countryInSentence('en', 'gb')).toBe('the United Kingdom')
  })

  it('leaves every other country, and Polish, as countryName has it', () => {
    expect(countryInSentence('en', 'MX')).toBe('Mexico')
    expect(countryInSentence('en', '??')).toBe('??')
    expect(countryInSentence('pl', 'US')).toBe(countryName('pl', 'US'))
    expect(countryInSentence('pl', 'NL')).toBe(countryName('pl', 'NL'))
  })
})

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

  it('says "the" for a takeoff from the United States', () => {
    const world = { packedToday: 0, open: null, countries: null, recent: [{ country: 'US', at: 0 }] }
    expect(worldLines(world, 'en', 1)[1]).toBe('A sleigh just took off from the United States!')
  })

  it('falls back to the code for a country it cannot name', () => {
    const world = { packedToday: 0, open: null, countries: null, recent: [{ country: '??', at: 0 }] }
    expect(worldLines(world, 'en', 1)[1]).toBe('A sleigh just took off from ??!')
  })
})

describe('newsLeftMs', () => {
  const world = (at: number) => ({ packedToday: 1, open: 2, countries: 1, recent: [{ country: 'MX', at }] })

  it('is null when no takeoff is news', () => {
    expect(newsLeftMs({ packedToday: 1, open: null, countries: null, recent: [] }, 5000)).toBeNull()
    expect(newsLeftMs(world(1000), 1000 + TAKEOFF_NEWS_MS)).toBeNull()
  })

  it('counts down to the end of the two minutes exactly', () => {
    expect(newsLeftMs(world(1000), 1000)).toBe(TAKEOFF_NEWS_MS)
    expect(newsLeftMs(world(1000), 1000 + TAKEOFF_NEWS_MS - 1)).toBe(1)
  })

  it('agrees with worldItems about the last moment', () => {
    const w = world(1000)
    for (const now of [1000, 60_000, 1000 + TAKEOFF_NEWS_MS - 1, 1000 + TAKEOFF_NEWS_MS, 1000 + TAKEOFF_NEWS_MS + 1]) {
      expect(newsLeftMs(w, now) !== null, String(now)).toBe(worldItems(w, 'en', now).some((i) => i.kind === 'takeoff'))
    }
  })
})
