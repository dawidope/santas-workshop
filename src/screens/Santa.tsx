import { Icon } from '../art/icons.tsx'
import { useT } from '../i18n/index.tsx'
import type { RoleScreenProps } from './types.ts'

/** Placeholder until the real santa screen lands; it only names the role. */
export default function Santa(_props: RoleScreenProps) {
  const t = useT()
  return (
    <div className="sw-soon">
      <span className="sw-disc"><Icon name="sleigh" size={44} /></span>
      <h1>{t('role.santa')}</h1>
      <p>{t('role.soon')}</p>
    </div>
  )
}
