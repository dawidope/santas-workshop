import type { ReactNode } from 'react'
import type { Role } from '../../shared/types.ts'
import { Icon, type IconName } from '../art/icons.tsx'
import { NightSky, SleighArt } from '../art/scene.tsx'
import { Toy } from '../art/toys.tsx'
import Button from '../components/Button.tsx'
import Qr from '../components/Qr.tsx'
import { useT, type Key } from '../i18n/index.tsx'

export const ROLE_ICON: Record<Role, IconName> = { letters: 'mail', elf: 'box', santa: 'sleigh', board: 'star' }
export const ROLE_ORDER: Role[] = ['letters', 'elf', 'santa', 'board']

// Each role is introduced by a small picture rather than a pictogram.
const STUB: Record<Role, ReactNode> = {
  letters: <Icon name="mail" size={64} />,
  elf: <Toy id="surprise" size={100} />,
  santa: <SleighArt gifts={2} capacity={3} />,
  board: <NightSky />,
}

interface Props {
  code: string
  current: Role | null
  onPick: (role: Role) => void
  /** Present when the picker was opened from the role bar: lets the screen keep its role. */
  onCancel?: () => void
}

export default function RolePicker({ code, current, onPick, onCancel }: Props) {
  const t = useT()
  const url = `${location.origin}/w/${code}`
  return (
    <div className="sw-pick">
      <h1>{t('role.title')}</h1>
      <div>
        <div className="sw-roles">
          {ROLE_ORDER.map((role) => (
            <button key={role} type="button" className={`sw-role ${role}${role === current ? ' on' : ''}`} aria-pressed={role === current} onClick={() => onPick(role)}>
              <span className="stub">{STUB[role]}</span>
              <span>
                <b>{t(`role.${role}` as Key)}</b>
                <em>{t(`role.${role}.hint` as Key)}</em>
              </span>
              {role === current && <i className="sw-stampdot"><Icon name="check" size={24} /></i>}
            </button>
          ))}
        </div>
        {onCancel && <Button ink="plain" onClick={onCancel} style={{ marginTop: 14 }}>{t('role.keep')}</Button>}
      </div>
      <aside className="sw-invite">
        <p>{t('join.scan')}</p>
        <Qr url={url} label={t('join.scan')} />
        <svg className="wave" viewBox="0 0 150 10" preserveAspectRatio="none" aria-hidden="true">
          <path d="M2 5Q10 -1 18 5T34 5T50 5T66 5T82 5T98 5T114 5T130 5T146 5" fill="none" stroke="#FFCB3D" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
        <small>{t('join.orType', { host: location.host })}</small>
        <span className="sw-code">{code}</span>
      </aside>
    </div>
  )
}
