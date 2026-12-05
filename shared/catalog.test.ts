import { expect, it } from 'vitest'
import { AVATARS, TOYS } from './catalog.ts'

it('has 12 unique toys in spec order', () => {
  expect(TOYS.map((t) => t.id)).toEqual(['car','teddy','ball','doll','blocks','train','dino','plane','robot','book','puzzle','drum'])
})
it('has 8 unique avatars', () => expect(new Set(AVATARS).size).toBe(8))
