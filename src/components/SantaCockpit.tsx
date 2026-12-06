import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { KIDS } from '../../shared/kids.ts'
import { flightMode } from '../../shared/pilot.ts'
import { DROP_RADIUS, FLIGHT_STOP_MS } from '../../shared/rules.ts'
import type { Flight, Workshop } from '../../shared/types.ts'
import { INK } from '../art/defs.tsx'
import { Flag } from '../art/flags.tsx'
import { MAP_H, MAP_W } from '../art/project.ts'
import { Reindeer, SleighArt } from '../art/scene.tsx'
import { WorldMap } from '../art/WorldMap.tsx'
import { playSound } from '../audio/sfx.ts'
import { speak, voiceLang } from '../audio/voice.ts'
import { useLang, useT, type Key } from '../i18n/index.tsx'
import { personName } from '../i18n/personName.ts'
import { PENDING_MS } from '../screens/pending.ts'
import type { RoleScreenProps } from '../screens/types.ts'
import Button from './Button.tsx'
import './cockpit.css'
import FlightOverlay from './FlightOverlay.tsx'
import { flightKey } from './flightMoment.ts'
import { POLE, spotOf, type Spot } from './flightPath.ts'
import {
  clampPan, distance, dropReady, endHold, mapPoint, moveHold, panStep, pressHold, showTarget, steerToSend, type Hold, type PilotLevel, type Sent,
} from './pilotTarget.ts'
import { varWriter } from './styleVars.ts'
import { countryInSentence, countryName } from './worldLines.ts'

type Props = Pick<RoleScreenProps, 'workshop' | 'deviceId' | 'send' | 'steer' | 'serverNow'> & { level: PilotLevel }

/** One press of an arrow key moves the sleigh this far, in map units. */
const KEY_STEP = 24
/** The ring that spreads from the stop is as wide as the place the gift can be dropped from. */
const RING_W = `${((DROP_RADIUS * 2) / MAP_W) * 100}%`
/** A few stars over the oceans, in map units: [x, y, size]. */
const STARS: [number, number, number][] = [[70, 160, 1.5], [215, 505, 1.3], [470, 215, 1], [540, 455, 1.3], [820, 540, 1], [1005, 548, 1], [1150, 300, 1.2]]

/** What the pilot is told about one stop of the route. */
interface Target {
  code: string
  home: boolean
  spot: Spot
  /** Who the gift is for. */
  names: string[]
  /** How they say Merry Christmas there, as printed; empty at home. */
  greeting: string
  /** The greeting as the voice reads it, and in which language; null at home. */
  say: { text: string; lang: string } | null
  /** The greeting's language (BCP 47), for a screen reader. */
  language: string | undefined
}

function targetsOf(flight: Flight, w: Workshop, t: (k: Key) => string): Target[] {
  const loaded = w.letters.filter((l) => l.round === flight.round)
  return flight.stops.map((code) => {
    const spot = spotOf(code, w.homeSpot)
    if (code === 'home') {
      const names: string[] = []
      for (const l of loaded) {
        if (l.from.kind !== 'person') continue
        const id = l.from.personId
        const person = w.people.find((p) => p.id === id)
        const name = person && personName(person, t)
        if (name && !names.includes(name)) names.push(name)
      }
      return { code, home: true, spot, names, greeting: '', say: null, language: undefined }
    }
    const kids = []
    for (const l of loaded) {
      if (l.from.kind !== 'kid') continue
      const id = l.from.kidId
      const kid = KIDS.find((k) => k.id === id)
      if (kid && kid.country === code) kids.push(kid)
    }
    const first = kids[0] ?? KIDS.find((k) => k.country === code)
    return {
      code, home: false, spot, names: [...new Set(kids.map((k) => k.name))], greeting: first?.greeting ?? '',
      say: first ? { text: first.speak ?? first.greeting, lang: first.speechLang } : null, language: first?.language,
    }
  })
}

function listOf(lang: string, names: string[]): string {
  try {
    return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(names)
  } catch {
    return names.join(', ')
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** What React draws; where the sleigh and the map are goes straight to CSS variables. */
interface View {
  /** 3, 2, 1 before the start; 0 once the sleigh may be steered. */
  count: number
  /** The stop glows on the map. */
  shown: boolean
  /** The drop button is there. */
  ready: boolean
}

/**
 * The map the child flies over: drag the sleigh to the stop named on the card, then drop the gift there.
 * Where the sleigh is goes to the server as `steer` and from there to the TV; this phone never waits for it.
 */
function Cockpit({ flight, workshop, send, steer, serverNow, level }: Omit<Props, 'deviceId'> & { flight: Flight }) {
  const t = useT()
  const lang = useLang()
  const targets = useMemo(() => targetsOf(flight, workshop, t), [flight, workshop, t])
  const reached = Math.min(flight.reached ?? 0, targets.length)
  const target = targets[reached] ?? null
  const over = target === null

  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  // Where the sleigh is, in map units. A phone that comes back in the middle of the flight starts at the last stop.
  const pos = useRef<Spot>(reached > 0 ? { ...targets[reached - 1].spot } : { ...POLE })
  /** The finger that holds the sleigh. */
  const drag = useRef<Hold | null>(null)
  /** What the server was last told: the frames and the lift share it, so the lift is never sent twice. */
  const sent = useRef<Sent>({ x: Math.round(pos.current.x * 10) / 10, y: Math.round(pos.current.y * 10) / 10, at: -Infinity })
  /** The map's left edge on the screen, in px; null until the map has been measured. */
  const panAt = useRef<number | null>(null)
  /** The drop this phone has asked for and not yet seen in the state. */
  const asked = useRef<{ index: number; at: number } | null>(null)
  /** On the harder level a stop that has lit up stays lit. */
  const lit = useRef<number>(-1)
  const [view, setView] = useState<View>({ count: 0, shown: false, ready: false })
  const [face, setFace] = useState(1)
  /** The stop whose greeting is on the screen after a drop. */
  const [hello, setHello] = useState<number | null>(null)

  const live = useRef({ flight, target, reached, level, steer, serverNow, view, face })
  live.current = { flight, target, reached, level, steer, serverNow, view, face }

  /** Tells the server where the sleigh is, if it is time to: `lift` is the finger leaving the map. Reads only refs. */
  const sendSteer = (lift: boolean) => {
    const c = live.current
    const out = steerToSend(sent.current, pos.current, performance.now(), { started: c.serverNow() >= c.flight.startsAt, over: c.target === null, lift })
    if (!out) return
    sent.current = out
    c.steer(out.x, out.y)
  }
  const sendRef = useRef(sendSteer)
  sendRef.current = sendSteer

  useLayoutEffect(() => {
    const box = stage.current
    const el = root.current
    if (!box || !el) return
    const write = varWriter((name, value) => el.style.setProperty(name, value))
    let viewW = box.clientWidth
    let mapH = box.clientHeight
    const measure = () => {
      viewW = box.clientWidth
      mapH = box.clientHeight
    }
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    sizes?.observe(box)

    let last = performance.now()
    let raf = 0
    const frame = (nowMs: number) => {
      raf = requestAnimationFrame(frame)
      const c = live.current
      const dt = Math.min(100, nowMs - last)
      last = nowMs
      const mapW = mapH * 2
      if (mapW <= 0) return
      const scale = mapW / MAP_W
      let pan = panAt.current ?? clampPan(viewW / 2 - pos.current.x * scale, viewW, mapW)
      const now = c.serverNow()
      const started = now >= c.flight.startsAt
      const d = drag.current
      const p = pos.current
      const before = p.x
      // The sleigh is under the finger; near the screen's edge the map slides and the finger keeps hold of it.
      // A finger already down in the countdown is kept: the sleigh comes to it at the start.
      const place = () => {
        if (!d || !started) return
        const at = mapPoint(d.x, d.y, d, pan, scale)
        p.x = at.x
        p.y = at.y
      }
      place()
      pan = panStep(pan, pan + p.x * scale, viewW, mapW, dt)
      panAt.current = pan
      place()
      if (Math.abs(p.x - before) > 1.5) {
        const next = p.x > before ? 1 : -1
        if (next !== c.face) {
          c.face = next
          setFace(next)
        }
      }
      write('--pan', `${pan.toFixed(1)}px`)
      write('--px', (p.x / MAP_W).toFixed(5))
      write('--py', (p.y / MAP_H).toFixed(5))

      sendRef.current(false)

      let shown = false
      let ready = false
      if (c.target && started) {
        const far = distance(p, c.target.spot)
        const moved = Math.max(c.flight.movedAt ?? c.flight.startsAt, c.flight.startsAt)
        if (lit.current === c.reached || showTarget(c.level, far, now - moved)) {
          lit.current = c.reached
          shown = true
        }
        const waiting = asked.current !== null && asked.current.index === c.reached && nowMs - asked.current.at < PENDING_MS
        ready = !waiting && dropReady(far, c.reached === 0 ? Infinity : now - (c.flight.movedAt ?? c.flight.startsAt))
      } else if (c.target) {
        // Through the countdown the easy level already shows where to go.
        shown = c.level === 'easy'
      }
      const count = started ? 0 : Math.min(3, Math.max(1, Math.ceil((c.flight.startsAt - now) / 1000)))
      if (count !== c.view.count || shown !== c.view.shown || ready !== c.view.ready) {
        c.view = { count, shown, ready }
        setView(c.view)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      sizes?.disconnect()
    }
  }, [])

  // One tick for each number of the countdown.
  useEffect(() => {
    if (view.count > 0) playSound('tick')
  }, [view.count])

  // The greeting leaves on its own; the drop button of the next stop takes its place sooner when it is in range.
  useEffect(() => {
    if (hello === null) return
    const timer = setTimeout(() => setHello(null), FLIGHT_STOP_MS)
    return () => clearTimeout(timer)
  }, [hello])

  // The newest finger takes the sleigh, even over another one or in the countdown.
  const down = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const next = pressHold(drag.current, { id: e.pointerId, pointerType: e.pointerType, button: e.button, x: e.clientX, y: e.clientY, left: box.left, top: box.top })
    if (next === drag.current) return
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
    drag.current = next
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = moveHold(drag.current, e.pointerId, e.clientX, e.clientY)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || endHold(d, e.pointerId) === d) return
    // The last place under the finger, then the one message that is not held back by the 100 ms.
    // A cancelled touch (the system took it) or a lost capture says nothing true about where it was: the sleigh stays put.
    const scale = (e.currentTarget.clientHeight * 2) / MAP_W
    if (e.type === 'pointerup' && scale > 0 && panAt.current !== null && serverNow() >= live.current.flight.startsAt) {
      const at = mapPoint(e.clientX, e.clientY, d, panAt.current, scale)
      pos.current.x = at.x
      pos.current.y = at.y
    }
    drag.current = null
    sendSteer(true)
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const by = step[e.key]
    if (!by || serverNow() < flight.startsAt) return
    e.preventDefault()
    pos.current.x = clamp(pos.current.x + by[0] * KEY_STEP, 0, MAP_W)
    pos.current.y = clamp(pos.current.y + by[1] * KEY_STEP, 0, MAP_H)
  }

  const drop = () => {
    if (!target || !view.ready) return
    asked.current = { index: reached, at: performance.now() }
    live.current.view = { ...view, ready: false }
    setView(live.current.view)
    send({ type: 'dropGift', index: reached })
    playSound('pop')
    if (target.home) speak(t('flight.home'), voiceLang(lang))
    else if (target.say) speak(target.say.text, target.say.lang)
    setHello(reached)
  }

  const greeted = hello !== null ? targets[hello] ?? null : null
  const country = target && !target.home ? countryInSentence(lang, target.code) : ''
  const find = !target ? '' : target.home ? t('pilot.findHome') : t('pilot.find', { country })
  const who = !target ? '' : target.home ? listOf(lang, target.names) : [listOf(lang, target.names), countryName(lang, target.code)].filter(Boolean).join(', ')
  // What the bottom row says: the button when the gift can go, else the greeting just heard, else what to do.
  const dock = view.count > 0 ? 'count' : view.ready ? 'drop' : greeted ? 'hello' : over ? 'over' : 'hint'

  return (
    <div ref={root} className={over ? 'sw-ck over' : 'sw-ck'}>
      <div className="ck-in">
        {target && (
          <article key={reached} className="ck-card">
            <span className="ck-flag"><Flag country={target.code} width={96} /></span>
            <div>
              <h1>{find}</h1>
              {who && <p>{who}</p>}
            </div>
          </article>
        )}
        {over && <p className="ck-hoho" aria-hidden="true">{t('santa.hoho')}</p>}

        <div
          ref={stage} className="ck-stage" tabIndex={0} role="application" aria-label={t('pilot.drag')}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key}
        >
          <div className="ck-map" style={{ '--ring-w': RING_W } as CSSProperties}>
            <WorldMap highlight={view.shown && target ? [target.spot] : []}>
              <g fill={INK.yellow}>
                {STARS.map(([x, y, s]) => <use key={x} href="#sw-starp" transform={`translate(${x} ${y}) scale(${s * 1.5})`} />)}
              </g>
              {targets.map((s, i) => i < reached && (
                <g key={i} transform={`translate(${s.spot.x} ${s.spot.y})`}>
                  <circle r="9.5" fill={INK.navy} />
                  <circle r="6" fill={INK.yellow} />
                </g>
              ))}
            </WorldMap>
            {view.shown && target && ['ck-ring', 'ck-ring ck-ring2'].map((cls) => (
              <i key={`${cls} ${reached}`} className={cls} style={{ left: `${(target.spot.x / MAP_W) * 100}%`, top: `${(target.spot.y / MAP_H) * 100}%` }} />
            ))}
            <div className="ck-team" aria-hidden="true">
              <i className="ck-spot" />
              <div className="ck-turn" style={{ transform: `scaleX(${face})` }}>
                <span className="ck-sl"><SleighArt gifts={targets.length - reached} capacity={Math.max(1, targets.length)} /></span>
                <i className="ck-reins" />
                <span className="ck-rd"><Reindeer size={120} /></span>
                <span className="ck-rd"><Reindeer size={120} /></span>
              </div>
            </div>
          </div>
          {view.count > 0 && <b key={view.count} className="ck-count" aria-hidden="true">{view.count}</b>}
        </div>

        <div className={`ck-dock is-${dock}`}>
          <p className="ck-say ck-hint">{view.count > 0 ? t('flight.holdOn') : t('pilot.drag')}</p>
          {greeted && (
            <p key={hello} className="ck-say ck-hello" lang={greeted.home ? undefined : greeted.language}>
              {greeted.home ? t('flight.home') : greeted.greeting}
            </p>
          )}
          <Button ink="red" icon="box" wide className="ck-drop" disabled={dock !== 'drop'} onClick={drop}>
            {t('pilot.drop')}
          </Button>
        </div>
      </div>
      <p className="sw-vh" role="status">{view.count > 0 ? t('flight.countdown', { n: view.count }) : over ? t('santa.hoho') : find}</p>
    </div>
  )
}

/**
 * Santa's phone in a flight it steers: the cockpit. When the autopilot has taken the flight over, the same
 * phone watches the rest of it like any other screen, with one calm line that says so.
 */
export default function SantaCockpit({ workshop, deviceId, send, steer, serverNow, level }: Props) {
  const t = useT()
  // The flight that has landed here, by its key, as in `LocalFlight`.
  const [landed, setLanded] = useState<string | null>(null)
  const flight = workshop.flight
  if (!flight) return null
  if (flightMode(flight) === 'santa' && flight.pilot === deviceId) {
    return <Cockpit key={flight.round} flight={flight} workshop={workshop} send={send} steer={steer} serverNow={serverNow} level={level} />
  }
  const key = flightKey(flight)
  if (landed === key) return null
  return (
    <>
      <FlightOverlay key={key} flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setLanded(key)} />
      <p className="sw-ck-auto" role="status">{t('pilot.auto')}</p>
    </>
  )
}
