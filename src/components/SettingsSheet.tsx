import { useEffect, useRef, useState } from 'react'
import type { Command } from '../../shared/protocol.ts'
import { SLEIGH_MAX, SLEIGH_MIN } from '../../shared/rules.ts'
import type { Lang, Settings, WorldLetters } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { chooseDeviceLang, useT, type Key } from '../i18n/index.tsx'
import Button from './Button.tsx'

const WORLD: WorldLetters[] = ['off', 'few', 'many']
const LANGS: Lang[] = ['en', 'pl']

interface Props {
  settings: Settings
  send: (cmd: Command) => string
  onClose: () => void
}

/** Grown-up settings. Every change is a command; the sheet only shows what the server state says. */
export default function SettingsSheet({ settings, send, onClose }: Props) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const patch = (p: Partial<Settings>) => send({ type: 'updateSettings', patch: p })

  useEffect(() => {
    sheet.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const size = settings.sleighSize
  return (
    <div className="sw-sheetwrap">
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

        <div className="sw-set" role="group" aria-labelledby="sw-set-lang">
          <b id="sw-set-lang">{t('settings.language')}</b>
          <div className="sw-seg">
            {LANGS.map((l) => (
              // Every screen of the workshop switches; this device also starts its next workshop in it.
              <button key={l} type="button" lang={l} aria-pressed={settings.lang === l} onClick={() => { patch({ lang: l }); chooseDeviceLang(l) }}>
                {settings.lang === l && <Icon name="check" size={20} />}
                {t(`settings.lang.${l}` as Key)}
              </button>
            ))}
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
