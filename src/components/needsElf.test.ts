import { describe, expect, it } from 'vitest'
import { needsElfMode } from './NeedsElf.tsx'

describe('needsElfMode', () => {
  it("gives the child's phone a note that cannot be tapped", () => {
    expect(needsElfMode('letters')).toBe('note')
  })
  it("keeps the note's row on Santa's phone, empty: its own heading already says there is no elf (M-4)", () => {
    expect(needsElfMode('santa')).toBe('slot')
  })
  it('lets the board only announce it, as it always did', () => {
    expect(needsElfMode('board')).toBe('announce')
  })
  it('says nothing to the elf, or before a role is chosen', () => {
    expect(needsElfMode('elf')).toBe('none')
    expect(needsElfMode(null)).toBe('none')
  })
  it('never offers a button', () => {
    for (const role of ['letters', 'elf', 'santa', 'board', null] as const) expect(needsElfMode(role)).not.toBe('button')
  })
})
