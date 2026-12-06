import { useEffect, useRef, useState } from 'react'
import type { Person, Role } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { Icon } from '../art/icons.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import { personName } from '../i18n/personName.ts'
import { ROLE_ICON } from '../screens/RolePicker.tsx'
import { GiftDot } from './GiftDot.tsx'
import { setGearHeld } from './hold.ts'
import LangSwitch from './LangSwitch.tsx'

const HOLD_MS = 1500

/** The gear opens only after a 1.5 s hold, so small fingers do not land in the settings. A ring fills while holding. */
function HoldGear({ onOpen }: { onOpen: () => void }) {
  const t = useT()
  const [holding, setHolding] = useState(false)
  const [tip, setTip] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const stop = (showTip: boolean) => {
    if (timer.current === null) return
    clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
    if (showTip) {
      setTip(true)
      if (tipTimer.current) clearTimeout(tipTimer.current)
      tipTimer.current = setTimeout(() => setTip(false), 2200)
    }
  }
  const start = () => {
    if (timer.current !== null) return
    setTip(false)
    setHolding(true)
    timer.current = setTimeout(() => {
      timer.current = null
      setHolding(false)
      onOpen()
    }, HOLD_MS)
  }
  useEffect(() => () => {
    setGearHeld(false)
    if (timer.current) clearTimeout(timer.current)
    if (tipTimer.current) clearTimeout(tipTimer.current)
  }, [])

  const isKey = (k: string) => k === 'Enter' || k === ' '
  return (
    <button
      type="button" className={holding ? 'sw-gear holding' : 'sw-gear'} aria-label={t('settings.open')}
      onPointerDown={(e) => { if (e.button === 0) { setGearHeld(true); start() } }}
      onPointerUp={() => { setGearHeld(false); stop(true) }}
      onPointerLeave={() => { setGearHeld(false); stop(false) }} onPointerCancel={() => { setGearHeld(false); stop(false) }}
      onKeyDown={(e) => { if (isKey(e.key) && !e.repeat) { e.preventDefault(); start() } }}
      onKeyUp={(e) => { if (isKey(e.key)) stop(true) }}
      onBlur={() => stop(false)} onContextMenu={(e) => e.preventDefault()}
    >
      <svg className="ring" viewBox="0 0 56 56" aria-hidden="true">
        <circle className="track" cx="28" cy="28" r="24" />
        <circle className="fill" cx="28" cy="28" r="24" />
      </svg>
      <Icon name="gear" size={26} />
      {tip && <span className="tip" role="status">{t('settings.hold')}</span>}
    </button>
  )
}

interface Props {
  code: string
  role: Role | null
  person: Person | null
  frame: boolean
  /** The writer on the chip has a gift waiting. */
  gift?: boolean
  onChangeRole: () => void
  onChangePerson: () => void
  onSettings: () => void
}

/** The small bar above every role screen: what this screen is, who is writing, the code, the language and the settings gear. */
export default function RoleBar({ code, role, person, frame, gift, onChangeRole, onChangePerson, onSettings }: Props) {
  const t = useT()
  const tv = role === 'board'
  // A demo frame has no change-screen button: the demo page around it owns the roles.
  const change = role !== null && !frame
  const duo = change && role === 'letters' && person !== null
  return (
    <header className={tv ? 'sw-bar float' : duo ? 'sw-bar duo' : 'sw-bar'}>
      {change && (
        <button type="button" className="sw-chip" onClick={onChangeRole} aria-label={`${t(`role.${role}` as Key)}. ${t('role.change')}`}>
          <span className="sw-disc"><Icon name={ROLE_ICON[role]} size={role === 'santa' ? 18 : 22} /></span>
          <span className="lbl">
            {t(`role.${role}` as Key)}
            <small>{t('role.change')}</small>
          </span>
        </button>
      )}
      <span className="gap" />
      {role === 'letters' && person && (
        <button type="button" className="sw-chip" onClick={onChangePerson} aria-label={`${personName(person, t)}. ${gift ? `${t('letters.giftWaiting')}. ` : ''}${t('role.person')}`}>
          <span className="av"><Avatar id={person.avatar} size={44} />{gift && <GiftDot />}</span>
          <span className="lbl">{personName(person, t)}</span>
        </button>
      )}
      <span className={role ? 'sw-code opt' : 'sw-code'} aria-label={`${t('join.code')} ${code}`}>{code}</span>
      {/* A demo frame follows the switch on the page around it. */}
      {!frame && <LangSwitch size={tv ? 'sm' : 'md'} />}
      {!frame && <HoldGear onOpen={onSettings} />}
    </header>
  )
}
