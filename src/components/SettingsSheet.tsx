import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { Command } from '../../shared/protocol.ts'
import { SLEIGH_MAX, SLEIGH_MIN } from '../../shared/rules.ts'
import type { Settings, WorldLetters } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import Button from './Button.tsx'
import { FOCUSABLE, trapFocus } from './focusTrap.ts'
import { gearHeld, sheetTapCloses } from './hold.ts'

const WORLD: WorldLetters[] = ['off', 'few', 'many']

interface Props {
  settings: Settings
  send: (cmd: Command) => string
  onClose: () => void
}

/**
 * Grown-up settings for the whole workshop. Every change is a command; the sheet only shows what the server state
 * says. The language is not here: each device chooses its own.
 */
export default function SettingsSheet({ settings, send, onClose }: Props) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const patch = (p: Partial<Settings>) => send({ type: 'updateSettings', patch: p })

  // The sheet opens under the finger that is still holding the gear. The click that finger leaves behind when it
  // lifts must not close the sheet (or press a button in it), so taps count only a moment after the sheet opened,
  // and after that finger has gone. A mouse, the keyboard and Escape are never held back.
  const armFrom = useRef(performance.now())
  useEffect(() => {
    if (!gearHeld()) return
    const lift = () => {
      armFrom.current = performance.now()
      off()
    }
    const off = () => {
      window.removeEventListener('pointerup', lift, true)
      window.removeEventListener('pointercancel', lift, true)
    }
    window.addEventListener('pointerup', lift, true)
    window.addEventListener('pointercancel', lift, true)
    return off
  }, [])
  const guard = (e: MouseEvent) => {
    const type = (e.nativeEvent as Partial<PointerEvent>).pointerType
    if (sheetTapCloses(armFrom.current, performance.now(), type)) return
    e.stopPropagation()
    e.preventDefault()
  }

  // Focus goes into the sheet when it opens and back to the gear when it closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    sheet.current?.focus()
    return () => {
      const gear = opener?.isConnected && opener !== document.body ? opener : document.querySelector<HTMLElement>('.sw-gear')
      gear?.focus()
    }
  }, [])
  // Escape closes; Tab goes round inside the sheet and never out to the page behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
        return
      }
      const el = sheet.current
      if (e.key !== 'Tab' || !el) return
      const stops = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const to = trapFocus(stops.length, stops.indexOf(document.activeElement as HTMLElement), e.shiftKey)
      if (to === null) return
      e.preventDefault()
      ;(to === -1 ? el : stops[to]).focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const size = settings.sleighSize
  return (
    <div className="sw-sheetwrap" onClickCapture={guard}>
      <div className="sw-sheetback" onClick={onClose} />
      <div className="sw-sheet" role="dialog" aria-modal="true" aria-labelledby="sw-settings-title" tabIndex={-1} ref={sheet}>
        <header>
          <h2 id="sw-settings-title">{t('settings.title')}</h2>
          <Button ink="white" size="md" onClick={onClose}>{t('settings.close')}</Button>
        </header>

        <div className="sw-set" role="group" aria-labelledby="sw-set-world">
          <b id="sw-set-world">{t('settings.worldLetters')}</b>
          <div className="sw-seg">
            {WORLD.map((v) => (
              <button key={v} type="button" aria-pressed={settings.worldLetters === v} onClick={() => patch({ worldLetters: v })}>
                {settings.worldLetters === v && <Icon name="check" size={20} />}
                {t(`settings.worldLetters.${v}` as Key)}
              </button>
            ))}
          </div>
        </div>

        <div className="sw-set" role="group" aria-labelledby="sw-set-sleigh">
          <b id="sw-set-sleigh">{t('settings.sleighSize')}</b>
          <div className="sw-step">
            <button type="button" className="pm" aria-label={t('settings.less')} disabled={size <= SLEIGH_MIN} onClick={() => patch({ sleighSize: size - 1 })}>−</button>
            <span className="val">
              <output aria-live="polite">{t('settings.gifts', { n: size })}</output>
              <span className="sw-pips" aria-hidden="true">
                {Array.from({ length: SLEIGH_MAX }, (_, i) => <i key={i} className={i < size ? 'on' : ''} />)}
              </span>
            </span>
            <button type="button" className="pm" aria-label={t('settings.more')} disabled={size >= SLEIGH_MAX} onClick={() => patch({ sleighSize: size + 1 })}>+</button>
          </div>
        </div>

        <button type="button" className="sw-switch" role="switch" aria-checked={settings.showOnMap} onClick={() => patch({ showOnMap: !settings.showOnMap })}>
          <span className="name">{t('settings.showOnMap')}</span>
          <span className="word">{t(settings.showOnMap ? 'settings.on' : 'settings.off')}</span>
          <span className="track"><span className="knob"><Icon name="check" size={20} /></span></span>
        </button>

        <div className="sw-newgame">
          {asking ? (
            <div className="ask" role="alertdialog" aria-labelledby="sw-ask">
              <p id="sw-ask">{t('settings.newGameConfirm')}</p>
              <div>
                <Button ink="red" size="md" onClick={() => { send({ type: 'newGame' }); setAsking(false); onClose() }}>{t('settings.newGame')}</Button>
                <Button ink="white" size="md" className="onnavy" autoFocus onClick={() => setAsking(false)}>{t('settings.keep')}</Button>
              </div>
            </div>
          ) : (
            <Button ink="white" size="md" icon="swap" onClick={() => setAsking(true)} style={{ justifySelf: 'start' }}>{t('settings.newGame')}</Button>
          )}
        </div>
      </div>
    </div>
  )
}
