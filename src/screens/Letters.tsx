import { Icon } from '../art/icons.tsx'
import { useT } from '../i18n/index.tsx'
import type { RoleScreenProps } from './types.ts'

/** Placeholder until the real letters screen lands; it only names the role. */
export default function Letters(_props: RoleScreenProps) {
  const t = useT()
  return (
    <div className="sw-soon">
      <span className="sw-disc"><Icon name="mail" size={44} /></span>
      <h1>{t('role.letters')}</h1>
      <p>{t('role.soon')}</p>
    </div>
  )
}
