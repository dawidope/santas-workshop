import { describe, expect, it } from 'vitest'
import { format, t, type Key } from './t.ts'
import { en } from './en.ts'
import { pl } from './pl.ts'
import { KIDS } from '../../shared/kids.ts'
import { TOYS, TOY_GROUPS } from '../../shared/catalog.ts'

const PINNED = [
  'Open a workshop', 'Join with a code', 'Try the demo', "Who's writing?", '+ Add me',
  'Dear Santa,', 'Pick up to 3 toys', '{n} of 3 toys in your letter', 'Send to Santa',
  'Find {n} toys under the tree', '{n} of {m} packed', 'Put it in the sleigh!', 'Surprise!', 'Listen',
  'North Pole', '{n} of {m} in the sleigh', 'The sleigh is full! Everyone shout: Ho ho ho!', 'Take off!', 'The workshop needs an elf!',
  'Deliver to {name}', '{name}, your gift has arrived! Find it in the sleigh box', 'Got it!', 'Delivered', 'Ho ho ho!',
  'Santa needs {n} cookies — count with me!', '{name} left {n} cookies for Santa!',
  'Gifts packed today in all workshops: {n}', 'Workshops open right now: {n} in {m} countries',
  'A sleigh just took off from {country}!', 'Show our workshop on the world map', 'New game',
  'Join this demo with your own phone', 'Open the North Pole board in a new tab',
  'Easy', 'Harder', 'Drop the gift!', 'Find {country}!', 'Home!', 'The sleigh flies on its own',
]

/** The placeholders of one text, each once, sorted. */
const holes = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()
const PLURAL = /^(.+)#(one|few|many)$/
const PL = pl as Record<string, string>
const EN = en as Record<string, string>

/** The only Polish texts that may read exactly like the English ones. */
const SAME_IN_BOTH = new Set([
  'join.placeholder', 'santa.hoho', 'toy.robot', 'toy.puzzle',
  // each language is named in itself, whatever the screen speaks
  'lang.pl', 'lang.en',
])

describe('i18n', () => {
  it('interpolates vars', () => expect(t('en', 'sleigh.count', { n: 3, m: 4 })).toBe('3 of 4 in the sleigh'))
  it('speaks Polish for pl', () => expect(t('pl', 'start.open')).toBe('Otwórz warsztat'))
  it('has the pinned Polish words of the santa flight', () => {
    expect(t('pl', 'pilot.easy')).toBe('Łatwo')
    expect(t('pl', 'pilot.hard')).toBe('Trudniej')
    expect(t('pl', 'pilot.auto')).toBe('Sanie lecą same')
  })
  it('has every pinned spec phrase', () => {
    const values = new Set<string>(Object.values(en))
    for (const p of PINNED) expect(values.has(p), p).toBe(true)
  })
  it('says the full-sleigh call as two lines that together are the one phrase', () => {
    for (const lang of ['en', 'pl'] as const) {
      expect(`${t(lang, 'sleigh.fullNews')} ${t(lang, 'sleigh.fullCall')}`, lang).toBe(t(lang, 'sleigh.full'))
    }
    expect(t('en', 'sleigh.fullNews')).toBe('The sleigh is full!')
    expect(t('en', 'sleigh.fullCall')).toBe('Everyone shout: Ho ho ho!')
  })
  it('every toy and group has a name in en and pl', () => {
    for (const { id } of TOYS) {
      expect(en).toHaveProperty(`toy.${id}`)
      expect(pl).toHaveProperty(`toy.${id}`)
    }
    for (const g of TOY_GROUPS) {
      expect(en).toHaveProperty(`toyGroup.${g}`)
      expect(pl).toHaveProperty(`toyGroup.${g}`)
    }
  })
  it('has toy and kid language names', () => {
    for (const k of ['car', 'teddy', 'ball', 'doll', 'blocks', 'train', 'dino', 'plane', 'robot', 'book', 'puzzle', 'drum', 'surprise'])
      expect(en).toHaveProperty(`toy.${k}`)
    for (const kid of KIDS) expect(en).toHaveProperty(`language.${kid.language}`)
  })
})

describe('pl dictionary', () => {
  it('has every en key, all non-empty', () => {
    for (const k of Object.keys(en)) {
      expect(PL[k], k).toBeTypeOf('string')
      expect(PL[k].trim(), k).not.toBe('')
    }
    for (const v of Object.values(PL)) expect(v.trim()).not.toBe('')
  })

  it('has no keys but the en keys and their plural forms', () => {
    for (const k of Object.keys(PL)) {
      if (k in EN) continue
      const m = PLURAL.exec(k)
      expect(m, k).not.toBeNull()
      expect(EN, k).toHaveProperty([m![1]])
    }
  })

  it('keeps every {var} placeholder of en', () => {
    for (const k of Object.keys(en)) expect(holes(PL[k]), k).toEqual(holes(EN[k]))
  })

  it('keeps the placeholders of the base key in each plural form ({n} may be spelled out)', () => {
    for (const k of Object.keys(PL)) {
      const m = PLURAL.exec(k)
      if (!m) continue
      const base = holes(EN[m[1]])
      const got = holes(PL[k])
      const spelled = base.filter((h) => h !== 'n')
      expect(got.join() === base.join() || got.join() === spelled.join(), `${k}: ${got} vs ${base}`).toBe(true)
    }
  })

  it('never ends a line on a one-letter word, nor starts one with a dash', () => {
    for (const [k, v] of Object.entries(PL)) {
      expect(v, k).not.toMatch(/(^|[\s\u00a0])[aiouwzAIOUWZ] /)
      expect(v, k).not.toMatch(/ —/)
    }
    expect(PL['letter.home']).toBe('W\u00a0domu')
  })

  it('writes no invisible characters into the source: no-break spaces come from the typesetting or an escape', () => {
    expect(PL['sleigh.full']).toBe('Sanie są pełne! Zawołajcie: Ho\u00a0ho\u00a0ho!')
  })

  it('translates every text but a few names', () => {
    for (const k of Object.keys(en)) if (!SAME_IN_BOTH.has(k)) expect(PL[k], k).not.toBe(EN[k])
  })

  it('says every kid\'s age as "lat", the form for 5 to 21', () => {
    const rules = new Intl.PluralRules('pl')
    for (const kid of KIDS) expect(rules.select(kid.age), kid.id).toBe('many')
  })
})

describe('t() plurals', () => {
  const find = (n: number) => t('pl', 'elf.find', { n })
  it('picks one, few or many by n in Polish', () => {
    expect(find(1)).toBe('Znajdź 1 zabawkę pod choinką')
    expect(find(2)).toBe('Znajdź 2 zabawki pod choinką')
    expect(find(5)).toBe('Znajdź 5 zabawek pod choinką')
    expect(find(22)).toBe('Znajdź 22 zabawki pod choinką')
    expect(find(25)).toBe('Znajdź 25 zabawek pod choinką')
  })

  it('agrees the verb with the number, and keeps the other vars', () => {
    expect(t('pl', 'elf.more', { n: 3 })).toBe('Czekają jeszcze 3 listy')
    expect(t('pl', 'elf.more', { n: 12 })).toBe('Czeka jeszcze 12 listów')
    expect(t('pl', 'santa.cookiesLeft', { name: 'Zosia', n: 2 })).toBe('Zosia zostawia Mikołajowi 2 ciasteczka!')
    expect(t('pl', 'santa.cookiesLeft', { name: 'Zosia', n: 7 })).toBe('Zosia zostawia Mikołajowi 7 ciasteczek!')
  })

  it('counts the gifts in the sleigh size for every n', () => {
    const gifts = (n: number) => t('pl', 'settings.gifts', { n })
    expect([1, 2, 4, 5, 6, 22, 25].map(gifts)).toEqual([
      '1 prezent', '2 prezenty', '4 prezenty', '5 prezentów', '6 prezentów', '22 prezenty', '25 prezentów',
    ])
  })

  it('falls back to the plain key when there are no plural forms', () => {
    expect(t('pl', 'sleigh.count', { n: 2, m: 4 })).toBe('2 z\u00a04 w\u00a0saniach')
    expect(t('pl', 'sleigh.count', { n: 25, m: 25 })).toBe('25 z\u00a025 w\u00a0saniach')
  })

  it('picks a form only for a numeric n, and otherwise the plain key', () => {
    // A neutral dictionary: each form says which one it is.
    const dict = { apples: 'plain {n}', 'apples#one': 'one {n}', 'apples#few': 'few {n}', 'apples#many': 'many {n}' }
    expect([1, 2, 5, 22].map((n) => format(dict, 'pl', 'apples', { n }))).toEqual(['one 1', 'few 2', 'many 5', 'few 22'])
    expect(format(dict, 'pl', 'apples', { n: '2' })).toBe('plain 2')
    expect(format(dict, 'pl', 'apples')).toBe('plain {n}')
    expect(format({ apples: 'plain {n}' }, 'pl', 'apples', { n: 2 })).toBe('plain 2')
  })

  it('leaves English alone, which keeps its own …One keys', () => {
    expect(Object.keys(en).filter((k) => k.includes('#'))).toEqual([])
    expect(t('en', 'elf.find', { n: 2 })).toBe('Find 2 toys under the tree')
    expect(t('en', 'elf.findOne')).toBe('Find 1 toy under the tree')
  })

  it('gives every …One key a Polish singular', () => {
    const one = Object.keys(en).filter((k) => /One(Cookie|Carrot|Each)?$/.test(k)) as Key[]
    expect(one.length).toBeGreaterThan(10)
    expect(t('pl', 'elf.findOne')).toBe('Znajdź 1 zabawkę pod choinką')
    expect(t('pl', 'santa.cookiesLeftOne', { name: 'Zosia' })).toBe('Zosia zostawia Mikołajowi 1 ciasteczko!')
    expect(t('pl', 'board.lettersOne')).toBe('1 list tej nocy')
    // One cookie or carrot on the thank-you plate is said in words.
    const inWords = new Set<string>(['thanks.moreCookiesOne', 'thanks.fewerCookiesOne', 'thanks.moreCarrotsOne', 'thanks.fewerCarrotsOne'])
    for (const k of one) expect(t('pl', k, { n: 1, m: 1, name: 'Zosia' }), k).toMatch(inWords.has(k) ? /(^|\s)jedn[oą](\s|$)/ : /\b1\b/)
    expect(t('pl', 'thanks.moreCookiesOne')).toBe('Mikołaj chce jedno ciasteczko\u00a0— policz ze mną!')
    expect(t('pl', 'thanks.moreCarrots', { n: 1 })).toBe('Renifer chce jedną marchewkę\u00a0— policz ze mną!')
  })
})
