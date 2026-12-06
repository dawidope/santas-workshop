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

const UNLOCK_ON = ['pointerdown', 'pointerup', 'keydown'] as const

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

  // Browsers keep audio locked until a touch, and iOS suspends it again after sleep: every tap and key press
  // unlocks it once more (nothing to do while it runs). On touch screens it is the lift that counts as a tap.
  useEffect(() => {
    const unlock = () => unlockAudio()
    const opts = { capture: true } as const
    for (const type of UNLOCK_ON) window.addEventListener(type, unlock, opts)
    return () => { for (const type of UNLOCK_ON) window.removeEventListener(type, unlock, opts) }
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
