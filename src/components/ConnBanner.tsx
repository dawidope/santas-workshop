import { useState } from 'react'
import type { ErrorReason } from '../../shared/protocol.ts'
import { INK } from '../art/defs.tsx'
import { Icon } from '../art/icons.tsx'
import { startInLang } from '../i18n/deviceLang.ts'
import { useLang, useT } from '../i18n/index.tsx'
import { openWorkshop } from '../net/api.ts'
import type { ConnStatus } from '../net/socket.ts'
import { navigate } from '../router.ts'
import Button from './Button.tsx'
import { meltedCopy } from './melted.ts'

export type ConnBlock = 'melted' | 'replaced' | 'full'

/** Which full-screen notice, if any, replaces the workshop. */
export function connBlock(status: ConnStatus, lastError: ErrorReason | null, hasWorkshop: boolean): ConnBlock | null {
  if (status === 'not_found') return 'melted'
  if (status === 'replaced') return 'replaced'
  if (lastError === 'full' && !hasWorkshop) return 'full'
  return null
}

/** What is left of a snowman: a puddle, a hat, two coals and a carrot. */
function MeltedArt() {
  return (
    <svg className="art" viewBox="0 0 300 170" aria-hidden="true" focusable="false">
      <ellipse cx="150" cy="150" rx="128" ry="11" fill="url(#sw-htA)" opacity=".45" />
      <path d="M22 126C22 104 58 98 84 100C96 78 130 70 156 84C176 70 214 76 222 100C252 96 280 108 278 128C276 148 236 152 150 152S22 150 22 126Z" fill={INK.tint} />
      <path d="M70 124C70 100 104 84 146 84S222 98 222 122C222 138 190 142 146 142S70 140 70 124Z" fill={INK.white} />
      <g transform="rotate(-14 118 62)">
        <rect x="94" y="30" width="48" height="40" rx="5" fill={INK.navy} />
        <rect x="82" y="64" width="72" height="11" rx="5.5" fill={INK.navy} />
        <rect x="94" y="52" width="48" height="9" fill={INK.pink} />
      </g>
      <circle cx="128" cy="106" r="5" fill={INK.navy} />
      <circle cx="160" cy="102" r="5" fill={INK.navy} />
      <path d="M172 118L226 126L174 134Z" fill={INK.red} stroke={INK.red} strokeWidth="5" strokeLinejoin="round" />
      <path d="M112 124Q126 133 142 126" fill="none" stroke={INK.navy} strokeWidth="4.5" strokeLinecap="round" />
      <g fill={INK.yellow}>
        <use href="#sw-starp" transform="translate(40 60) scale(1.3)" />
        <use href="#sw-starp" transform="translate(252 44) scale(1)" />
        <use href="#sw-starp" transform="translate(206 22) scale(.7)" />
      </g>
    </svg>
  )
}

/** The demo page, from a demo frame too: the whole page goes back to the demo's cover, not just the little screen. */
function backToDemo() {
  const top = window.top
  if (top && top !== window) {
    try {
      top.location.assign('/demo')
      return
    } catch { /* a page around us that is not ours: go in this frame */ }
  }
  navigate('/demo')
}

/**
 * "This workshop has melted away", with a way straight into a new one. Also used for codes that cannot exist.
 * A demo that has melted away (`demo`) says so in its own words and goes back to the demo instead.
 */
export function MeltedAway({ demo = false }: { demo?: boolean }) {
  const t = useT()
  const lang = useLang()
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const copy = meltedCopy(demo)
  const open = async () => {
    setState('busy')
    const code = await openWorkshop()
    if (code) startInLang(code, lang)
    if (code) navigate(`/w/${code}`)
    else setState('failed')
  }
  return (
    <main className="sw-full" lang={lang}>
      <MeltedArt />
      <h1>{t(copy.title)}</h1>
      <p>{t(copy.hint)}</p>
      {demo ? (
        <Button onClick={backToDemo}>{t(copy.action)}</Button>
      ) : (
        <>
          {state === 'failed' && <p className="sw-note err" role="alert">{t('start.failed')}</p>}
          <Button onClick={open} disabled={state === 'busy'}>
            {state === 'busy' ? t('start.opening') : t(copy.action)}
          </Button>
          <Button ink="plain" onClick={() => navigate('/')}>{t('conn.home')}</Button>
        </>
      )}
    </main>
  )
}

/**
 * "This workshop is full" and "open in another tab". Drawn inside the workshop's own LangProvider, so its
 * language can differ from the page around it; hence the `lang` on the element.
 */
export function ConnScreen({ kind, demo = false }: { kind: ConnBlock; demo?: boolean }) {
  const t = useT()
  const lang = useLang()
  if (kind === 'melted') return <MeltedAway demo={demo} />
  const replaced = kind === 'replaced'
  return (
    <main className="sw-full" lang={lang}>
      <span className="sw-disc" style={replaced ? undefined : { background: INK.pink }}>
        <Icon name={replaced ? 'swap' : 'house'} size={46} />
      </span>
      <h1>{t(replaced ? 'conn.replaced' : 'conn.full')}</h1>
      <p>{t(replaced ? 'conn.replaced.hint' : 'conn.full.hint')}</p>
      <Button ink="blue" onClick={() => location.reload()}>{t(replaced ? 'conn.reconnect' : 'start.retry')}</Button>
      <Button ink="plain" onClick={() => navigate('/')}>{t('conn.home')}</Button>
    </main>
  )
}

/** The quiet pill shown while the socket is finding its way back. */
export default function ConnBanner({ status }: { status: ConnStatus }) {
  const t = useT()
  if (status !== 'connecting' && status !== 'offline') return null
  return (
    <div className="sw-pill" role="status">
      <i />
      {t(status === 'offline' ? 'conn.offline' : 'conn.connecting')}
    </div>
  )
}
