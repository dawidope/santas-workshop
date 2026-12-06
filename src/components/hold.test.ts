import { describe, expect, it } from 'vitest'
import { isPrimaryPress } from './hold.ts'

describe('isPrimaryPress', () => {
  it('is a finger, a pen tip or the left mouse button', () => {
    expect(isPrimaryPress({ button: 0, pointerType: 'touch' })).toBe(true)
    expect(isPrimaryPress({ button: 0, pointerType: 'pen' })).toBe(true)
    expect(isPrimaryPress({ button: 0, pointerType: 'mouse' })).toBe(true)
  })
  it('is not a second finger while the first is still down', () => {
    expect(isPrimaryPress({ button: 0, pointerType: 'touch', isPrimary: true })).toBe(true)
    expect(isPrimaryPress({ button: 0, pointerType: 'touch', isPrimary: false })).toBe(false)
  })
  it('is not the middle or the right mouse button, nor a pen\'s side button', () => {
    expect(isPrimaryPress({ button: 1, pointerType: 'mouse' })).toBe(false)
    expect(isPrimaryPress({ button: 2, pointerType: 'mouse' })).toBe(false)
    expect(isPrimaryPress({ button: 2, pointerType: 'pen' })).toBe(false)
  })
})
