import { useState, type FormEvent } from 'react'
import { normalizeCode } from '../../shared/codes.ts'
import { Icon } from '../art/icons.tsx'
import { NightSky, Reindeer, SleighArt } from '../art/scene.tsx'
import Button from '../components/Button.tsx'
import LangSwitch from '../components/LangSwitch.tsx'
import { deviceStorage, getDeviceId, lastWorkshop } from '../device.ts'
import { useT, type Key } from '../i18n/index.tsx'
import { findWorkshop, openWorkshop } from '../net/api.ts'
import { navigate } from '../router.ts'

type Busy = 'open' | 'join' | null

export default function Start() {
  const t = useT()
  const [joining, setJoining] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<Key | null>(null)
  const [last] = useState(() => {
    const store = deviceStorage()
    const c = lastWorkshop(store, getDeviceId(location.search, store))
    return c ? normalizeCode(c) : null
  })

  const open = async () => {
    setBusy('open')
    setError(null)
    const made = await openWorkshop()
    setBusy(null)
    if (made) navigate(`/w/${made}`)
    else setError('start.failed')
  }

  const join = async (e: FormEvent) => {
    e.preventDefault()
    const wanted = normalizeCode(code)
    if (!wanted) return setError('join.notFound')
    setBusy('join')
    setError(null)
    const status = await findWorkshop(wanted)
    setBusy(null)
    if (status === 200) navigate(`/w/${wanted}`)
    else setError(status === 404 || status === 400 ? 'join.notFound' : status === 429 ? 'join.tooMany' : 'start.failed')
  }

  return (
    <main className={last ? 'sw-start four' : 'sw-start'}>
      <div className="sw-cover sw-onsky">
        <div className="sky"><NightSky /></div>
        <h1>{t('start.title')}</h1>
        <LangSwitch />
        <div className="sw-team">
          <div className="sl"><SleighArt gifts={3} capacity={4} /></div>
          <div className="rd"><Reindeer /></div>
          <div className="rd"><Reindeer /></div>
        </div>
      </div>

      <div className="sw-desk">
        <p className="sw-tagline">
          {t('start.tagline')}
          <span>{t('start.tagline2')}</span>
        </p>

        {joining ? (
          <form className="sw-joinform" onSubmit={join}>
            <h2><label htmlFor="sw-code">{t('join.title')}</label></h2>
            <p className="sw-note">{t('join.hint')}</p>
            <input
              id="sw-code" className="sw-field" value={code} autoFocus autoComplete="off" autoCapitalize="characters"
              spellCheck={false} maxLength={12} placeholder={t('join.placeholder')} enterKeyHint="go"
              onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(null) }}
            />
            <div className="sw-joinrow">
              <Button ink="plain" onClick={() => { setJoining(false); setError(null) }}>{t('start.joinBack')}</Button>
              <Button ink="blue" type="submit" disabled={busy !== null || code.trim() === ''}>{t('join.go')}</Button>
            </div>
            {/* Under the buttons, so they stay where they are when it shows. */}
            {error && <p className="sw-note err" role="alert">{t(error)}</p>}
          </form>
        ) : (
          <>
            {last && <Button ink="white" wide icon="house" onClick={() => navigate(`/w/${last}`)}>{t('start.back', { code: last })}</Button>}
            <Button ink="pink" wide onClick={open} disabled={busy !== null}>{busy === 'open' ? t('start.opening') : t('start.open')}</Button>
            <Button ink="blue" wide onClick={() => { setJoining(true); setError(null) }} disabled={busy !== null}>{t('start.join')}</Button>
            <Button ink="yellow" wide onClick={() => navigate('/demo')} disabled={busy !== null}>
              <span className="sw-btn2">
                {t('start.demo')}
                <small>{t('start.demoSub')}</small>
              </span>
            </Button>
            {error && <p className="sw-note err" role="alert">{t(error)}</p>}
          </>
        )}

        <p className="sw-privacy">
          <span className="sw-disc"><Icon name="house" size={20} /></span>
          <span>{t('start.privacy')}</span>
        </p>
      </div>
    </main>
  )
}
