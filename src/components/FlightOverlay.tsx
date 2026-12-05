import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { KIDS } from '../../shared/kids.ts'
import type { AvatarId, Flight, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { INK } from '../art/defs.tsx'
import { Flag } from '../art/flags.tsx'
import { Reindeer, SleighArt } from '../art/scene.tsx'
import { playSound } from '../audio/sfx.ts'
import { useT } from '../i18n/index.tsx'
import '../styles/flight.css'
import { flightMoment, flightPose, flightRuns, giftsDropped, type FlightMoment } from './flightMoment.ts'
import { countryName } from './LetterCard.tsx'

interface Props {
  flight: Flight
  workshop: Workshop
  /** The server-synced clock: every screen draws the same instant. */
  serverNow: () => number
  /** Called once, when the clock passes `flight.endsAt`. */
  onDone?: () => void
  /** Drawn under the sleigh and the stop cards in place of the night scenery (the world map goes here). */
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
}

function stopsOf(flight: Flight, w: Workshop): StopInfo[] {
  const loaded = w.letters.filter((l) => l.round === flight.round)
  return flight.stops.map((code) => {
    if (code === 'home') {
      const people: StopInfo['people'] = []
      let gifts = 0
      for (const l of loaded) {
        if (l.from.kind !== 'person') continue
        gifts += 1
        const id = l.from.personId
        const person = w.people.find((x) => x.id === id)
        if (person && !people.some((x) => x.name === person.name && x.avatar === person.avatar)) people.push({ name: person.name, avatar: person.avatar })
      }
      return { code, home: true, greeting: '', language: undefined, names: people.map((x) => x.name), people, gifts: Math.max(1, gifts) }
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
      names: [...new Set(kids.map((k) => k.name))], people: [], gifts: Math.max(1, kids.length),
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

/** What React has to draw; everything that glides is written straight to CSS variables instead. */
interface View { phase: FlightMoment['phase']; index: number; count: number; dropped: number }

function viewOf(m: FlightMoment, stops: StopInfo[], still: boolean): View {
  if (m.phase === 'countdown') return { phase: m.phase, index: -1, count: m.count, dropped: 0 }
  if (m.phase === 'stop') {
    const gifts = stops[m.index]?.gifts ?? 0
    return { phase: m.phase, index: m.index, count: 0, dropped: still ? gifts : giftsDropped(m.p, gifts, m.index) }
  }
  return { phase: m.phase, index: stops.length, count: 0, dropped: 0 }
}

const sameView = (a: View, b: View) => a.phase === b.phase && a.index === b.index && a.count === b.count && a.dropped === b.dropped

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

const TILES = [0, 1, 2]
const STARS: [number, number, number][] = [[120, 90, 1.5], [430, 250, 1], [700, 70, 1.2], [960, 330, 0.9], [1210, 140, 1.4], [1470, 290, 1], [300, 420, 0.8], [1090, 470, 0.8]]
const FLAKES: [number, number, number][] = [[60, 300, 5], [250, 170, 4], [540, 420, 5], [620, 190, 4], [850, 220, 5], [1040, 110, 4], [1330, 380, 5], [1400, 60, 4], [1560, 200, 4], [180, 520, 4], [780, 520, 5], [1250, 540, 4]]

/** The night the sleigh flies through: stars, far hills with firs and the snow, each sliding at its own pace. */
function Scenery() {
  return (
    <>
      <svg className="fl-moon" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <circle cx="46" cy="54" r="40" fill={INK.white} />
        <circle cx="60" cy="42" r="34" fill={INK.blue} />
      </svg>
      <div className="fl-strip fl-sky" aria-hidden="true">
        {TILES.map((k) => (
          <svg key={k} viewBox="0 0 1600 600" focusable="false">
            <g fill={INK.yellow}>
              {STARS.map(([x, y, s]) => <use key={x} href="#sw-starp" transform={`translate(${x} ${y}) scale(${s * 2})`} />)}
            </g>
            <g fill={INK.white}>
              {FLAKES.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
            </g>
          </svg>
        ))}
      </div>
      <div className="fl-strip fl-hills" aria-hidden="true">
        {TILES.map((k) => (
          <svg key={k} viewBox="0 0 1600 300" focusable="false">
            <path d="M0 150Q200 40 400 150T800 150T1200 150T1600 150V300H0Z" fill={INK.navy} opacity=".2" />
            <g fill={INK.green}>
              <use href="#sw-treep" transform="translate(150 118) scale(1.7)" />
              <use href="#sw-treep" transform="translate(232 128) scale(1.1)" />
              <use href="#sw-treep" transform="translate(905 132) scale(1.5)" />
              <use href="#sw-treep" transform="translate(1120 124) scale(1.2)" />
              <use href="#sw-treep" transform="translate(1068 138) scale(.8)" />
            </g>
          </svg>
        ))}
      </div>
      <div className="fl-strip fl-snow" aria-hidden="true">
        {TILES.map((k) => (
          <svg key={k} viewBox="0 0 1600 220" focusable="false">
            <path d="M0 70Q200 24 400 70T800 70T1200 70T1600 70V220H0Z" fill={INK.paper} />
            <path d="M0 150Q200 118 400 150T800 150T1200 150T1600 150V220H0Z" fill="url(#sw-htW)" opacity=".16" />
          </svg>
        ))}
      </div>
    </>
  )
}

/**
 * The one big animation: 3-2-1, then the sleigh flies past every stop of the route and lands.
 * Full screen and above everything else. Time comes only from `serverNow()`, so every screen shows
 * the same instant and a screen that joins mid-flight lands in the right place.
 */
export default function FlightOverlay({ flight, workshop, serverNow, onDone, background }: Props) {
  const t = useT()
  const lang = workshop.settings.lang
  const still = useReducedMotion()
  const stops = useMemo(() => stopsOf(flight, workshop), [flight, workshop])
  const root = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(() => viewOf(flightMoment(flight, serverNow()), stops, still))

  const live = useRef({ flight, stops, still, serverNow, onDone, view })
  live.current = { flight, stops, still, serverNow, onDone, view }
  const doneFor = useRef<number | null>(null)

  useLayoutEffect(() => {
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
      const m = flightMoment(c.flight, now)
      const next = viewOf(m, c.stops, c.still)
      if (!sameView(next, c.view)) {
        c.view = next
        setView(next)
      }
      if (m.phase === 'done') {
        if (doneFor.current !== c.flight.round) {
          doneFor.current = c.flight.round
          c.onDone?.()
        }
      }
      if (!flightRuns(c.flight, now)) return false
      const el = root.current
      if (el) {
        const pose = flightPose(m, c.flight, c.still)
        const s = el.style
        s.setProperty('--alt', pose.alt.toFixed(4))
        s.setProperty('--bob', pose.bob.toFixed(3))
        s.setProperty('--rot', pose.rot.toFixed(3))
        s.setProperty('--gal', pose.gallop.toFixed(3))
        s.setProperty('--cx', pose.cardX.toFixed(3))
        pose.drops.forEach((d, i) => s.setProperty(`--d${i}`, d.toFixed(4)))
        // The strips repeat every 160vh; nearer things pass faster.
        s.setProperty('--sky', ((pose.travelled * 0.006) % 160).toFixed(3))
        s.setProperty('--hills', ((pose.travelled * 0.024) % 160).toFixed(3))
        s.setProperty('--snow', ((pose.travelled * 0.07) % 160).toFixed(3))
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

  const stop = view.phase === 'stop' ? stops[view.index] ?? null : null
  const total = stops.reduce((sum, s) => sum + s.gifts, 0)
  let aboard = total
  if (view.phase === 'tail') aboard = 0
  else if (view.phase === 'stop') aboard = total - stops.slice(0, view.index).reduce((sum, s) => sum + s.gifts, 0) - view.dropped
  const country = stop && !stop.home ? countryName(lang, stop.code) : ''

  let spoken = ''
  if (view.phase === 'countdown') spoken = t('flight.countdown', { n: view.count })
  else if (view.phase === 'tail') spoken = t('sleigh.landed')
  else if (stop) spoken = stop.home ? `${t('flight.home')} ${t('flight.homeLine')}` : `${t('sleigh.stop', { country })}. ${stop.greeting}`

  const cls = ['sw-fl', `ph-${view.phase}`, still ? 'still' : '', background ? 'custom' : ''].filter(Boolean).join(' ')
  return (
    <div ref={root} className={cls}>
      <div className="fl-back">{background ?? <Scenery />}</div>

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
        <article key={view.index} className={stop.home ? 'fl-card fl-home' : 'fl-card'} aria-hidden="true">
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

      {view.phase === 'tail' && <p className="fl-hoho" aria-hidden="true">{t('santa.hoho')}</p>}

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
