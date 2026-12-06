import { describe, expect, it } from 'vitest'
import { capThanks, REST_MS, restMs, swapVisible, THANKS_MAX } from './boardQueue.ts'

describe('capThanks', () => {
  it('leaves a short queue alone', () => {
    expect(capThanks(['a', 'b', 'c'], true)).toEqual(['a', 'b', 'c'])
    expect(capThanks([], false)).toEqual([])
  })

  it('keeps only the newest three when nothing is being said', () => {
    expect(THANKS_MAX).toBe(3)
    expect(capThanks(['a', 'b', 'c', 'd', 'e'], false)).toEqual(['c', 'd', 'e'])
  })

  it('lets the bubble on screen finish, and keeps the newest after it', () => {
    expect(capThanks(['a', 'b', 'c', 'd', 'e'], true)).toEqual(['a', 'd', 'e'])
    expect(capThanks(['a', 'b', 'c', 'd'], true)).toEqual(['a', 'c', 'd'])
  })
})

describe('restMs', () => {
  it('rests five seconds for the banner after a bubble', () => {
    expect(REST_MS).toBe(5000)
    expect(restMs(true, 0)).toBe(5000)
    expect(restMs(true, 2)).toBe(5000)
  })
  it('does not rest when more than two are waiting', () => {
    expect(restMs(true, 3)).toBe(0)
  })
  it('does not rest when no banner wants the corner', () => {
    expect(restMs(false, 0)).toBe(0)
    expect(restMs(false, 3)).toBe(0)
  })
})

describe('swapVisible', () => {
  it('shows "Swap roles!" after a landing, on the ground, with the sleigh not full', () => {
    expect(swapVisible(1, true, false)).toBe(true)
  })
  it('is hidden under "Take off!" while the sleigh is full: its ten seconds have not started', () => {
    expect(swapVisible(1, true, true)).toBe(false)
  })
  it('is hidden in the air, before any landing, and once it has been shown', () => {
    expect(swapVisible(1, false, false)).toBe(false)
    expect(swapVisible(0, true, false)).toBe(false)
    expect(swapVisible(-1, true, false)).toBe(false)
  })
})
