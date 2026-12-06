import { describe, expect, it } from 'vitest'
import { personName } from './personName.ts'
import { en as enDict } from './en.ts'
import { pl as plDict } from './pl.ts'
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

describe('the demo player in sentences written for a name', () => {
  // Every key that takes {name}, and what the demo's own player gets instead: a key of its own that speaks to them,
  // or why the sentence never carries them. A new {name} key fails here until it is decided.
  const DECIDED: Record<string, string> = {
    'letters.arrived': 'letters.arrivedYou',
    'santa.arrived': 'never: arrivalWords stops at letters.arrivedYou in a demo and for the demo player',
    'speech.person': 'speech.personYou',
    'speech.kid': 'never: kids only',
    'elf.letterFrom': 'elf.letterFromYou',
    'flight.pilotTo': 'flight.youTo',
    'flight.pilotHome': 'flight.youHome',
    'flight.giftFor': 'never: a far-away stop, kids only',
    'flight.giftsFor': 'never: a far-away stop, kids only',
    'santa.deliver': 'santa.deliverYou',
    'santa.cookiesLeft': 'santa.cookiesLeftYou',
    'santa.cookiesLeftOne': 'santa.cookiesLeftYou',
    'santa.plateLeft': 'santa.plateLeftYou',
    'santa.plateLeftOneCookie': 'santa.plateLeftYou',
    'santa.plateLeftOneCarrot': 'santa.plateLeftYou',
    'santa.plateLeftOneEach': 'santa.plateLeftYou',
    'santa.thanksCard': 'santa.thanksCardYou',
  }
  const EN = enDict as Record<string, string>
  const PL = plDict as Record<string, string>

  it('has a decision for every key that takes a name', () => {
    expect(Object.keys(EN).filter((k) => EN[k].includes('{name}')).sort()).toEqual(Object.keys(DECIDED).sort())
  })

  it('has each variant in both languages, with no name in it', () => {
    for (const v of Object.values(DECIDED)) {
      if (v.startsWith('never')) continue
      for (const dict of [EN, PL]) {
        expect(dict[v], v).toBeTypeOf('string')
        expect(dict[v], v).not.toContain('{name}')
        expect(dict[v], v).not.toMatch(/^(You|Ty),/)
      }
    }
  })
})
