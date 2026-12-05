import { describe, expect, it } from 'vitest'
import type { Device, Flight } from '../shared/types.ts'
import { isLocalFlight } from './useLocalFlight.ts'

const flight = (round: number): Flight => ({ round, startsAt: 1000, endsAt: 9000, stops: ['home'] })
const device = (id: string, role: Device['role'], online = true): Device => ({ id, role, personId: null, online, lastSeen: 0 })

describe('isLocalFlight', () => {
  it('is false when nothing is flying', () => {
    expect(isLocalFlight(null, 1, [device('a', 'elf')])).toBe(false)
  })

  it('is false when this device did not press Take off', () => {
    expect(isLocalFlight(flight(1), null, [device('a', 'elf')])).toBe(false)
  })

  it('is true for the device that started this flight when no board is there', () => {
    expect(isLocalFlight(flight(2), 2, [device('a', 'elf'), device('b', 'letters')])).toBe(true)
  })

  it('is false for a flight of another round', () => {
    expect(isLocalFlight(flight(3), 2, [device('a', 'elf')])).toBe(false)
  })

  it('leaves the flight to an online board', () => {
    expect(isLocalFlight(flight(2), 2, [device('a', 'elf'), device('tv', 'board')])).toBe(false)
  })

  it('ignores a board that is offline', () => {
    expect(isLocalFlight(flight(2), 2, [device('a', 'santa'), device('tv', 'board', false)])).toBe(true)
  })
})
