import { useEffect, useRef, useState, type CSSProperties } from 'react'
import '../styles/demo.css'
import { Icon } from '../art/icons.tsx'
import { NightSky, Reindeer, SleighArt } from '../art/scene.tsx'
import { isSoundId, playSound, SOUND_MESSAGE, unlockAudio } from '../audio/sfx.ts'
import Button from '../components/Button.tsx'
import Qr from '../components/Qr.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import { openDemo } from '../net/api.ts'
import { navigate } from '../router.ts'

type DeviceKind = 'phone' | 'tablet' | 'tv'
interface Box { x: number; y: number; w: number; h: number }
interface Placed extends Box { s: number }

/** Native size of each screen and what it shows; drawn left to right in the order of the three steps. */
const DEVICES: { kind: DeviceKind; w: number; h: number; role: string; label: Key; step: Key }[] = [
  { kind: 'phone', w: 390, h: 844, role: 'letters', label: 'demo.phone', step: 'demo.step1' },
  { kind: 'tablet', w: 1024, h: 768, role: 'elf', label: 'demo.tablet', step: 'demo.step2' },
  { kind: 'tv', w: 1280, h: 720, role: 'board', label: 'demo.tv', step: 'demo.step3' },
]

const NARROW = 900 // below this width three screens do not fit side by side
const LOAD_MS = 8000
/** The tablet's 64 px touch targets must stay at least 28 px after scaling. */
const TABLET_MIN = 28 / 64

/**
 * Places the three screens and the server band in a window of W x H. The page is drawn for
 * 1366 x 768 and `k` stretches its paddings and type; extra width goes to the tablet and the TV.
 */
function layout(W: number, H: number) {
  const k = Math.min(W / 1366, H / 768)
  const pad = 28 * k
  const gap = 28 * k
  const cap = 58 * k // the step caption above each screen
  const top = 76 * k + cap
  const bottom = H - 30 * k

  const ps = Math.min((bottom - top) / 844, 0.7 * k)
  const phone: Placed = { x: pad, y: top, s: ps, w: 390 * ps, h: 844 * ps }

  const rx = phone.x + phone.w + gap
  const rw = W - pad - rx
  const hmax = bottom - top - gap - 196 * k // the band below needs this much
  const free = rw - gap
  let ts = Math.min(Math.max(TABLET_MIN, free / (1024 + 1280 * (768 / 720)) ), hmax / 768)
  const vs = Math.max(0.2, Math.min((free - 1024 * ts) / 1280, hmax / 720))
  ts = Math.max(0.2, Math.min((free - 1280 * vs) / 1024, hmax / 768))
  const tablet: Placed = { x: rx, y: top, s: ts, w: 1024 * ts, h: 768 * ts }
  const tv: Placed = { x: W - pad - 1280 * vs, y: top, s: vs, w: 1280 * vs, h: 720 * vs }

  const by = top + Math.max(tablet.h, tv.h) + gap * 1.25
  const bandH = bottom - by
  const ticketW = Math.min(bandH * 0.86, 210 * k)
  const ticket: Box = { x: W - pad - ticketW, y: by, w: ticketW, h: bandH }
  const plate: Box = { x: rx, y: by, w: ticket.x - gap - rx, h: Math.min(bandH, 178 * k) }
  return { k, cap, phone, tablet, tv, plate, ticket }
}

function useWindowSize(): { W: number; H: number } {
  const [size, setSize] = useState(() => ({ W: window.innerWidth, H: window.innerHeight }))
  useEffect(() => {
    const on = () => setSize({ W: window.innerWidth, H: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return size
}

const rnd6 = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0')

function frameUrl(code: string, device: string, role: string, extra: string): string {
  return `/w/${encodeURIComponent(code)}?device=${device}&role=${role}${extra}&frame=1`
}

/** The cover: one button whose tap unlocks sound for the whole demo and opens the workshop. */
function Cover({ busy, error, onStart }: { busy: boolean; error: boolean; onStart: () => void }) {
  const t = useT()
  return (
    <main className="sw-start sw-democover">
      <div className="sw-cover sw-onsky">
        <div className="sky"><NightSky /></div>
        <h1>{t('demo.title')}</h1>
        <div className="sw-team">
          <div className="sl"><SleighArt gifts={3} capacity={3} /></div>
          <div className="rd"><Reindeer /></div>
          <div className="rd"><Reindeer /></div>
        </div>
      </div>
      <div className="sw-desk">
        <p className="sw-tagline">{t('demo.intro')}</p>
        <ol className="sw-demosteps">
          <li>{t('demo.step1')}</li>
          <li>{t('demo.step2')}</li>
          <li>{t('demo.step3')}</li>
        </ol>
        <Button ink="pink" wide onClick={onStart} disabled={busy}>{busy ? t('demo.starting') : t('demo.start')}</Button>
        {error && <p className="sw-note err" role="alert">{t('start.failed')}</p>}
        <p className="sw-privacy">
          <span className="sw-disc"><Icon name="bell" size={20} /></span>
          <span>{t('demo.soundNote')}</span>
        </p>
      </div>
    </main>
  )
}

function TooMany() {
  const t = useT()
  return (
    <main className="sw-full">
      <Reindeer size={132} />
      <h1>{t('demo.rate')}</h1>
      <Button ink="blue" onClick={() => navigate('/')}>{t('conn.home')}</Button>
    </main>
  )
}

/** No room for three screens, or they did not load: the elf's screen fills the window. */
function Fallback({ elfUrl, boardUrl }: { elfUrl: string; boardUrl: string }) {
  const t = useT()
  return (
    <main className="sw-demofb">
      <iframe src={elfUrl} title={t('demo.tablet')} />
      <p>
        <a href={boardUrl} target="_blank" rel="noopener">
          <Icon name="star" size={20} />
          {t('demo.openBoard')}
        </a>
      </p>
    </main>
  )
}

const px = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h })

function Stage({ code, urls, joinUrl, onLoaded }: { code: string; urls: Record<DeviceKind, string>; joinUrl: string; onLoaded: (kind: DeviceKind) => void }) {
  const t = useT()
  const { W, H } = useWindowSize()
  const L = layout(W, H)
  const { k, plate, ticket, phone, tablet, tv } = L
  const mid = (b: Box) => b.x + b.w / 2
  const wireY = plate.y + plate.h / 2
  // The server sits in the middle: one wire to every screen, and one to the judge's own phone.
  const wires: [number, number, number, number][] = [
    [phone.x + phone.w, Math.min(wireY, phone.y + phone.h - 20 * k), plate.x, Math.min(wireY, phone.y + phone.h - 20 * k)],
    [mid(tablet), tablet.y + tablet.h, mid(tablet), plate.y],
    [Math.min(mid(tv), plate.x + plate.w - 40 * k), tv.y + tv.h, Math.min(mid(tv), plate.x + plate.w - 40 * k), plate.y],
    [plate.x + plate.w, wireY, ticket.x, wireY],
  ]

  return (
    <main className="sw-demo" style={{ '--k': k } as CSSProperties}>
      <header>
        <h1>{t('demo.title')}</h1>
        <span className="sw-code">{code}</span>
      </header>

      <svg className="wires" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {wires.map(([x1, y1, x2, y2], i) => (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={4 * k} strokeDasharray={`0.1 ${9 * k}`} />
            <circle cx={x1} cy={y1} r={6 * k} />
            <circle cx={x2} cy={y2} r={6 * k} />
          </g>
        ))}
      </svg>

      {DEVICES.map((d) => {
        const p = L[d.kind]
        return (
          <section key={d.kind} className={`dv ${d.kind}`} style={{ left: p.x, top: p.y - L.cap, width: p.w }}>
            <h2 style={{ height: L.cap }}><span>{t(d.step)}</span></h2>
            <div className="screen" style={{ width: p.w, height: p.h }}>
              <iframe
                src={urls[d.kind]} title={t(d.label)} width={d.w} height={d.h}
                style={{ transform: `scale(${p.s})` }} onLoad={() => onLoaded(d.kind)}
              />
            </div>
            <b className="tag">{t(d.label)}</b>
          </section>
        )
      })}

      <section className="plate" style={px(plate)}>
        <p>{t('demo.serverDoes')}</p>
      </section>

      <aside className="ticket" style={px(ticket)}>
        <Qr url={joinUrl} label={t('demo.joinPhone')} />
        <p>{t('demo.joinPhone')}</p>
      </aside>
    </main>
  )
}

type Phase = { at: 'cover'; busy: boolean; error: boolean } | { at: 'rate' } | { at: 'live'; code: string }

export default function Demo() {
  const [phase, setPhase] = useState<Phase>({ at: 'cover', busy: false, error: false })
  const [ids] = useState(() => ({ phone: `demo-letters-${rnd6()}`, tablet: `demo-elf-${rnd6()}`, tv: `demo-board-${rnd6()}` }))
  const [stuck, setStuck] = useState(false)
  const loaded = useRef(new Set<DeviceKind>())
  const { W } = useWindowSize()
  const code = phase.at === 'live' ? phase.code : null
  const narrow = W < NARROW

  // The TV frame cannot unlock its own audio (a tap reaches only the frames around it), so it sends its sounds here.
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin) return
      const data = e.data as { type?: unknown; id?: unknown } | null
      if (!data || data.type !== SOUND_MESSAGE || !isSoundId(data.id)) return
      playSound(data.id)
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])

  // Three frames get eight seconds; a missing one sends the judge to the single-screen version.
  const framed = code !== null && !narrow && !stuck
  useEffect(() => {
    if (!framed) return
    loaded.current = new Set()
    const timer = setTimeout(() => { if (loaded.current.size < DEVICES.length) setStuck(true) }, LOAD_MS)
    return () => clearTimeout(timer)
  }, [framed])

  const start = async () => {
    unlockAudio()
    setPhase({ at: 'cover', busy: true, error: false })
    const made = await openDemo()
    if (made === 'rate') setPhase({ at: 'rate' })
    else if (made) setPhase({ at: 'live', code: made })
    else setPhase({ at: 'cover', busy: false, error: true })
  }

  if (phase.at === 'rate') return <TooMany />
  if (phase.at === 'cover') return <Cover busy={phase.busy} error={phase.error} onStart={start} />

  const live = phase.code
  if (!framed) {
    // Alone in the window the elf plays its own sounds, and the board in its own tab plays them all.
    return <Fallback elfUrl={frameUrl(live, ids.tablet, 'elf', '')} boardUrl={frameUrl(live, ids.tv, 'board', '&sound=all')} />
  }
  const urls: Record<DeviceKind, string> = {
    phone: frameUrl(live, ids.phone, 'letters', '&person=p_demoyou&sound=off'),
    tablet: frameUrl(live, ids.tablet, 'elf', '&sound=off'),
    tv: frameUrl(live, ids.tv, 'board', '&sound=parent'),
  }
  return <Stage code={live} urls={urls} joinUrl={`${location.origin}/w/${live}`} onLoaded={(kind) => loaded.current.add(kind)} />
}
