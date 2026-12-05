import { NightSky } from '../art/scene.tsx'
import { useT } from '../i18n/index.tsx'
import type { RoleScreenProps } from './types.ts'

/** Placeholder until the real North Pole board lands; it only names the role. */
export default function Board({ workshop }: RoleScreenProps) {
  const t = useT()
  return (
    <div className="sw-skyfill sw-onsky">
      <NightSky>
        <div className="sw-soon sky">
          <h1>{t('board.title')}</h1>
          <p>{t('board.joinHint', { code: workshop.code })}</p>
        </div>
      </NightSky>
    </div>
  )
}
