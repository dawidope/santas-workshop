import { describe, expect, it } from 'vitest'
import { trapFocus } from './focusTrap.ts'

describe('trapFocus', () => {
  it('lets Tab move on inside the dialog', () => {
    expect(trapFocus(5, 0, false)).toBeNull()
    expect(trapFocus(5, 3, false)).toBeNull()
    expect(trapFocus(5, 4, true)).toBeNull()
    expect(trapFocus(5, 1, true)).toBeNull()
  })
  it('wraps from the last control to the first, and back', () => {
    expect(trapFocus(5, 4, false)).toBe(0)
    expect(trapFocus(5, 0, true)).toBe(4)
  })
  it('brings focus in from the dialog itself or from outside it', () => {
    expect(trapFocus(5, -1, false)).toBe(0)
    expect(trapFocus(5, -1, true)).toBe(4)
  })
  it('keeps focus on the dialog when it has nothing to focus', () => {
    expect(trapFocus(0, -1, false)).toBe(-1)
    expect(trapFocus(0, -1, true)).toBe(-1)
  })
})
