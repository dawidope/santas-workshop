import { describe, expect, it } from 'vitest'
import { fxSound } from './fxSound.ts'
import type { FxKind } from '../../shared/protocol.ts'
import type { Role } from '../../shared/types.ts'

const ctx = (role: Role | null, o: Partial<{ mine: string[]; quiet: boolean; loud: boolean; watching: boolean }> = {}) =>
  ({ role, myLetterIds: new Set(o.mine ?? []), quiet: o.quiet ?? false, loud: o.loud ?? false, watching: o.watching })

describe('fxSound', () => {
  it('maps fx to sounds per role as in the table', () => {
    const table: Record<FxKind, Record<string, string | null>> = {
      newLetter: { board: 'bell', elf: 'bell', letters: null, santa: null },
      packed: { board: null, elf: 'pop', letters: null, santa: null },
      inSleigh: { board: 'stamp', elf: 'stamp', letters: null, santa: null },
      sleighFull: { board: 'jingle', elf: 'jingle', letters: null, santa: 'jingle' },
      takeoff: { board: 'whoosh', elf: 'whoosh', letters: 'whoosh', santa: 'whoosh' },
      landed: { board: 'chime', elf: null, letters: null, santa: 'chime' },
      delivered: { board: null, elf: null, letters: null, santa: 'chime' },
      thanked: { board: 'bell', elf: null, letters: null, santa: null },
      dropped: { board: 'pop', elf: null, letters: null, santa: null },
    }
    for (const [kind, row] of Object.entries(table))
      for (const [role, sound] of Object.entries(row))
        expect(fxSound({ kind: kind as FxKind, letterId: 'L1' }, ctx(role as Role)), `${kind}/${role}`).toBe(sound)
  })
  it('pops on the board only when loud; delivered chimes for my own letter', () => {
    expect(fxSound({ kind: 'packed' }, ctx('board', { loud: true }))).toBe('pop')
    expect(fxSound({ kind: 'delivered', letterId: 'L1' }, ctx('letters', { mine: ['L1'] }))).toBe('chime')
    expect(fxSound({ kind: 'delivered', letterId: 'L2' }, ctx('letters', { mine: ['L1'] }))).toBeNull()
    expect(fxSound({ kind: 'takeoff' }, ctx(null))).toBeNull()
  })
  it('a dropped gift pops where the flight is watched: the TV, or the elf screen that plays it with no TV', () => {
    expect(fxSound({ kind: 'dropped', stop: 'MX' }, ctx('elf', { watching: true }))).toBe('pop')
    expect(fxSound({ kind: 'dropped', stop: 'MX' }, ctx('elf', { watching: false }))).toBeNull()
    // Santa's phone pops on the tap itself, and a letter writer's phone stays out of it.
    expect(fxSound({ kind: 'dropped', stop: 'MX' }, ctx('santa', { watching: true }))).toBeNull()
    expect(fxSound({ kind: 'dropped', stop: 'MX' }, ctx('letters', { watching: true }))).toBeNull()
    expect(fxSound({ kind: 'dropped', stop: 'MX' }, ctx('board', { quiet: true }))).toBeNull()
  })
  it('fxSound returns null in quiet frames', () => {
    for (const kind of ['newLetter', 'takeoff', 'sleighFull', 'landed'] as FxKind[])
      expect(fxSound({ kind }, ctx('board', { quiet: true, loud: true }))).toBeNull()
  })
})
