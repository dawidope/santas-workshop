import { describe, expect, it } from 'vitest'
import { personName } from './personName.ts'
import { t, type Key } from './t.ts'

const pl = (k: Key) => t('pl', k)
const en = (k: Key) => t('en', k)

describe('personName', () => {
  it('names the demo player in the screen\'s own language, whatever was saved', () => {
    const you = { id: 'p_demoyou', name: 'You', avatar: 'penguin' }
    expect(personName(you, pl)).toBe('Ty')
    expect(personName(you, en)).toBe('You')
  })

  it('gives anyone else their own name', () => {
    expect(personName({ id: 'p_ania01', name: 'Ania' }, pl)).toBe('Ania')
    expect(personName({ id: 'p_tom0001', name: 'You' }, pl)).toBe('You')
  })
})
