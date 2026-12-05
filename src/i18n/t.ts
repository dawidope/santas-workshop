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
 * The text for `key` in `lang`, with `{var}`s filled in. With a numeric `n`, a `${key}#one|few|many` form of the
 * language wins over the plain key (only Polish has them; English callers pick their own `…One` keys).
 */
export function t(lang: Lang, key: Key, vars?: Vars): string {
  const dict = DICTS[lang] ?? en
  const n = vars?.n
  const s = (typeof n === 'number' ? dict[`${key}#${pluralOf(lang, n)}`] : undefined) ?? dict[key] ?? en[key]
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s
}
