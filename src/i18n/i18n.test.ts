import { describe, expect, it } from 'vitest'
import { t } from './t.ts'
import { en } from './en.ts'
import { KIDS } from '../../shared/kids.ts'

const PINNED = [
  'Open a workshop', 'Join with a code', 'Try the demo', "Who's writing?", '+ Add me',
  'Dear Santa,', 'Pick up to 3 toys', '{n} of 3 toys in your letter', 'Send to Santa',
  'Find {n} toys under the tree', '{n} of {m} packed', 'Ready for the sleigh', 'Surprise!', 'Listen',
  'North Pole', '{n} of {m} in the sleigh', 'The sleigh is full! Everyone shout: Ho ho ho!', 'Take off!', 'The workshop needs an elf!',
  'Deliver to {name}', '{name}, your gift has arrived! Find it in the sleigh box', 'Got it!', 'Delivered', 'Ho ho ho!',
  'Santa needs {n} cookies — count with me!', '{name} left {n} cookies for Santa!',
  'Gifts packed today in all workshops: {n}', 'Workshops open right now: {n} in {m} countries',
  'A sleigh just took off from {country}!', 'Show our workshop on the world map', 'New game',
  'Join this demo with your own phone', 'Open the North Pole board in a new tab',
]

describe('i18n', () => {
  it('interpolates vars', () => expect(t('en', 'sleigh.count', { n: 3, m: 4 })).toBe('3 of 4 in the sleigh'))
  it('falls back to en for pl', () => expect(t('pl', 'start.open')).toBe('Open a workshop'))
  it('has every pinned spec phrase', () => {
    const values = new Set<string>(Object.values(en))
    for (const p of PINNED) expect(values.has(p), p).toBe(true)
  })
  it('has toy and kid language names', () => {
    for (const k of ['car', 'teddy', 'ball', 'doll', 'blocks', 'train', 'dino', 'plane', 'robot', 'book', 'puzzle', 'drum', 'surprise'])
      expect(en).toHaveProperty(`toy.${k}`)
    for (const kid of KIDS) expect(en).toHaveProperty(`language.${kid.language}`)
  })
})
