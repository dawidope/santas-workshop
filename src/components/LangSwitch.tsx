import type { Lang } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { LANG_CODES, langButtonName } from '../i18n/deviceLang.ts'
import { chooseDeviceLang, useDeviceLang, useT, type Key } from '../i18n/index.tsx'

const LANGS: { id: Lang; name: Key }[] = [
  { id: 'pl', name: 'lang.pl' },
  { id: 'en', name: 'lang.en' },
]

/**
 * This device's language: two buttons that never change size or place. The chosen one is printed in navy ink and
 * carries a check. `sm` is for screens driven with a mouse (the TV and the demo header); everywhere else each
 * button is a full 64 px touch target.
 */
export default function LangSwitch({ size = 'md' }: { size?: 'md' | 'sm' }) {
  const t = useT()
  const lang = useDeviceLang()
  return (
    <div className={size === 'sm' ? 'sw-lang sm' : 'sw-lang'} role="group" aria-label={t('lang.label')}>
      {LANGS.map((l) => (
        <button key={l.id} type="button" lang={l.id} aria-pressed={lang === l.id} aria-label={langButtonName(l.id, t(l.name))} onClick={() => chooseDeviceLang(l.id)}>
          <span>
            {lang === l.id && <Icon name="check" size={12} />}
            {LANG_CODES[l.id]}
          </span>
        </button>
      ))}
    </div>
  )
}
