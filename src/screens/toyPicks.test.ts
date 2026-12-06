import { describe, expect, it } from 'vitest'
import { toysIn } from '../../shared/catalog.ts'
import { MAX_TOYS } from '../../shared/rules.ts'
import type { ToyId } from '../../shared/types.ts'
import { togglePick } from './toyPicks.ts'

describe('togglePick', () => {
  it('adds up to 3 and reports full on the 4th', () => {
    let picks: ToyId[] = []
    for (const toy of ['car', 'teddy', 'blocks'] as ToyId[]) {
      const next = togglePick(picks, toy, MAX_TOYS)
      expect(next.full).toBe(false)
      picks = next.picks
    }
    expect(picks).toEqual(['car', 'teddy', 'blocks'])
    const fourth = togglePick(picks, 'drum', MAX_TOYS)
    expect(fourth.full).toBe(true)
    expect(fourth.picks).toEqual(['car', 'teddy', 'blocks'])
  })

  it('removes a picked toy', () => {
    expect(togglePick(['car', 'teddy'], 'car', MAX_TOYS)).toEqual({ picks: ['teddy'], full: false })
    // Even from a full letter: taking one out is never "full".
    expect(togglePick(['car', 'teddy', 'blocks'], 'teddy', MAX_TOYS)).toEqual({ picks: ['car', 'blocks'], full: false })
  })

  it('keeps picks across groups', () => {
    const [m1, m2] = toysIn('move')
    const [c1] = toysIn('cuddly')
    let picks: ToyId[] = []
    picks = togglePick(picks, m1, MAX_TOYS).picks
    // The child turns to the cuddly group and picks there: the picks know nothing of the group on show.
    picks = togglePick(picks, c1, MAX_TOYS).picks
    picks = togglePick(picks, m2, MAX_TOYS).picks
    expect(picks).toEqual([m1, c1, m2])
  })

  it('does not change the list it was given', () => {
    const picks: ToyId[] = ['car']
    togglePick(picks, 'teddy', MAX_TOYS)
    togglePick(picks, 'car', MAX_TOYS)
    expect(picks).toEqual(['car'])
  })
})
