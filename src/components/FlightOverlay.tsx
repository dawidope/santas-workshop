import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { KIDS } from '../../shared/kids.ts'
import { flightMode } from '../../shared/pilot.ts'
import type { AvatarId, Flight, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { INK } from '../art/defs.tsx'
import { Flag } from '../art/flags.tsx'
import { MAP_H, MAP_W } from '../art/project.ts'
import { Reindeer, SleighArt } from '../art/scene.tsx'
import { GLOW_R, WorldMap } from '../art/WorldMap.tsx'
import { playSound } from '../audio/sfx.ts'
import { useLang, useT, type Key } from '../i18n/index.tsx'
import { personName } from '../i18n/personName.ts'
import type { Steer } from '../net/feed.ts'
import { SteerContext } from '../net/steerContext.ts'
import '../styles/flight.css'
import { flightKey, flightMoment, flightPose, flightRuns, giftsDropped, type FlightMoment, type FlightPose } from './flightMoment.ts'
import { flightSpot, legPath, POLE, spotOf, type Spot } from './flightPath.ts'
import { cruisePose, santaFlightPose, santaMoment, santaPose, takeoverLeg, type SantaMoment } from './santaView.ts'
import { varWriter } from './styleVars.ts'
import { countryInSentence } from './worldLines.ts'

interface Props {
  flight: Flight
  workshop: Workshop
  /** The server-synced clock: every screen draws the same instant. */
  serverNow: () => number
  /** Called once, when the clock passes `flight.endsAt`. */
  onDone?: () => void
  /** Drawn on the map's sheet (2:1, the units of `project`) in place of the halftone world map. */
  background?: ReactNode
}

/** What one stop of the route shows. */
interface StopInfo {
  code: string
  home: boolean
  greeting: string
  language: string | undefined
  names: string[]
  people: { name: string; avatar: AvatarId }[]
  gifts: number
  /** Where the stop is on the world map. */
  spot: Spot
  /** The language tag of the greeting (BCP 47), for a screen reader's voice. */
  speechLang: string | undefined
}

function stopsOf(flight: Flight, w: Workshop, t: (k: Key) => string): StopInfo[] {
  const loaded = w.letters.filter((l) => l.round === flight.round)
  return flight.stops.map((code) => {
    const spot = spotOf(code, w.homeSpot)
    if (code === 'home') {
      const people: StopInfo['people'] = []
      let gifts = 0
      for (const l of loaded) {
        if (l.from.kind !== 'person') continue
        gifts += 1
        const id = l.from.personId
        const person = w.people.find((x) => x.id === id)
        const name = person ? personName(person, t) : ''
        if (person && !people.some((x) => x.name === name && x.avatar === person.avatar)) people.push({ name, avatar: person.avatar })
      }
      return { code, home: true, greeting: '', language: undefined, names: people.map((x) => x.name), people, gifts: Math.max(1, gifts), spot, speechLang: undefined }
    }
    const kids = []
    for (const l of loaded) {
      if (l.from.kind !== 'kid') continue
      const id = l.from.kidId
      const kid = KIDS.find((k) => k.id === id)
      if (kid && kid.country === code) kids.push(kid)
    }
    // A screen that joined without the letters still knows how the country says Merry Christmas.
    const first = kids[0] ?? KIDS.find((k) => k.country === code)
    return {
      code, home: false, greeting: first?.greeting ?? '', language: first?.language,
      names: [...new Set(kids.map((k) => k.name))], people: [], gifts: Math.max(1, kids.length), spot, speechLang: first?.speechLang,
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

/**
 * What React has to draw; everything that glides is written straight to CSS variables instead.
 * `index` is the stop the route strip marks, `card` the stop whose card is up (-1: none) and `dropped` how many
 * of its gifts have left the sleigh. `fly` is a flight Santa steers, between the countdown and the last drop.
 */
interface View { phase: FlightMoment['phase'] | 'fly'; index: number; count: number; card: number; dropped: number }

function viewOf(m: FlightMoment, stops: StopInfo[], still: boolean): View {
  if (m.phase === 'countdown') return { phase: m.phase, index: -1, count: m.count, card: -1, dropped: 0 }
  if (m.phase === 'stop') {
    const gifts = stops[m.index]?.gifts ?? 0
    return { phase: m.phase, index: m.index, count: 0, card: m.index, dropped: still ? gifts : giftsDropped(m.p, gifts, m.index) }
  }
  return { phase: m.phase, index: stops.length, count: 0, card: -1, dropped: 0 }
}

/** The same for a flight Santa steers: the strip marks the stop he is looking for, the card is the stop he just dropped on. */
function santaViewOf(m: SantaMoment, stops: StopInfo[], still: boolean): View {
  if (m.phase === 'countdown') return { phase: m.phase, index: -1, count: m.count, card: -1, dropped: 0 }
  if (m.phase === 'done') return { phase: m.phase, index: stops.length, count: 0, card: -1, dropped: 0 }
  const gifts = m.card ? stops[m.card.index]?.gifts ?? 0 : 0
  // The card of a stop that is not the first: its gifts never wait for the climb.
  const dropped = m.card ? (still ? gifts : giftsDropped(m.card.p, gifts, 1)) : 0
  return { phase: m.phase, index: m.phase === 'fly' ? m.reached : stops.length, count: 0, card: m.card ? m.card.index : -1, dropped }
}

const sameView = (a: View, b: View) => a.phase === b.phase && a.index === b.index && a.count === b.count && a.card === b.card && a.dropped === b.dropped

/** The moment of a flight as this screen draws it: Santa's, or the clock's. */
function momentOf(flight: Flight, now: number, stops: StopInfo[], still: boolean): { santa: SantaMoment | null; auto: FlightMoment | null; view: View } {
  if (flightMode(flight) === 'santa') {
    const santa = santaMoment(flight, now)
    return { santa, auto: null, view: santaViewOf(santa, stops, still) }
  }
  const auto = flightMoment(flight, now)
  return { santa: null, auto, view: viewOf(auto, stops, still) }
}

/** The team turns round in this long, as on an automatic leg. */
const TURN_MS = 240
/** A steer this far to the side, in map units, says which way the sleigh flies. */
const FACE_STEP = 1.5

/** Where the steered sleigh is on this screen. */
interface Sleigh {
  /** The last steer, timed on this screen's clock when it arrived here. */
  steer: Steer | null
  /** Where the sleigh was drawn when that steer arrived; null: it is simply at the steer. */
  from: Spot | null
  /** Where it is drawn now. */
  pos: Spot
  /** Which way it is turning to, 1 east or -1 west, and how far it has turned. */
  faceTo: number
  face: number
  /** The clock of the last frame, for the turn. */
  drawn: number
}

/**
 * Which way the steered sleigh of a round faced last. The autopilot's takeover rewrites the flight's start,
 * and the screens that key the overlay by it mount a new one: the team must not flip at that moment.
 */
let facing: { round: number; face: number } | null = null

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/** A wrapped gift on its way down to a child. */
function Gift({ i }: { i: number }) {
  const [box, ribbon] = ([[INK.yellow, INK.pink], [INK.tint, INK.pink], [INK.yellow, INK.blue]] as const)[i % 3]
  return (
    <svg className={`fl-gift g${i}`} viewBox="0 0 60 70" aria-hidden="true" focusable="false">
      <rect x="4" y="24" width="52" height="43" rx="5" fill={box} />
      <rect x="1" y="17" width="58" height="14" rx="4" fill={box} />
      <rect x="4" y="31" width="52" height="4" fill={INK.navy} opacity=".14" />
      <rect x="25" y="17" width="10" height="50" fill={ribbon} />
      <path d="M30 17C20 2 7 6 13 14C17 19 26 18 30 17C34 18 43 19 47 14C53 6 40 2 30 17Z" fill={ribbon} />
    </svg>
  )
}

/** Stars over the oceans, in map units: [x, y, size]. */
const STARS: [number, number, number][] = [[66, 150, 1.5], [150, 372, 1.1], [218, 520, 1.4], [452, 196, 1], [545, 470, 1.3], [476, 352, 0.8], [800, 548, 1], [872, 440, 1.3], [1010, 560, 0.9], [1166, 176, 1.1], [1150, 330, 0.8]]
const FLAKES: [number, number, number][] = [[36, 250, 3.4], [110, 470, 2.6], [300, 420, 3], [410, 270, 2.6], [520, 380, 3.2], [620, 540, 2.6], [790, 400, 3], [930, 500, 2.6], [1080, 250, 2.6], [1170, 470, 3.2]]

const RINGS = ['fl-ring', 'fl-ring fl-ring2']
/** The ring's size on the map's sheet, as a share of its width: the stroke (5 units) is centred on `GLOW_R`. */
const RING_W = `${(((GLOW_R + 2.5) * 2) / MAP_W) * 100}%`

/** What is printed over the land: the night's stars, then tonight's route with the places already visited. */
function RouteArt({ stops, index, legsFrom, start }: { stops: StopInfo[]; index: number; legsFrom: number; start: Spot | null }) {
  return (
    <>
      <g fill={INK.yellow}>
        {STARS.map(([x, y, s]) => <use key={x} href="#sw-starp" transform={`translate(${x} ${y}) scale(${s * 1.5})`} />)}
      </g>
      <g fill={INK.white} opacity=".8">
        {FLAKES.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
      </g>
      <g fill="none" strokeLinecap="round" strokeWidth="4.5" strokeDasharray="0.1 13">
        {/* Only the legs the clock flies: where Santa steers, no line says where the next stop is. */}
        {stops.map((s, i) => i >= legsFrom && (
          <path key={i} d={legPath(i === legsFrom && start ? start : i === 0 ? POLE : stops[i - 1].spot, s.spot)} stroke={i <= index ? INK.yellow : INK.white} opacity={i <= index ? 1 : 0.5} />
        ))}
      </g>
      {stops.map((s, i) => i < index && (
        <g key={i} transform={`translate(${s.spot.x} ${s.spot.y})`}>
          <circle r="9.5" fill={INK.navy} />
          <circle r="6" fill={INK.yellow} />
        </g>
      ))}
    </>
  )
}

/**
 * The one big animation: 3-2-1, then the sleigh flies from the pole over the world map to every stop
 * of the route and lands at home.
 * Full screen and above everything else. Time comes only from `serverNow()`, so every screen shows
 * the same instant and a screen that joins mid-flight lands in the right place.
 *
 * A flight Santa steers is a window on his cockpit: the sleigh is where his finger last was, a stop's card
 * comes up when he drops its gift, and nothing on the map says where the next stop is. If the autopilot
 * takes the flight over, the clock flies the rest from where the sleigh was.
 */
export default function FlightOverlay({ flight, workshop, serverNow, onDone, background }: Props) {
  const t = useT()
  const lang = useLang()
  const still = useReducedMotion()
  const stops = useMemo(() => stopsOf(flight, workshop, t), [flight, workshop, t])
  const spots = useMemo(() => stops.map((s) => s.spot), [stops])
  const root = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(() => momentOf(flight, serverNow(), stops, still).view)
  const { onSteer, getLastSteer } = useContext(SteerContext)
  const sleigh = useRef<Sleigh>({ steer: null, from: null, pos: POLE, faceTo: 1, face: 1, drawn: 0 })

  const live = useRef({ flight, stops, spots, still, serverNow, onDone, view, getLastSteer })
  live.current = { flight, stops, spots, still, serverNow, onDone, view, getLastSteer }
  const doneFor = useRef<string | null>(null)

  // Each steer: the sleigh sets off from where it is drawn towards the new place, nose first.
  useEffect(() => onSteer((s) => {
    const st = sleigh.current
    st.from = st.pos
    st.steer = { x: s.x, y: s.y, at: live.current.serverNow() }
    if (Math.abs(s.x - st.pos.x) > FACE_STEP) st.faceTo = s.x > st.pos.x ? 1 : -1
  }), [onSteer])

  useLayoutEffect(() => {
    // One writer per element: it remembers what it wrote and skips a value that has not changed.
    let writeTo: HTMLElement | null = null
    let write: (name: string, value: string) => void = () => {}
    let raf = 0
    let slow: ReturnType<typeof setInterval> | null = null
    const stop = () => {
      cancelAnimationFrame(raf)
      if (slow !== null) clearInterval(slow)
      slow = null
    }
    /** Draws one instant; false once the flight is over and there is nothing left to draw. */
    const draw = (): boolean => {
      const c = live.current
      const now = c.serverNow()
      const { santa, auto, view: next } = momentOf(c.flight, now, c.stops, c.still)
      if (!sameView(next, c.view)) {
        c.view = next
        setView(next)
      }
      if (next.phase === 'done') {
        if (doneFor.current !== flightKey(c.flight)) {
          doneFor.current = flightKey(c.flight)
          c.onDone?.()
        }
      }
      if (!flightRuns(c.flight, now)) return false
      const el = root.current
      if (el) {
        const st = sleigh.current
        // A screen that joined in the middle of the flight starts from the last steer the server kept; the pilot's
        // phone, after a takeover, from the last one it sent.
        if (st.steer === null) st.steer = c.getLastSteer()
        let pose: FlightPose
        let at: { x: number; y: number; face: number; tilt: number }
        if (santa) {
          pose = santaFlightPose(santa, c.flight, now, c.still)
          st.pos = santaPose({ lastSteer: st.steer, prev: st.from, now, reduced: c.still })
          const turn = c.still || st.drawn === 0 ? 2 : (Math.min(100, Math.max(0, now - st.drawn)) / TURN_MS) * 2
          st.face += Math.max(-turn, Math.min(turn, st.faceTo - st.face))
          if (facing?.round !== c.flight.round || facing.face !== st.faceTo) facing = { round: c.flight.round, face: st.faceTo }
          at = { x: st.pos.x, y: st.pos.y, face: st.face, tilt: 0 }
        } else {
          const m = auto!
          // Taken over from Santa: the first leg starts where the sleigh was, and it rocks on as it did.
          const leg = takeoverLeg(c.flight, st.steer, c.spots)
          const first = leg && { ...leg, face: facing?.round === c.flight.round ? facing.face : undefined }
          pose = flightPose(m, c.flight, c.still)
          if (first && (m.phase === 'stop' || m.phase === 'tail')) pose = cruisePose(pose, m.phase, now, c.still)
          at = flightSpot(m, c.spots, c.still, first)
        }
        st.drawn = now
        if (writeTo !== el) {
          writeTo = el
          write = varWriter((name, value) => el.style.setProperty(name, value))
        }
        // Where the sleigh is on the map's sheet, 0..1 each way; a tall screen keeps it in view.
        write('--mx', (at.x / MAP_W).toFixed(5))
        write('--my', (at.y / MAP_H).toFixed(5))
        write('--face', at.face.toFixed(3))
        write('--alt', pose.alt.toFixed(4))
        write('--bob', pose.bob.toFixed(3))
        write('--rot', (at.tilt + pose.rot * 0.6).toFixed(3))
        write('--gal', pose.gallop.toFixed(3))
        write('--cx', pose.cardX.toFixed(3))
        pose.drops.forEach((d, i) => write(`--d${i}`, d.toFixed(4)))
      }
      return true
    }
    // After the landing nothing is scheduled any more; a new flight starts the loop again.
    const loop = () => {
      if (draw()) raf = requestAnimationFrame(loop)
      else stop()
    }
    // A hidden tab stops animation frames; the interval still moves the phases on and reports the landing.
    slow = setInterval(() => { if (!draw()) stop() }, 250)
    loop()
    return stop
  }, [flight.round, flight.startsAt, flight.endsAt])

  // One tick for each number of the countdown this screen shows.
  const ticking = view.phase === 'countdown' ? view.count : 0
  useEffect(() => {
    if (ticking > 0) playSound('tick')
  }, [ticking])

  if (view.phase === 'done') return null

  const stop = view.card >= 0 ? stops[view.card] ?? null : null
  const total = stops.reduce((sum, s) => sum + s.gifts, 0)
  // Every stop before the card's has its gifts; without a card, every stop before the one the strip marks.
  let aboard = total
  if (view.phase !== 'countdown') aboard = total - stops.slice(0, view.card >= 0 ? view.card : view.index).reduce((sum, s) => sum + s.gifts, 0) - view.dropped
  // A flight Santa steers has no drawn route; one the autopilot took over has it from where the sleigh was.
  const steered = flightMode(flight) === 'santa'
  const taken = steered ? null : takeoverLeg(flight, sleigh.current.steer ?? getLastSteer(), spots)
  // Both lines it goes into are sentences: "Now flying over the Netherlands".
  const country = stop && !stop.home ? countryInSentence(lang, stop.code) : ''

  // What a screen reader hears. The greeting is in the stop's own language and says so, so it is not read
  // out with the workshop's voice.
  let spoken: ReactNode = ''
  if (view.phase === 'countdown') spoken = t('flight.countdown', { n: view.count })
  else if (stop) spoken = stop.home
    ? `${t('flight.home')} ${t('flight.homeLine')}`
    : <>{t('sleigh.stop', { country })}. <span lang={stop.speechLang ?? stop.language}>{stop.greeting}</span></>
  else if (view.phase === 'tail') spoken = t('sleigh.landed')

  // The place the sleigh is at or heading for lights up; after the last stop the landing place stays lit.
  const lit = stop ?? (view.phase === 'tail' ? stops[stops.length - 1] ?? null : null)
  // The card keeps to the half of the map the stop is not in, and to the top when the stop is low in the middle.
  let side = stop && stop.spot.x > MAP_W / 2 ? 'fl-west' : 'fl-east'
  if (stop && stop.spot.y > MAP_H / 2 && Math.abs(stop.spot.x - MAP_W / 2) < MAP_W * 0.1) side += ' fl-high'

  const cls = ['sw-fl', `ph-${view.phase}`, still ? 'still' : ''].filter(Boolean).join(' ')
  return (
    <div ref={root} className={cls} style={{ '--ring-w': RING_W } as CSSProperties}>
      <div className="fl-back" aria-hidden="true">
        <svg className="fl-moon" viewBox="0 0 100 100" focusable="false">
          <circle cx="46" cy="54" r="40" fill={INK.white} />
          <circle cx="60" cy="42" r="34" fill={INK.blue} />
        </svg>
        <div className="fl-map">
          {background ?? (
            <WorldMap highlight={lit ? [lit.spot] : []}>
              <RouteArt stops={stops} index={view.index} legsFrom={steered ? stops.length : taken ? taken.index : 0} start={taken ? taken.from : null} />
            </WorldMap>
          )}
          {/* A ring spreads from the place the sleigh is heading for. Plain boxes over the map, not SVG:
              their transform and opacity run without any layout. */}
          {!background && lit && RINGS.map((cls) => (
            <i key={`${cls} ${Math.round(lit.spot.x)},${Math.round(lit.spot.y)}`} className={cls} style={{ left: `${(lit.spot.x / MAP_W) * 100}%`, top: `${(lit.spot.y / MAP_H) * 100}%` }} />
          ))}
        </div>
      </div>

      <ol className="fl-route" aria-label={t('flight.route')}>
        {stops.map((s, i) => (
          <li key={i} className={i === view.index ? 'fl-now' : i < view.index ? 'fl-past' : undefined}>
            <Flag country={s.code} width={60} />
          </li>
        ))}
      </ol>

      {view.phase === 'countdown' && (
        <div className="fl-count" aria-hidden="true">
          <p>{t('flight.holdOn')}</p>
          <b key={view.count}>{view.count}</b>
        </div>
      )}

      {stop && (
        <article key={view.card} className={`fl-card ${side}${stop.home ? ' fl-home' : ''}`} aria-hidden="true">
          <span className="fl-gifts">
            {Array.from({ length: Math.min(3, stop.gifts) }, (_, i) => <Gift key={i} i={i} />)}
          </span>
          <span className="fl-flag"><Flag country={stop.code} width={240} /></span>
          <div>
            <p className="fl-over">{stop.home ? t('flight.homeLine') : t('sleigh.stop', { country })}</p>
            <h2 lang={stop.language}>{stop.home ? t('flight.home') : stop.greeting}</h2>
            {stop.home ? (
              stop.people.length > 0 && (
                <ul className="fl-folk">
                  {stop.people.map((x, i) => (
                    <li key={i}><Avatar id={x.avatar} size={72} />{x.name}</li>
                  ))}
                </ul>
              )
            ) : (
              stop.names.length > 0 && <p className="fl-names">{listOf(lang, stop.names)}</p>
            )}
          </div>
        </article>
      )}

      {/* Santa's last drop brings the sleigh down under the card of the last stop; "Ho ho ho!" has no room beside it. */}
      {view.phase === 'tail' && !stop && <p className="fl-hoho" aria-hidden="true">{t('santa.hoho')}</p>}

      <div className="fl-team" aria-hidden="true">
        <span className="fl-sl"><SleighArt gifts={Math.max(0, aboard)} capacity={Math.max(1, total)} /></span>
        <i className="fl-reins" />
        <span className="fl-rd"><Reindeer size={120} /></span>
        <span className="fl-rd"><Reindeer size={120} /></span>
      </div>

      <p className="sw-vh" role="status">{spoken}</p>
    </div>
  )
}
