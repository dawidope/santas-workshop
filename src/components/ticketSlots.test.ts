import { describe, expect, it } from 'vitest'
import { closeGaps, seatTickets, ticketFace, ticketForm } from './ticketSlots.ts'

describe('seatTickets', () => {
  it('seats the first letters top down, oldest first', () => {
    expect(seatTickets([], ['L3', 'L2', 'L1'], 3)).toEqual(['L1', 'L2', 'L3'])
  })

  it('keeps every ticket in its slot when a new letter arrives', () => {
    expect(seatTickets(['L1', 'L2', null], ['L3', 'L2', 'L1'], 3)).toEqual(['L1', 'L2', 'L3'])
  })

  it('leaves a hole where a ticket left and fills it with the next letter', () => {
    const afterLeaving = seatTickets(['L1', 'L2', 'L3', 'L4', 'L5'], ['L5', 'L4', 'L3', 'L1'], 5)
    expect(afterLeaving).toEqual(['L1', null, 'L3', 'L4', 'L5'])
    expect(seatTickets(afterLeaving, ['L6', 'L5', 'L4', 'L3', 'L1'], 5)).toEqual(['L1', 'L6', 'L3', 'L4', 'L5'])
  })

  it('gives the slot of the oldest letter to the sixth one', () => {
    expect(seatTickets(['L1', 'L2', 'L3', 'L4', 'L5'], ['L6', 'L5', 'L4', 'L3', 'L2'], 5)).toEqual(['L6', 'L2', 'L3', 'L4', 'L5'])
  })

  it('moves tickets up only when the board has fewer slots than before', () => {
    expect(seatTickets(['L1', null, null, 'L4', null], ['L4', 'L1'], 3)).toEqual(['L1', 'L4', null])
  })

  it('gives the same seats when asked twice', () => {
    const once = seatTickets(['L1', null, 'L3'], ['L4', 'L3', 'L1'], 3)
    expect(seatTickets(once, ['L4', 'L3', 'L1'], 3)).toEqual(once)
  })
})

describe('closeGaps', () => {
  it('moves tickets up into free slots and keeps their order', () => {
    expect(closeGaps(['L1', null, 'L3', null, 'L5'])).toEqual(['L1', 'L3', 'L5', null, null])
  })

  it('leaves a column without gaps as it is, and the seats stay put afterwards', () => {
    const closed = closeGaps(['L1', 'L2', null])
    expect(closed).toEqual(['L1', 'L2', null])
    expect(seatTickets(closeGaps(['L1', null, 'L3']), ['L3', 'L1'], 3)).toEqual(['L1', 'L3', null])
  })
})

describe('ticketForm', () => {
  it('turns short above the roomy limit and roomy again only below it', () => {
    expect(ticketForm(false, 3, 3)).toBe(false)
    expect(ticketForm(false, 4, 3)).toBe(true)
    expect(ticketForm(true, 3, 3)).toBe(true)
    expect(ticketForm(true, 2, 3)).toBe(false)
  })
})

describe('ticketFace', () => {
  it('shows the animal of someone at home, with no greeting line', () => {
    expect(ticketFace({ kind: 'person', name: 'Zosia', avatar: 'fox' })).toEqual({ avatar: 'fox', flag: 'home', line: false })
  })

  it('keeps the house for a letter whose writer is gone', () => {
    expect(ticketFace({ kind: 'person', name: '', avatar: null })).toEqual({ avatar: null, flag: 'home', line: false })
  })

  it('shows the flag and the greeting of a child far away', () => {
    expect(ticketFace({ kind: 'kid', name: 'Lukas', age: 6, country: 'DE', greeting: 'Frohe Weihnachten!', language: 'de' })).toEqual({ avatar: null, flag: 'DE', line: true })
  })
})
