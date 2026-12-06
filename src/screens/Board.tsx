import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sleighCount } from '../../shared/reducer.ts'
import type { AvatarId, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { Flag } from '../art/flags.tsx'
import { Icon } from '../art/icons.tsx'
import { NightSky, SleighArt } from '../art/scene.tsx'
import FlightOverlay from '../components/FlightOverlay.tsx'
import { flightKey } from '../components/flightMoment.ts'
import { senderOf } from '../components/LetterCard.tsx'
import Qr from '../components/Qr.tsx'
import SoundChip from '../components/SoundChip.tsx'
import WorldBar from '../components/WorldBar.tsx'
import Ticket, { activeTickets } from '../components/Ticket.tsx'
import { plateKey } from '../components/thanksHint.ts'
import { hasElf } from '../components/NeedsElf.tsx'
import { closeGaps, seatTickets, ticketForm } from '../components/ticketSlots.ts'
import { useT, type Key } from '../i18n/index.tsx'
import { useWakeLock } from '../useWakeLock.ts'
import '../styles/board.css'
import { capThanks, restMs, swapVisible } from './boardQueue.ts'
import type { RoleScreenProps } from './types.ts'

/** How many tickets fit beside the sleigh. Up to three are roomy; four and five use the short form. */
const TICKETS_MAX = 5
const ROOMY_MAX = 3
const THANKS_MS = 3600
const SWAP_MS = 10_000
/** How long the newest ticket wears its "New" tag. */
const FRESH_MS = 6000
/** With no ticket changing for this long and no flight on, free slots between tickets are closed. */
const IDLE_MS = 25_000
const GLIDE_MS = 700

/** One thank-you that came back from a child after the landing. */
/** `carrots` is set for a family letter, whose child filled a plate; a far-away kid's thank-you is cookies only. */
interface Thanks { id: string; name: string; cookies: number; carrots: number | null; country: string | null; avatar: AvatarId | null }

function thanksFor(letterId: string, w: Workshop, t: (k: Key) => string): Thanks | null {
  const l = w.letters.find((x) => x.id === letterId)
  if (!l) return null
  const from = senderOf(l, w, t)
  if (!from.name) return null
  return {
    id: l.id, name: from.name, cookies: l.thanks?.cookies ?? l.items.length,
    carrots: from.kind === 'person' ? l.thanks?.carrots ?? l.reindeer : null,
    country: from.kind === 'kid' ? from.country : null, avatar: from.kind === 'person' ? from.avatar : null,
  }
}

/** The TV: the North Pole at night, the letters as tickets, the sleigh filling up, and the flight. */
export default function Board({ workshop, send, onFx, serverNow, world }: RoleScreenProps) {
  const t = useT()
  // The TV asks for the lock as soon as it shows: it may have been opened, or reloaded, with no tap at all.
  useWakeLock(true)
  const n = sleighCount(workshop)
  const m = workshop.settings.sleighSize
  const flight = workshop.flight
  const full = n >= m && flight === null
  const total = workshop.letters.length
  const tickets = activeTickets(workshop, TICKETS_MAX)
  // Every ticket keeps its slot, and the short form stays once it is on, so the column does not reshuffle
  // each time a letter comes or goes. Both are pure steps from the last render, safe to repeat.
  const form = useRef(false)
  form.current = ticketForm(form.current, tickets.length, ROOMY_MAX)
  const compact = form.current
  const seats = useRef<(string | null)[]>([])
  seats.current = seatTickets(seats.current, tickets.map((l) => l.id), compact ? TICKETS_MAX : ROOMY_MAX)
  const url = `${location.origin}/w/${workshop.code}`

  // The newest letter is marked for a few seconds, whichever slot it took. Letters already there when the
  // board opens are not news.
  const known = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const allIds = workshop.letters.map((l) => l.id).join(' ')
  const newest = tickets[0]?.id ?? null
  useEffect(() => {
    const first = known.current === null
    const seenIds = known.current ?? (known.current = new Set())
    const isNew = !first && newest !== null && !seenIds.has(newest)
    for (const id of allIds.split(' ')) seenIds.add(id)
    if (isNew) setFresh(newest)
  }, [allIds, newest])
  useEffect(() => {
    if (fresh === null) return
    const timer = setTimeout(() => setFresh(null), FRESH_MS)
    return () => clearTimeout(timer)
  }, [fresh])

  // A free slot between tickets is closed only when the board has been still for a while and no sleigh is up:
  // one slow glide, never while the children are packing or a letter has just come.
  const list = useRef<HTMLUListElement>(null)
  const glideFrom = useRef<Map<string, { top: number; rot: string }> | null>(null)
  const [, redraw] = useState(0)
  const activity = tickets.map((l) => `${l.id}:${l.status}:${l.items.filter((i) => i.packed).length}`).join(' ')
  const inFlight = flight !== null
  useEffect(() => {
    if (inFlight) return
    const timer = setTimeout(() => {
      const closed = closeGaps(seats.current)
      if (closed.every((id, i) => id === seats.current[i])) return
      const from = new Map<string, { top: number; rot: string }>()
      list.current?.querySelectorAll<HTMLElement>('[data-ticket]').forEach((el) => {
        from.set(el.dataset.ticket ?? '', { top: el.offsetTop, rot: getComputedStyle(el).getPropertyValue('--rot').trim() })
      })
      glideFrom.current = from
      seats.current = closed
      redraw((x) => x + 1)
    }, IDLE_MS)
    return () => clearTimeout(timer)
  }, [activity, inFlight])
  useLayoutEffect(() => {
    const from = glideFrom.current
    if (!from) return
    glideFrom.current = null
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
    list.current?.querySelectorAll<HTMLElement>('[data-ticket]').forEach((el) => {
      const was = from.get(el.dataset.ticket ?? '')
      const dy = was ? was.top - el.offsetTop : 0
      if (!was || dy === 0) return
      const rot = getComputedStyle(el).getPropertyValue('--rot').trim()
      el.animate(
        [{ transform: `translateY(${dy}px) rotate(${was.rot})` }, { transform: `translateY(0) rotate(${rot})` }],
        { duration: GLIDE_MS, easing: 'cubic-bezier(.45, 0, .25, 1)' },
      )
    })
  })

  // A gift that has just been loaded makes the sleigh dip and bounce once.
  const [loads, setLoads] = useState(0)
  const seen = useRef(n)
  useEffect(() => {
    if (n > seen.current) setLoads((x) => x + 1)
    seen.current = n
  }, [n])

  // After the landing: the children's thank-yous one by one, and a nudge to swap roles.
  const live = useRef(workshop)
  live.current = workshop
  const [thanks, setThanks] = useState<Thanks[]>([])
  /** Whether a bubble is on the screen right now, for the fx handler. */
  const showing = useRef(false)
  // Counts the landings: each one shows the nudge afresh.
  const [swap, setSwap] = useState(0)
  useEffect(() => {
    return onFx((list) => {
      const fresh: Thanks[] = []
      for (const fx of list) {
        if (fx.kind === 'landed') {
          setSwap((x) => Math.abs(x) + 1)
        } else if (fx.kind === 'thanked' && fx.letterId) {
          const one = thanksFor(fx.letterId, live.current, t)
          if (one) fresh.push(one)
        }
      }
      // A busy evening: only the newest few wait their turn, the one being said may finish.
      if (fresh.length > 0) setThanks((q) => capThanks([...q, ...fresh.filter((f) => !q.some((x) => x.id === f.id))], showing.current))
    })
  }, [onFx, t])
  // Both clocks start only once the board is back in view (the state's `flight: null` can trail the fx),
  // and each timer belongs to what it hides, so a re-subscription never strands it.
  const landed = flight === null
  // "Swap roles!" stands where "Take off!" does. A sleigh that is full again right after the landing covers
  // it, so its ten seconds run only while it can be seen.
  const swapOn = swapVisible(swap, landed, full)
  useEffect(() => {
    if (!swapOn) return
    // A negative count is a landing whose nudge has been shown.
    const timer = setTimeout(() => setSwap((x) => -Math.abs(x)), SWAP_MS)
    return () => clearTimeout(timer)
  }, [swapOn, swap])
  // A bubble takes the corner of the full-sleigh call and of the elf banner. While either of them has something
  // to say, the board shows one bubble and then rests, so they are never hidden for longer than one bubble.
  const banner = full || !hasElf(workshop)
  const bannerNow = useRef(banner)
  bannerNow.current = banner
  const [rest, setRest] = useState(false)
  const bubble = thanks[0] ?? null
  const bubbleId = landed && !rest ? bubble?.id ?? null : null
  showing.current = bubbleId !== null
  const waiting = useRef(0)
  waiting.current = thanks.length
  useEffect(() => {
    if (bubbleId === null) return
    const timer = setTimeout(() => {
      setThanks((q) => q.slice(1))
      if (restMs(bannerNow.current, waiting.current - 1) > 0) setRest(true)
    }, THANKS_MS)
    return () => clearTimeout(timer)
  }, [bubbleId])
  // With a pile of thank-yous waiting the rest is skipped, also one that has already begun.
  const restFor = restMs(banner, thanks.length)
  useEffect(() => {
    if (!rest) return
    const timer = setTimeout(() => setRest(false), restFor)
    return () => clearTimeout(timer)
  }, [rest, restFor])

  // The overlay hides itself by the server clock; the state's `flight: null` may arrive a beat later.
  // Flights are told apart by their key, not the round: "New game" starts the rounds over.
  const [flown, setFlown] = useState<string | null>(null)
  const flying = flight ? flightKey(flight) : null

  return (
    <div className={full ? 'sw-board full' : 'sw-board'}>
      <div className="bg"><NightSky titled /></div>

      <header className="head">
        <h1>{t('board.title')}</h1>
        <p>{total === 0 ? t('board.waiting') : total === 1 ? t('board.lettersOne') : t('board.letters', { n: total })}</p>
      </header>

      {full && (
        <p className="shout" role="status">
          <span>{t('sleigh.fullNews')}</span>
          {' '}
          <strong>{t('sleigh.fullCall')}</strong>
        </p>
      )}

      <div className="sled">
        <span key={loads} className={loads > 0 ? 'dip' : undefined}>
          <SleighArt gifts={n} capacity={m} />
        </span>
      </div>
      <p className="count">{t('sleigh.count', { n, m })}</p>

      <div className="spot">
        {full ? (
          <button type="button" className="go" onClick={() => send({ type: 'takeOff' })}>
            <Icon name="sleigh" size={40} />
            {t('sleigh.takeoff')}
          </button>
        ) : swapOn ? (
          <p className="swap" role="status">
            <Icon name="swap" size={34} />
            {t('board.swap')}
          </p>
        ) : null}
      </div>

      <div className="thanks" aria-live="polite">
        {bubble && bubbleId !== null && (
          <p key={bubble.id} className="thx">
            <span className="who">
              {bubble.avatar ? <Avatar id={bubble.avatar} size={96} /> : <Flag country={bubble.country ?? 'home'} width={96} />}
            </span>
            {bubble.carrots === null ? (
              <b>{bubble.cookies === 1 ? t('santa.cookiesLeftOne', { name: bubble.name }) : t('santa.cookiesLeft', { name: bubble.name, n: bubble.cookies })}</b>
            ) : (
              <b>{t(plateKey('santa.plateLeft', bubble.cookies, bubble.carrots), { name: bubble.name, n: bubble.cookies, m: bubble.carrots })}</b>
            )}
            <span className={bubble.carrots === null ? 'cookies' : 'cookies plate'} aria-hidden="true">
              {Array.from({ length: bubble.cookies }, (_, i) => <Icon key={i} name="cookie" size={30} />)}
              {bubble.carrots !== null && Array.from({ length: bubble.carrots }, (_, i) => <Icon key={`k${i}`} name="carrot" size={30} />)}
            </span>
          </p>
        )}
      </div>

      <aside className="side">
        <div className="join">
          <p>
            <span>{t('join.code')}</span>
            <b className="sw-code">{workshop.code}</b>
            <small>{t('join.scan')}</small>
          </p>
          <div className="qr"><Qr url={url} label={t('join.scan')} /></div>
        </div>
        {tickets.length > 0 ? (
          <ul ref={list} className={`tix${compact ? ' compact' : ''}`} aria-label={t('board.tickets')}>
            {seats.current.map((id, slot) => {
              const l = id === null ? undefined : tickets.find((x) => x.id === id)
              return l && <Ticket key={l.id} letter={l} workshop={workshop} compact={compact} slot={slot} fresh={l.id === fresh} />
            })}
          </ul>
        ) : (
          <p className="tix-empty">
            <Icon name="mail" size={40} />
            {t('board.empty')}
          </p>
        )}
      </aside>

      <div className="world"><WorldBar world={world} clock={serverNow} /></div>
      <SoundChip />

      {flight && flying !== null && flown !== flying && (
        <FlightOverlay key={flying} flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setFlown(flying)} />
      )}
    </div>
  )
}
