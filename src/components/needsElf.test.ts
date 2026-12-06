import { describe, expect, it } from 'vitest'
import { needsElfMode } from './NeedsElf.tsx'

describe('needsElfMode', () => {
  it("gives the child's phone and Santa's phone a note that cannot be tapped", () => {
    expect(needsElfMode('letters', false)).toBe('note')
    expect(needsElfMode('santa', false)).toBe('note')
    expect(needsElfMode('letters', true)).toBe('note')
    expect(needsElfMode('santa', true)).toBe('note')
  })
  it('keeps the button on the board', () => {
    expect(needsElfMode('board', false)).toBe('button')
  })
  it('never offers a role switch inside a demo frame', () => {
    expect(needsElfMode('board', true)).toBe('note')
  })
  it('says nothing to the elf, or before a role is chosen', () => {
    expect(needsElfMode('elf', false)).toBe('none')
    expect(needsElfMode(null, false)).toBe('none')
  })
})
