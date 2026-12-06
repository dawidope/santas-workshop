import type { Lang } from '../../shared/types.ts'
import { en } from './en.ts'
import { pl } from './pl.ts'

export type Key = keyof typeof en
export type Vars = Record<string, string | number>
/** The count forms a dictionary may add to a key, as `${key}#few`: 1 ciasteczko, 2 ciasteczka, 5 ciasteczek. */
export type PluralForm = 'one' | 'few' | 'many'

const DICTS: Record<Lang, Record<string, string>> = { en, pl }

const rules = new Map<Lang, Intl.PluralRules>()
function pluralOf(lang: Lang, n: number): string {
  let r = rules.get(lang)
  if (!r) rules.set(lang, (r = new Intl.PluralRules(lang)))
  return r.select(n)
}

/**
 * The text for `key` in `dict`, with `{var}`s filled in. With a numeric `n`, a `${key}#one|few|many` form (by the
 * plural rules of `lang`) wins over the plain key; anything else gets the plain key. Undefined when `dict` has neither.
 */
export function format(dict: Record<string, string>, lang: Lang, key: string, vars?: Vars): string | undefined {
  const n = vars?.n
  const s: string | undefined = (typeof n === 'number' ? dict[`${key}#${pluralOf(lang, n)}`] : undefined) ?? dict[key]
  return vars && s !== undefined ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s
}

/**
 * The text for `key` in `lang`, with `{var}`s filled in, or the English one if the language has none. With a
 * numeric `n`, a plural form of the language wins (only Polish has them; English callers pick their own `…One` keys).
 */
export function t(lang: Lang, key: Key, vars?: Vars): string {
  return format(DICTS[lang] ?? en, lang, key, vars) ?? format(en, 'en', key, vars) ?? key
}
