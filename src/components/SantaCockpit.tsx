import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { KIDS } from '../../shared/kids.ts'
import { canTakeControl, flightMode, handoverAt } from '../../shared/pilot.ts'
import { DROP_RADIUS } from '../../shared/rules.ts'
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
import { SteerContext } from '../net/steerContext.ts'
import { PENDING_MS, usePending } from '../screens/pending.ts'
import type { RoleScreenProps } from '../screens/types.ts'
import Button from './Button.tsx'
import './cockpit.css'
import FlightOverlay from './FlightOverlay.tsx'
import { flightKey } from './flightMoment.ts'
import { spotOf, type Spot } from './flightPath.ts'
import {
  clampPan, distance, dropReady, edgeArrow, endHold, idleCue, lastMoveAt, mapPoint, moveHold, panStep, pressHold, restSpot, showTarget, steerToSend,
  type Hold, type PilotLevel, type Sent,
} from './pilotTarget.ts'
import { takeoverLeg } from './santaView.ts'
import { varWriter } from './styleVars.ts'
import { countryInSentence, countryName } from './worldLines.ts'

type Props = Pick<RoleScreenProps, 'workshop' | 'deviceId' | 'send' | 'steer' | 'serverNow'> & { level: PilotLevel }

/** One press of an arrow key moves the sleigh this far, in map units. */
const KEY_STEP = 24
/** The ring that spreads from the stop is as wide as the place the gift can be dropped from. */
const RING_W = `${((DROP_RADIUS * 2) / MAP_W) * 100}%`
/** A few stars over the oceans, in map units: [x, y, size]. */
const STARS: [number, number, number][] = [[70, 160, 1.5], [215, 505, 1.3], [470, 215, 1], [540, 455, 1.3], [820, 540, 1], [1005, 548, 1], [1150, 300, 1.2]]

/** After a drop the card of that stop stays this long, with the greeting; then the next stop is shown. */
const CARD_HOLD_MS = 1500
/** The arrow to a stop out of view keeps this far from the edges of the map's window, in px. */
const ARROW_MARGIN = 46

/**
 * The automatic flight this page saw last that the autopilot had taken over from Santa: its first leg starts where
 * the sleigh was left. `takeControl` overwrites `reached`, so the cockpit that gets the reins back looks here to
 * start its sleigh where that leg had it.
 */
let autoLeg: { round: number; startsAt: number; reached: number } | null = null
/** Called with every state by the screens that can get the reins back. */
export function noteAutoFlight(flight: Flight | null): void {
  if (flight && flightMode(flight) === 'auto' && flight.reached !== undefined) autoLeg = { round: flight.round, startsAt: flight.startsAt, reached: flight.reached }
}

/**
 * The stops behind the sleigh when the autopilot took `flight` over from Santa, as this page saw it (`noteAutoFlight`):
 * the automatic flight with the same round and start. Null when this page did not see one.
 */
export function notedTakeover(flight: Flight): number | null {
  return autoLeg && autoLeg.round === flight.round && autoLeg.startsAt === flight.startsAt ? autoLeg.reached : null
}

const prefers = (query: string) => typeof matchMedia === 'function' && matchMedia(query).matches

/** What the pilot is told about one stop of the route. */
interface Target {
  code: string
  home: boolean
  spot: Spot
  /** Who the gift is for. */
  names: string[]
  /** Who says the greeting: the children there, or the one the greeting belongs to. */
  greeter: string[]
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
      return { code, home: true, spot, names, greeter: names, greeting: '', say: null, language: undefined }
    }
    const kids = []
    for (const l of loaded) {
      if (l.from.kind !== 'kid') continue
      const id = l.from.kidId
      const kid = KIDS.find((k) => k.id === id)
      if (kid && kid.country === code) kids.push(kid)
    }
    const first = kids[0] ?? KIDS.find((k) => k.country === code)
    const names = [...new Set(kids.map((k) => k.name))]
    return {
      code, home: false, spot, names, greeter: names.length > 0 || !first ? names : [first.name], greeting: first?.greeting ?? '',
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
  /** The stop is out of view: the arrow at the edge points to it. */
  arrow: boolean
  /** The hand that shows how to drag the sleigh. */
  hand: boolean
  /** The seconds left before the reindeer fly on their own; null while that is far off. */
  warn: number | null
}

/** A wrapped gift, as the automatic flight draws it. */
function GiftArt() {
  return (
    <svg className="ck-gift" viewBox="0 0 60 70" aria-hidden="true" focusable="false">
      <rect x="4" y="24" width="52" height="43" rx="5" fill={INK.yellow} />
      <rect x="1" y="17" width="58" height="14" rx="4" fill={INK.yellow} />
      <rect x="4" y="31" width="52" height="4" fill={INK.navy} opacity=".14" />
      <rect x="25" y="17" width="10" height="50" fill={INK.pink} />
      <path d="M30 17C20 2 7 6 13 14C17 19 26 18 30 17C34 18 43 19 47 14C53 6 40 2 30 17Z" fill={INK.pink} />
    </svg>
  )
}

/** The hand that drags the sleigh; its fingertip is the top of the picture, a third from the left. */
function HandArt() {
  return (
    <svg viewBox="0 0 60 78" aria-hidden="true" focusable="false">
      <g fill={INK.white} stroke={INK.navy} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M14 36V11a8 8 0 0 1 16 0v19h14a11 11 0 0 1 11 11v10a16 16 0 0 1-16 16H29a16 16 0 0 1-13-7L4 44a6 6 0 0 1 10-7z" />
        <path d="M30 30v9M39 31v8M47 34v6" fill="none" strokeWidth="3" />
      </g>
      <rect x="18" y="64" width="34" height="12" rx="5" fill={INK.pink} stroke={INK.navy} strokeWidth="4" />
    </svg>
  )
}

/** Home on the map, in map units: a small house with a lit window, standing on its place. */
function HouseMark({ spot }: { spot: Spot }) {
  return (
    <g transform={`translate(${spot.x} ${spot.y})`}>
      <circle cy="-15" r="34" fill={INK.yellow} opacity=".26" />
      <g stroke={INK.navy} strokeWidth="4" strokeLinejoin="round">
        <path d="M-17 0V-19H17V0Z" fill={INK.white} />
        <path d="M-24 -18L0 -39L24 -18Z" fill={INK.red} />
      </g>
      <rect x="-7" y="-14" width="14" height="14" rx="2" fill={INK.yellow} />
    </g>
  )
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
  const { getLastSteer } = useContext(SteerContext)

  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  // Where the sleigh starts, in map units (`restSpot`). A phone that comes back in the middle of the flight: the last
  // steer since the last move, else the stop last dropped on. The reins just taken back: where the automatic flight
  // had it, so nothing jumps. Otherwise the pole.
  const [start] = useState(() => {
    const spots = targets.map((s) => s.spot)
    const seen = notedTakeover(flight)
    const leg = seen === null ? null : takeoverLeg({ ...flight, mode: 'auto', reached: seen }, getLastSteer(), spots)
    return restSpot(flight, spots, getLastSteer(), prefers('(prefers-reduced-motion: reduce)'), leg)
  })
  const pos = useRef<Spot>({ x: start.x, y: start.y })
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
  /** When the child last touched the map (server clock); null before the first touch. */
  const touchAt = useRef<number | null>(null)
  /** When this phone last told the server where the sleigh is (server clock): the idle rules count from there. */
  const steerAt = useRef<number | null>(null)
  /** Until when the card of the stop just dropped on stays (the page's clock). */
  const holdUntil = useRef(0)
  const [view, setView] = useState<View>({ count: 0, shown: false, ready: false, arrow: false, hand: false, warn: null })
  const [face, setFace] = useState(start.face)
  /** The stop whose greeting is on the card after a drop, and where the sleigh was over it, as shares of the map. */
  const [hello, setHello] = useState<{ index: number; fx: number; fy: number } | null>(null)
  /** A mouse aims and clicks; it is told so. */
  const fine = useMemo(() => prefers('(pointer: fine)'), [])

  const live = useRef({ flight, target, reached, level, steer, serverNow, view, face, getLastSteer })
  live.current = { flight, target, reached, level, steer, serverNow, view, face, getLastSteer }

  /** Tells the server where the sleigh is, if it is time to: `lift` is the finger leaving the map. Reads only refs. */
  const sendSteer = (lift: boolean) => {
    const c = live.current
    const out = steerToSend(sent.current, pos.current, performance.now(), { started: c.serverNow() >= c.flight.startsAt, over: c.target === null, lift })
    if (!out) return
    sent.current = out
    steerAt.current = c.serverNow()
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
      // Just after a drop the card and the falling gift belong to that stop: the next one waits its turn.
      const holding = nowMs < holdUntil.current
      if (holding) {
        // nothing of the next stop yet
      } else if (c.target && started) {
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
      // A stop that would glow but is off the screen: the arrow at the nearest edge points to it.
      let arrow = false
      if (shown && c.target) {
        const a = edgeArrow({ x: pan + c.target.spot.x * scale, y: c.target.spot.y * scale }, { left: 0, top: 0, width: viewW, height: mapH }, ARROW_MARGIN)
        if (a) {
          arrow = true
          write('--ax', `${a.x.toFixed(1)}px`)
          write('--ay', `${a.y.toFixed(1)}px`)
          write('--aa', `${Math.round(a.angle)}deg`)
        }
      }
      // A child who is not steering is shown how, and told before the reindeer take the flight. The server counts
      // from the last steer it had, also one this page sent before a reload.
      if (d) touchAt.current = now
      const cue = idleCue({ now, lastTouchAt: touchAt.current, flightHandoverAt: handoverAt(c.flight, lastMoveAt(steerAt.current, c.getLastSteer())) })
      const flying = started && c.target !== null
      const hand = flying && !holding && !ready && cue.hand
      const warn = flying ? cue.warnIn : null
      if (hand && c.target) {
        // The hand drags towards the stop when the map shows it, else simply down onto the map.
        const far = distance(p, c.target.spot)
        const to = shown && far > 1 ? { x: (c.target.spot.x - p.x) / far, y: (c.target.spot.y - p.y) / far } : { x: 0, y: 1 }
        write('--hx', to.x.toFixed(1))
        write('--hy', to.y.toFixed(1))
      }
      const count = started ? 0 : Math.min(3, Math.max(1, Math.ceil((c.flight.startsAt - now) / 1000)))
      const v = c.view
      if (count !== v.count || shown !== v.shown || ready !== v.ready || arrow !== v.arrow || hand !== v.hand || warn !== v.warn) {
        c.view = { count, shown, ready, arrow, hand, warn }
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

  // The card of the stop just dropped on leaves on its own; then the next stop is shown.
  useEffect(() => {
    if (hello === null) return
    const timer = setTimeout(() => setHello(null), CARD_HOLD_MS)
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
    touchAt.current = serverNow()
    pos.current.x = clamp(pos.current.x + by[0] * KEY_STEP, 0, MAP_W)
    pos.current.y = clamp(pos.current.y + by[1] * KEY_STEP, 0, MAP_H)
  }

  const drop = () => {
    if (!target || !view.ready) return
    asked.current = { index: reached, at: performance.now() }
    holdUntil.current = performance.now() + CARD_HOLD_MS
    touchAt.current = serverNow()
    live.current.view = { ...view, shown: false, ready: false, arrow: false, hand: false }
    setView(live.current.view)
    send({ type: 'dropGift', index: reached })
    playSound('pop')
    if (target.home) speak(t('flight.home'), voiceLang(lang))
    else if (target.say) speak(target.say.text, target.say.lang)
    setHello({ index: reached, fx: (pos.current.x - target.spot.x) / MAP_W, fy: (pos.current.y - target.spot.y) / MAP_H })
  }

  const greeted = hello !== null ? targets[hello.index] ?? null : null
  const country = target && !target.home ? countryInSentence(lang, target.code) : ''
  const find = !target ? '' : target.home ? t('pilot.findHome') : t('pilot.find', { country })
  const who = !target ? '' : target.home ? listOf(lang, target.names) : [listOf(lang, target.names), countryName(lang, target.code)].filter(Boolean).join(', ')
  // The card after a drop: who says the greeting, then the greeting ("Davi: Feliz Natal!"); at home, "Home!" and who lives there.
  const greeter = greeted ? listOf(lang, greeted.greeter) : ''
  const said = !greeted ? '' : greeted.home ? t('flight.home') : greeted.greeting
  const warning = view.warn !== null ? t('pilot.warn', { n: view.warn }) : ''
  const dragHint = t(fine ? 'pilot.dragMouse' : 'pilot.drag')
  // What the bottom row says: the button when the gift can go, else the countdown to the reindeer, else what to do.
  const dock = view.count > 0 ? 'count' : view.ready ? 'drop' : view.warn !== null ? 'warn' : over ? 'over' : 'hint'
  const homeAt = targets.findIndex((s) => s.home)

  return (
    <div ref={root} className={over ? 'sw-ck over' : 'sw-ck'}>
      <div className="ck-in">
        {greeted && hello ? (
          <article key={`said ${hello.index}`} className="ck-card">
            <span className="ck-flag"><Flag country={greeted.code} width={96} /></span>
            <div>
              <h1>
                {!greeted.home && greeter && <>{greeter}: </>}
                <span lang={greeted.home ? undefined : greeted.language}>{said}</span>
              </h1>
              <p>{greeted.home ? greeter : countryName(lang, greeted.code)}</p>
            </div>
          </article>
        ) : target && (
          <article key={reached} className="ck-card">
            <span className="ck-flag"><Flag country={target.code} width={96} /></span>
            <div>
              <h1>{find}</h1>
              {who && <p>{who}</p>}
            </div>
          </article>
        )}
        {over && !greeted && <p className="ck-hoho" aria-hidden="true">{t('santa.hoho')}</p>}

        <div
          ref={stage} className="ck-stage" tabIndex={0} role="application" aria-label={dragHint}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key}
        >
          <div className="ck-map" style={{ '--ring-w': RING_W } as CSSProperties}>
            <WorldMap highlight={view.shown && target ? [target.spot] : []}>
              <g fill={INK.yellow}>
                {STARS.map(([x, y, s]) => <use key={x} href="#sw-starp" transform={`translate(${x} ${y}) scale(${s * 1.5})`} />)}
              </g>
              {/* Home has its place on the map from the start, so "Fly home!" is somewhere to go. */}
              {homeAt >= 0 && <HouseMark spot={targets[homeAt].spot} />}
              {targets.map((s, i) => i < reached && !s.home && (
                <g key={i} transform={`translate(${s.spot.x} ${s.spot.y})`}>
                  <circle r="9.5" fill={INK.navy} />
                  <circle r="6" fill={INK.yellow} />
                </g>
              ))}
            </WorldMap>
            {view.shown && target && ['ck-ring', 'ck-ring ck-ring2'].map((cls) => (
              <i key={`${cls} ${reached}`} className={cls} style={{ left: `${(target.spot.x / MAP_W) * 100}%`, top: `${(target.spot.y / MAP_H) * 100}%` }} />
            ))}
            {greeted && hello && (
              <span
                key={hello.index} className="ck-fall" aria-hidden="true"
                style={{ left: `${(greeted.spot.x / MAP_W) * 100}%`, top: `${(greeted.spot.y / MAP_H) * 100}%`, '--fx': hello.fx.toFixed(4), '--fy': hello.fy.toFixed(4) } as CSSProperties}
              >
                <i className="ck-burst" />
                <i className="ck-burst ck-burst2" />
                <GiftArt />
              </span>
            )}
            <div className="ck-team" aria-hidden="true">
              <i className="ck-spot" />
              <div className="ck-turn" style={{ transform: `scaleX(${face})` }}>
                <span className="ck-sl"><SleighArt gifts={targets.length - reached} capacity={Math.max(1, targets.length)} /></span>
                <i className="ck-reins" />
                <span className="ck-rd"><Reindeer size={120} /></span>
                <span className="ck-rd"><Reindeer size={120} /></span>
              </div>
              {view.hand && <span className="ck-hand"><i /><HandArt /></span>}
            </div>
          </div>
          {view.arrow && target && (
            <div className="ck-arrow" aria-hidden="true">
              <div className="ck-arrow-dir">
                <div className="ck-arrow-bob">
                  <i className="ck-arrow-tip" />
                  <span className="ck-arrow-flag"><Flag country={target.code} width={48} /></span>
                </div>
              </div>
            </div>
          )}
          {view.count > 0 && <b key={view.count} className="ck-count" aria-hidden="true">{view.count}</b>}
        </div>

        <div className={`ck-dock is-${dock}`}>
          <p className="ck-say ck-hint">{view.count > 0 ? t('flight.holdOn') : dragHint}</p>
          <p className="ck-say ck-warn" aria-hidden="true">{warning}</p>
          <Button ink="red" icon="box" wide className="ck-drop" disabled={dock !== 'drop'} onClick={drop}>
            {t('pilot.drop')}
          </Button>
        </div>
      </div>
      <p className="sw-vh" role="status">
        {view.count > 0 ? t('flight.countdown', { n: view.count }) : greeted ? [greeter, said].filter(Boolean).join(': ') : over ? t('santa.hoho') : warning || find}
      </p>
    </div>
  )
}

/**
 * "The reindeer know the way! Touch to steer again": the reins of an automatic flight, for the screen that may take
 * them (`canTakeControl`). It is there only while it works: not in the countdown, not once the sleigh flies home.
 */
export function RetakeButton({ workshop, deviceId, send, serverNow, className }: Pick<Props, 'workshop' | 'deviceId' | 'send' | 'serverNow'> & { className?: string }) {
  const t = useT()
  const auto = workshop.flight !== null && flightMode(workshop.flight) === 'auto'
  // Whether the reins can be taken changes with the clock alone (the start, the last stop), so it is looked at again.
  const [, look] = useState(0)
  useEffect(() => {
    if (!auto) return
    const timer = setInterval(() => look((x) => x + 1), 250)
    return () => clearInterval(timer)
  }, [auto])
  const can = canTakeControl(workshop, deviceId, serverNow())
  const { state, begin } = usePending(!can)
  if (!can) return null
  const take = () => {
    if (!begin()) return
    playSound('pop')
    send({ type: 'takeControl' })
  }
  return (
    <button type="button" className={className ? `sw-retake ${className}` : 'sw-retake'} disabled={state === 'waiting'} onClick={take}>
      <span className="deer" aria-hidden="true"><Reindeer size={52} /></span>
      <span>{t('pilot.retake')}</span>
    </button>
  )
}

/**
 * Santa's phone in a flight it steers: the cockpit. When the autopilot has taken the flight over, the same
 * phone watches the rest of it like any other screen, with a button that gives the reins back.
 */
export default function SantaCockpit({ workshop, deviceId, send, steer, serverNow, level }: Props) {
  // The flight that has landed here, by its key, as in `LocalFlight`.
  const [landed, setLanded] = useState<string | null>(null)
  const flight = workshop.flight
  noteAutoFlight(flight)
  if (!flight) return null
  if (flightMode(flight) === 'santa' && flight.pilot === deviceId) {
    // A new cockpit for every flight, and for every time the reins come back: it starts where the sleigh is then.
    return <Cockpit key={`${flight.round}:${flight.startsAt}`} flight={flight} workshop={workshop} send={send} steer={steer} serverNow={serverNow} level={level} />
  }
  const key = flightKey(flight)
  if (landed === key) return null
  return (
    <>
      <FlightOverlay key={key} flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setLanded(key)} />
      <RetakeButton workshop={workshop} deviceId={deviceId} send={send} serverNow={serverNow} className="over" />
    </>
  )
}
