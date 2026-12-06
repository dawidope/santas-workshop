import { expect, it } from 'vitest'
import { AVATARS, TOYS, TOY_GROUPS, toysIn } from './catalog.ts'

it('has 24 unique toys in 4 groups of 6', () => {
  expect(TOYS).toHaveLength(24)
  expect(new Set(TOYS.map((t) => t.id)).size).toBe(24)
  expect(TOY_GROUPS).toEqual(['move', 'cuddly', 'build', 'play'])
  expect(TOY_GROUPS.map((g) => toysIn(g).length)).toEqual([6, 6, 6, 6])
})
it('keeps the original 12 toys', () => {
  const ids = TOYS.map((t) => t.id)
  for (const id of ['car', 'teddy', 'ball', 'doll', 'blocks', 'train', 'dino', 'plane', 'robot', 'book', 'puzzle', 'drum'])
    expect(ids).toContain(id)
})
it('groups toys as in the spec table', () => {
  expect(toysIn('move')).toEqual(['car', 'train', 'plane', 'rocket', 'boat', 'tractor'])
  expect(toysIn('play')).toEqual(['drum', 'book', 'ball', 'crayons', 'guitar', 'sled'])
})
it('has 8 unique avatars', () => expect(new Set(AVATARS).size).toBe(8))
