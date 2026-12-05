import { useEffect, type ReactNode } from 'react'
import { normalizeCode } from '../shared/codes.ts'
import { ArtDefs } from './art/defs.tsx'
import { unlockAudio } from './audio/sfx.ts'
import Button from './components/Button.tsx'
import { MeltedAway } from './components/ConnBanner.tsx'
import { LangProvider, useT } from './i18n/index.tsx'
import { navigate, usePath } from './router.ts'
import Lab from './screens/Lab.tsx'
import Start from './screens/Start.tsx'
import Workshop from './screens/Workshop.tsx'

/** Stands in for the demo page until it is built. */
function DemoSoon() {
  const t = useT()
  return (
    <main className="sw-full">
      <h1>{t('demo.title')}</h1>
      <p>{t('demo.soon')}</p>
      <Button ink="blue" onClick={() => navigate('/')}>{t('conn.home')}</Button>
    </main>
  )
}

function route(path: string): ReactNode {
  if (path === '/' || path === '') return <Start />
  if (path === '/lab') return <Lab />
  if (path === '/demo') return <DemoSoon />
  const m = /^\/w\/([^/]+)\/?$/.exec(path)
  if (m) {
    let raw = m[1]
    try { raw = decodeURIComponent(raw) } catch { /* keep the raw text; it will not be a code */ }
    const code = normalizeCode(raw)
    // A workshop wraps itself in the language chosen in its settings.
    if (code) return <Workshop key={code} code={code} />
  }
  return <MeltedAway />
}

export default function App() {
  const path = usePath()

  // Browsers keep audio locked until the first touch.
  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  return (
    <LangProvider lang="en">
      <div className="sw-app">
        <ArtDefs />
        {route(path)}
        <div className="sw-grain" aria-hidden="true" />
      </div>
    </LangProvider>
  )
}
