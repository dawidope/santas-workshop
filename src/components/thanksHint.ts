import type { Letter } from '../../shared/types.ts'
import type { Key } from '../i18n/t.ts'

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
