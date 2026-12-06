import { beforeEach, describe, expect, it } from 'vitest'
import type { Device, Flight } from '../shared/types.ts'
import { COUNTDOWN_MS } from '../shared/rules.ts'
import { claimLocalTakeoff, isLocalFlight, MARK_TTL_MS, markLocalTakeoff, resetLocalTakeoff } from './useLocalFlight.ts'

const flight = (round: number, startsAt = 1000): Flight => ({ round, startsAt, endsAt: startsAt + 8000, stops: ['home'] })
const device = (id: string, role: Device['role'], online = true): Device => ({ id, role, personId: null, online, lastSeen: 0 })

describe('isLocalFlight', () => {
  it('is false when nothing is flying', () => {
    expect(isLocalFlight(null, 1000, [device('a', 'elf')])).toBe(false)
  })

  it('is false when this device did not press Take off', () => {
    expect(isLocalFlight(flight(1), null, [device('a', 'elf')])).toBe(false)
  })

  it('is true for the device that started this flight when no board is there', () => {
    expect(isLocalFlight(flight(2, 5000), 5000, [device('a', 'elf'), device('b', 'letters')])).toBe(true)
  })

  it('is false for another flight', () => {
    expect(isLocalFlight(flight(3, 9000), 5000, [device('a', 'elf')])).toBe(false)
  })

  it('leaves the flight to an online board', () => {
    expect(isLocalFlight(flight(2), 1000, [device('a', 'elf'), device('tv', 'board')])).toBe(false)
  })

  it('ignores a board that is offline', () => {
    expect(isLocalFlight(flight(2), 1000, [device('a', 'santa'), device('tv', 'board', false)])).toBe(true)
  })

  it('is false on the device that steers the sleigh: it has the cockpit', () => {
    const piloted: Flight = { ...flight(2), mode: 'santa', pilot: 'a' }
    expect(isLocalFlight(piloted, 1000, [device('a', 'santa')], 'a')).toBe(false)
  })

  it('is true on the elf that pressed the button while a santa steers', () => {
    const piloted: Flight = { ...flight(2), mode: 'santa', pilot: 'a' }
    expect(isLocalFlight(piloted, 1000, [device('a', 'santa'), device('e', 'elf')], 'e')).toBe(true)
  })

  it('is true again once the autopilot has the flight', () => {
    const auto: Flight = { ...flight(2), mode: 'auto', pilot: null }
    expect(isLocalFlight(auto, 1000, [device('a', 'santa')], 'a')).toBe(true)
  })
})

describe('claimLocalTakeoff', () => {
  beforeEach(() => resetLocalTakeoff())

  it('claims the flight that answers this device\'s press', () => {
    markLocalTakeoff(2, 10_000)
    expect(claimLocalTakeoff(null)).toBeNull()
    expect(claimLocalTakeoff(flight(2, 13_000))).toBe(13_000)
    // Every later state of the same flight is still this device's.
    expect(claimLocalTakeoff(flight(2, 13_000))).toBe(13_000)
  })

  it('does not claim a flight of another round, or one set off before the press', () => {
    markLocalTakeoff(2, 10_000)
    expect(claimLocalTakeoff(flight(3, 13_000))).toBeNull()
    expect(claimLocalTakeoff(flight(2, 8_000))).toBeNull()
    expect(claimLocalTakeoff(flight(2, 9_500))).toBe(9_500)
  })

  it('New game, then a new round-1 flight from another screen, is not this device\'s', () => {
    markLocalTakeoff(1, 10_000)
    const mine = flight(1, 13_000)
    expect(isLocalFlight(mine, claimLocalTakeoff(mine), [device('a', 'elf')])).toBe(true)
    // New game: the rounds start over and someone else sends the sleigh off.
    const theirs = flight(1, 60_000)
    expect(isLocalFlight(theirs, claimLocalTakeoff(theirs), [device('a', 'elf')])).toBe(false)
  })

  it('uses the mark up: a press answered once never claims a later flight', () => {
    markLocalTakeoff(1, 10_000)
    expect(claimLocalTakeoff(flight(1, 13_000))).toBe(13_000)
    expect(claimLocalTakeoff(null)).toBe(13_000)
    expect(claimLocalTakeoff(flight(1, 70_000))).toBe(13_000)
  })

  it('forgets a press that no flight answered in time', () => {
    expect(MARK_TTL_MS).toBe(COUNTDOWN_MS + 5000)
    markLocalTakeoff(1, 10_000)
    expect(claimLocalTakeoff(null, 10_000 + MARK_TTL_MS)).toBeNull()
    // Still in time: the answer may take a moment.
    expect(claimLocalTakeoff(flight(1, 13_000), 10_000 + MARK_TTL_MS)).toBe(13_000)

    resetLocalTakeoff()
    markLocalTakeoff(1, 10_000)
    expect(claimLocalTakeoff(null, 10_000 + MARK_TTL_MS + 1)).toBeNull()
    // The press was dropped (say the server refused it), so someone else's later flight is not this device's.
    expect(claimLocalTakeoff(flight(1, 10_500), 10_000 + MARK_TTL_MS + 2)).toBeNull()
  })

  it('forgets the press when this device changes its role', () => {
    markLocalTakeoff(1, 10_000, 'elf')
    expect(claimLocalTakeoff(null, 10_100, 'elf')).toBeNull()
    expect(claimLocalTakeoff(null, 10_200, 'letters')).toBeNull()
    expect(claimLocalTakeoff(flight(1, 13_000), 10_300, 'elf')).toBeNull()
  })

  it('keeps the flight it has claimed through a change of role', () => {
    markLocalTakeoff(1, 10_000, 'santa')
    expect(claimLocalTakeoff(flight(1, 13_000), 10_100, 'santa')).toBe(13_000)
    expect(claimLocalTakeoff(flight(1, 13_000), 10_200, 'elf')).toBe(13_000)
  })
})
