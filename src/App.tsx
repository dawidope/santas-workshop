import { useEffect, type ReactNode } from 'react'
import { normalizeCode } from '../shared/codes.ts'
import { ArtDefs } from './art/defs.tsx'
import { unlockAudio } from './audio/sfx.ts'
import { MeltedAway } from './components/ConnBanner.tsx'
import { LangProvider, useDeviceLang } from './i18n/index.tsx'
import { usePath } from './router.ts'
import Demo from './screens/Demo.tsx'
import Lab from './screens/Lab.tsx'
import Start from './screens/Start.tsx'
import Workshop from './screens/Workshop.tsx'

function route(path: string): ReactNode {
  if (path === '/' || path === '') return <Start />
  if (path === '/lab') return <Lab />
  if (path === '/demo') return <Demo />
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
  // Outside a workshop the device's own choice speaks, else English. The demo is for the judges: always English,
  // its cover and labels as well as the workshop in its frames.
  const device = useDeviceLang()
  const lang = path === '/demo' ? 'en' : (device ?? 'en')

  // Browsers keep audio locked until the first touch.
  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  return (
    <LangProvider lang={lang}>
      <div className="sw-app" lang={lang}>
        <ArtDefs />
        {route(path)}
        <div className="sw-grain" aria-hidden="true" />
      </div>
    </LangProvider>
  )
}
