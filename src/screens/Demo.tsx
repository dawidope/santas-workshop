import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import '../styles/demo.css'
import { Icon } from '../art/icons.tsx'
import { NightSky, Reindeer, SleighArt } from '../art/scene.tsx'
import { isSoundId, playSound, SOUND_MESSAGE, unlockAudio } from '../audio/sfx.ts'
import Button from '../components/Button.tsx'
import LangSwitch from '../components/LangSwitch.tsx'
import Qr from '../components/Qr.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import { demoLayout, liveLine, wirePulse, type Box, type DemoLayout, type Wire } from './demoLayout.ts'
import { demoOpener } from './demoStart.ts'
import { openDemo } from '../net/api.ts'
import type { LiveNumbers } from '../net/feed.ts'
import type { FrameNote } from '../net/useWorkshop.ts'
import { navigate } from '../router.ts'

type DeviceKind = Wire
/** What the judge's phone frame plays: the switch under it flips between the two. */
type PhoneRole = 'letters' | 'santa'
const PHONE_ROLES: { role: PhoneRole; label: Key; icon: 'mail' | 'sleigh' }[] = [
  { role: 'letters', label: 'demo.beLetters', icon: 'mail' },
  { role: 'santa', label: 'demo.beSanta', icon: 'sleigh' },
]

/**
 * Native size of each screen and what it shows; drawn left to right in the order of the three steps.
 * `santaStep` is the caption while the phone is Santa.
 */
const DEVICES: { kind: DeviceKind; w: number; h: number; label: Key; step: Key; santaStep: Key }[] = [
  { kind: 'phone', w: 390, h: 844, label: 'demo.phone', step: 'demo.step1', santaStep: 'demo.step4' },
  { kind: 'tablet', w: 1024, h: 768, label: 'demo.tablet', step: 'demo.step2', santaStep: 'demo.santa2' },
  { kind: 'tv', w: 1280, h: 720, label: 'demo.tv', step: 'demo.step3', santaStep: 'demo.santa3' },
]

const LOAD_MS = 8000

/** One broadcast drawn on the wires: a dot runs in on `from` (none when the server spoke first) and out on `out`. */
interface Pulse { id: number; from: Wire | null; out: Wire[] }
/** How long one leg of a pulse takes; the same number is in demo.css. */
const LEG_MS = 420
const PULSE_MS = 2 * LEG_MS + 500
/** The three frames hear one broadcast within a few milliseconds of each other. */
const BATCH_MS = 90
const PULSE_GAP_MS = 250
const MAX_PULSES = 6

const ROLES = ['letters', 'elf', 'santa', 'board'] as const
const count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** A frame's note to this page, or null for anything else that arrives as a message. */
function frameNote(data: unknown): FrameNote | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (d.sw === 'live' && count(d.sockets) && count(d.sent) && count(d.upMs)) return { sw: 'live', sockets: d.sockets, sent: d.sent, upMs: d.upMs }
  const role = ROLES.find((r) => r === d.role)
  if (d.sw === 'ping' && role) return d.own === true ? { sw: 'ping', role, own: true } : { sw: 'ping', role }
  return null
}

/**
 * The wires' pulses and the plate's numbers, from what the three frames tell this page. A state that a screen's own
 * command caused runs from that screen through the server to the other two; one the server made itself (a letter
 * from the world, the autopilot) runs from the server to all three.
 */
function useServerSigns(stage: { current: HTMLElement | null }): { pulses: Pulse[]; live: LiveNumbers | null } {
  const [pulses, setPulses] = useState<Pulse[]>([])
  const [live, setLive] = useState<LiveNumbers | null>(null)
  useEffect(() => {
    let nextId = 1
    let ownAt = 0
    let batch: ReturnType<typeof setTimeout> | null = null
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const firedAt = new Map<string, number>()
    const fire = (from: Wire | null, out: Wire[]) => {
      const now = Date.now()
      const key = from ?? 'server'
      if (now - (firedAt.get(key) ?? 0) < PULSE_GAP_MS) return
      firedAt.set(key, now)
      const id = nextId++
      setPulses((list) => [...list, { id, from, out }].slice(-MAX_PULSES))
      const timer = setTimeout(() => {
        timers.delete(timer)
        setPulses((list) => list.filter((p) => p.id !== id))
      }, PULSE_MS)
      timers.add(timer)
    }
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin) return
      // Only the three screens of this page are heard, never another window of the same site.
      const frames = stage.current ? [...stage.current.querySelectorAll('iframe')] : []
      if (!frames.some((f) => f.contentWindow === e.source)) return
      const note = frameNote(e.data)
      if (!note) return
      if (note.sw === 'live') return setLive({ sockets: note.sockets, sent: note.sent, upMs: note.upMs })
      if (note.own) {
        ownAt = Date.now()
        const [from, ...out] = wirePulse(note.role)
        fire(from, out)
      } else if (!batch) {
        // The acting screen's own note may come after its neighbours': wait for the whole batch before blaming the server.
        batch = setTimeout(() => {
          batch = null
          if (Date.now() - ownAt > 3 * BATCH_MS) fire(null, ['phone', 'tablet', 'tv'])
        }, BATCH_MS)
      }
    }
    window.addEventListener('message', on)
    return () => {
      window.removeEventListener('message', on)
      if (batch) clearTimeout(batch)
      for (const timer of timers) clearTimeout(timer)
    }
  }, [stage])
  return { pulses, live }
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

/**
 * The way out of the demo into a real game: the start screen, where a family opens its own workshop. A plain link
 * that the router takes over, so it also opens in a new tab.
 */
function PlayForReal({ className, children }: { className: string; children?: ReactNode }) {
  const t = useT()
  return (
    <a className={className} href="/" onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navigate('/') }}>
      {children}
      {t('demo.real')}
    </a>
  )
}

/** The cover: one button whose tap unlocks sound for the whole demo and opens the workshop. */
function Cover({ busy, error, onStart }: { busy: boolean; error: boolean; onStart: () => void }) {
  const t = useT()
  return (
    <main className="sw-start sw-democover">
      <div className="sw-cover sw-onsky">
        <div className="sky"><NightSky /></div>
        <h1>{t('demo.title')}</h1>
        <LangSwitch />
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
          <li>{t('demo.step4')}</li>
        </ol>
        <Button ink="pink" wide onClick={onStart} disabled={busy}>{busy ? t('demo.starting') : t('demo.start')}</Button>
        <a className="sw-demoreal" href="/" onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navigate('/') }}>{t('demo.realCover')}</a>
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

/** No room for three screens, or they did not load: the elf's screen fills the window under a slim bar. */
function Fallback({ code, touch, elfUrl, phoneUrl, boardUrl }: { code: string; touch: boolean; elfUrl: string; phoneUrl: string; boardUrl: string }) {
  const t = useT()
  return (
    <main className="sw-demofb">
      <header>
        <h1>{t('demo.title')}</h1>
        <p>{t('demo.widen')}</p>
        <div className="end">
          {/* The frame has no switch of its own: it follows this one. A phone-sized window gets full touch targets. */}
          <LangSwitch size={touch ? 'md' : 'sm'} />
          <span className="sw-code">{code}</span>
        </div>
      </header>
      <iframe src={elfUrl} title={t('demo.tablet')} />
      <nav>
        <a href={phoneUrl} target="_blank" rel="noopener">
          <Icon name="mail" size={20} />
          {t('demo.openPhone')}
        </a>
        <a href={boardUrl} target="_blank" rel="noopener">
          <Icon name="star" size={20} />
          {t('demo.openBoard')}
        </a>
        <PlayForReal className="real">
          <Icon name="house" size={20} />
        </PlayForReal>
      </nav>
    </main>
  )
}

const px = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h })

interface StageProps {
  L: DemoLayout
  W: number
  H: number
  code: string
  urls: Record<DeviceKind, string>
  joinUrl: string
  phoneRole: PhoneRole
  onPhoneRole: (role: PhoneRole) => void
  onLoaded: (kind: DeviceKind) => void
}

function Stage({ L, W, H, code, urls, joinUrl, phoneRole, onPhoneRole, onLoaded }: StageProps) {
  const t = useT()
  const root = useRef<HTMLElement>(null)
  const { pulses, live } = useServerSigns(root)
  const { k, plate, ticket, phone, tablet, tv, roleSwitch } = L
  const mid = (b: Box) => b.x + b.w / 2
  const wireY = plate.y + plate.h / 2
  const phoneY = Math.min(wireY, phone.y + phone.h - 20 * k)
  const tvX = Math.min(mid(tv), plate.x + plate.w - 40 * k)
  // The server sits in the middle: one wire to every screen (screen end first), and one to the judge's own phone.
  const wire: Record<Wire, [number, number, number, number]> = {
    phone: [phone.x + phone.w, phoneY, plate.x, phoneY],
    tablet: [mid(tablet), tablet.y + tablet.h, mid(tablet), plate.y],
    tv: [tvX, tv.y + tv.h, tvX, plate.y],
  }
  const wires = [wire.phone, wire.tablet, wire.tv, [plate.x + plate.w, wireY, ticket.x, wireY]]
  const svg = { width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': true }
  const lit = pulses.length > 0 ? pulses[pulses.length - 1] : null

  return (
    <main ref={root} className="sw-demo" style={{ '--k': k } as CSSProperties}>
      <header>
        <h1>{t('demo.title')}</h1>
        <div className="end">
          {/* The three frames have no switch of their own: they follow this one. */}
          <LangSwitch size="sm" />
          <span className="sw-code">{code}</span>
          <PlayForReal className="real" />
        </div>
      </header>

      <svg className="wires" {...svg}>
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
            <h2 style={{ height: L.cap }}><span>{t(phoneRole === 'santa' ? d.santaStep : d.step)}</span></h2>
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

      <div className="roleswitch" role="group" aria-label={t('demo.phoneRole')} style={{ ...px(roleSwitch), '--sww': `${roleSwitch.w}px` } as CSSProperties}>
        {PHONE_ROLES.map((r) => (
          <button key={r.role} type="button" aria-pressed={phoneRole === r.role} onClick={() => onPhoneRole(r.role)}>
            <Icon name={r.icon} size={22} />
            <span>{t(r.label)}</span>
          </button>
        ))}
      </div>

      <section className="plate" style={px(plate)}>
        <p>{t('demo.serverDoes')}</p>
        {/* Always one line high, so the first numbers move nothing. */}
        <p className="live">
          <i className="lamp" key={lit?.id ?? 0} data-lit={lit ? '' : undefined} />
          <span>{live ? liveLine(live, t) : t('demo.liveWait')}</span>
        </p>
      </section>

      {/* Over the screens' bezels: every broadcast runs along the wires as a dot. */}
      <svg className="pulses" {...svg}>
        {pulses.flatMap((p) => {
          const legs: { w: Wire; out: boolean }[] = [...(p.from ? [{ w: p.from, out: false }] : []), ...p.out.map((w) => ({ w, out: true }))]
          return legs.map(({ w, out }) => {
            const [sx, sy, px2, py2] = wire[w]
            // Inbound: screen to server. Outbound: server to screen, after the inbound leg if there is one.
            const [x1, y1, x2, y2] = out ? [px2, py2, sx, sy] : [sx, sy, px2, py2]
            const wait = out && p.from ? LEG_MS : 0
            const run = { '--dx': `${x2 - x1}px`, '--dy': `${y2 - y1}px`, animationDelay: `${wait}ms` } as CSSProperties
            return (
              <g key={`${p.id}${w}`}>
                <circle className="ring" cx={sx} cy={sy} r={7 * k} strokeWidth={3 * k} style={{ animationDelay: `${out ? wait + LEG_MS : 0}ms` }} />
                <circle className="dot" cx={x1} cy={y1} r={7 * k} strokeWidth={2.5 * k} style={run} />
              </g>
            )
          })
        })}
      </svg>

      <aside className={L.ticketRow ? 'ticket row' : 'ticket'} style={px(ticket)}>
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
  const [phoneRole, setPhoneRole] = useState<PhoneRole>('letters')
  const loaded = useRef(new Set<DeviceKind>())
  // One demo request at a time, and one start at a time: a double click or a retry never opens two demos.
  const [open] = useState(() => demoOpener(openDemo))
  const starting = useRef(false)
  const { W, H } = useWindowSize()
  const code = phase.at === 'live' ? phase.code : null
  // Null when the window cannot hold three screens with touch targets a finger can still hit.
  const L = demoLayout(W, H)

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
  const framed = code !== null && L !== null && !stuck
  // The frames may finish loading before this effect runs, so the count is reset by start(), not here.
  useEffect(() => {
    if (!framed) return
    const timer = setTimeout(() => { if (loaded.current.size < DEVICES.length) setStuck(true) }, LOAD_MS)
    return () => clearTimeout(timer)
  }, [framed])

  const start = async () => {
    if (starting.current) return
    starting.current = true
    loaded.current = new Set()
    unlockAudio()
    setPhase({ at: 'cover', busy: true, error: false })
    try {
      const made = await open()
      if (made === 'rate') setPhase({ at: 'rate' })
      else if (made && made !== 'slow') setPhase({ at: 'live', code: made })
      else setPhase({ at: 'cover', busy: false, error: true })
    } finally {
      starting.current = false
    }
  }

  if (phase.at === 'rate') return <TooMany />
  if (phase.at === 'cover') return <Cover busy={phase.busy} error={phase.error} onStart={start} />

  const live = phase.code
  if (!framed || !L) {
    // Alone in the window the elf plays its own sounds, and the board in its own tab plays them all.
    return (
      <Fallback
        code={live} touch={W < 700} elfUrl={frameUrl(live, ids.tablet, 'elf', '')}
        phoneUrl={frameUrl(live, ids.phone, 'letters', '&person=p_demoyou')} boardUrl={frameUrl(live, ids.tv, 'board', '&sound=all')}
      />
    )
  }
  const urls: Record<DeviceKind, string> = {
    // A new role is a new address: the frame loads again and says hello in that seat.
    phone: frameUrl(live, ids.phone, phoneRole, '&person=p_demoyou&sound=off'),
    tablet: frameUrl(live, ids.tablet, 'elf', '&sound=off'),
    tv: frameUrl(live, ids.tv, 'board', '&sound=parent'),
  }
  return (
    <Stage
      L={L} W={W} H={H} code={live} urls={urls} joinUrl={`${location.origin}/w/${live}`}
      phoneRole={phoneRole} onPhoneRole={setPhoneRole} onLoaded={(kind) => loaded.current.add(kind)}
    />
  )
}
