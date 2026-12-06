import type { Letter } from '../../shared/types.ts'
import { isDemoYou, personName } from '../i18n/personName.ts'
import type { Key, Vars } from '../i18n/t.ts'

type T = (key: Key, vars?: Vars) => string

/** The most of each treat that fits on the plate. */
export const PLATE_MAX = 9

/** What to say about a plate that does not match the letter yet; `null` when it is just right. Cookies come first. */
export function thanksHint(letter: Letter, cookies: number, carrots: number): Key | null {
  const toys = letter.items.length
  if (cookies < toys) return 'thanks.moreCookies'
  if (cookies > toys) return 'thanks.fewerCookies'
  if (carrots < letter.reindeer) return 'thanks.moreCarrots'
  if (carrots > letter.reindeer) return 'thanks.fewerCarrots'
  return null
}

/** How many of the treat the hint is about: the toys for a cookie hint, the reindeer for a carrot hint. */
export function hintNeeds(letter: Letter, hint: Key): number {
  return hint === 'thanks.moreCookies' || hint === 'thanks.fewerCookies' ? letter.items.length : letter.reindeer
}

/** The hint in the right number: "1 cookie", never "1 cookies". */
export function hintKey(hint: Key, n: number): Key {
  return n === 1 ? (`${hint}One` as Key) : hint
}

/** "{n} cookies and {m} carrots" in the right number, for the phone's count line and the TV's bubble. */
export function plateKey(base: 'thanks.count' | 'santa.plateLeft', cookies: number, carrots: number): Key {
  if (cookies === 1 && carrots === 1) return `${base}OneEach`
  if (cookies === 1) return `${base}OneCookie`
  if (carrots === 1) return `${base}OneCarrot`
  return base
}

/** "2 cookies" and "1 carrot for the reindeer", each in the right number, for a sentence about a plate. */
export function plateWords(t: T, cookies: number, carrots: number): { cookies: string; carrots: string } {
  return {
    cookies: cookies === 1 ? t('santa.thanksCookiesOne') : t('santa.thanksCookies', { n: cookies }),
    carrots: carrots === 1 ? t('santa.thanksCarrotsOne') : t('santa.thanksCarrots', { n: carrots }),
  }
}

/**
 * What the TV's bubble says when a thank-you comes back. `carrots` is null for a far-away kid, whose thank-you is
 * cookies only. The demo's own player (`you`) is spoken to: "You left 2 cookies and 1 carrot for the reindeer!",
 * never "Ty częstuje Mikołaja!".
 */
export function thanksBubbleLine(t: T, b: { name: string; you: boolean; cookies: number; carrots: number | null }): string {
  if (b.you) {
    const words = plateWords(t, b.cookies, b.carrots ?? 0)
    return b.carrots === null ? t('santa.cookiesLeftYou', { cookies: words.cookies }) : t('santa.plateLeftYou', words)
  }
  if (b.carrots === null) return b.cookies === 1 ? t('santa.cookiesLeftOne', { name: b.name }) : t('santa.cookiesLeft', { name: b.name, n: b.cookies })
  return t(plateKey('santa.plateLeft', b.cookies, b.carrots), { name: b.name, n: b.cookies, m: b.carrots })
}

/** The card on Santa's phone for a plate a child left. The demo's own player gets "Your thank-you: …", not "You left you". */
export function thanksCardLine(t: T, person: { id: string; name: string }, cookies: number, carrots: number): string {
  const words = plateWords(t, cookies, carrots)
  return isDemoYou(person) ? t('santa.thanksCardYou', words) : t('santa.thanksCard', { name: personName(person, t), ...words })
}
