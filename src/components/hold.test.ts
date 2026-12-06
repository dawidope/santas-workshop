import { describe, expect, it } from 'vitest'
import { isPrimaryPress, SETTINGS_ARM_MS, sheetArmed, sheetTapCloses } from './hold.ts'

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

describe('sheetArmed', () => {
  it('ignores the tap that the lifting finger leaves behind', () => {
    expect(sheetArmed(1000, 1000)).toBe(false)
    expect(sheetArmed(1000, 1499)).toBe(false)
  })
  it('lets a deliberate tap close the sheet from 500 ms on, so nobody is trapped', () => {
    expect(SETTINGS_ARM_MS).toBe(500)
    expect(sheetArmed(1000, 1500)).toBe(true)
    expect(sheetArmed(1000, 1600)).toBe(true)
  })
  it('guards a finger or a pen, never a mouse or the keyboard', () => {
    expect(sheetTapCloses(1000, 1100, 'touch')).toBe(false)
    expect(sheetTapCloses(1000, 1100, 'pen')).toBe(false)
    expect(sheetTapCloses(1000, 1600, 'touch')).toBe(true)
    expect(sheetTapCloses(1000, 1100, 'mouse')).toBe(true)
    // A click made with Enter or Space carries an empty pointer type.
    expect(sheetTapCloses(1000, 1100, '')).toBe(true)
    // An old browser's click has no pointer type: guarded, to be safe.
    expect(sheetTapCloses(1000, 1100, undefined)).toBe(false)
    expect(sheetTapCloses(1000, 1600, undefined)).toBe(true)
  })
})
