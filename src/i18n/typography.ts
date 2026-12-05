/**
 * Polish typesetting: a one-letter word (a i o u w z) never ends a line, and a dash never starts one.
 * Done by swapping the plain space after such a word, and before "—", for a no-break space.
 * Splits on plain spaces only, without lookbehind, which older iPad Safari cannot parse.
 */
const ONE_LETTER = /^[aiouwzAIOUWZ]$/
const NBSP = ' '

export function polishSpaces(s: string): string {
  const words = s.split(' ')
  let out = words[0]
  for (let i = 1; i < words.length; i++) {
    const tie = ONE_LETTER.test(words[i - 1]) || words[i].startsWith('—')
    out += (tie ? NBSP : ' ') + words[i]
  }
  return out
}

export function withPolishSpaces<T extends Record<string, string>>(dict: T): T {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(dict)) out[k] = polishSpaces(v)
  return out as T
}
