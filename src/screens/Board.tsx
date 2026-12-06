import { useEffect, useRef, useState } from 'react'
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
import WorldBar from '../components/WorldBar.tsx'
import Ticket, { activeTickets } from '../components/Ticket.tsx'
import { plateKey } from '../components/thanksHint.ts'
import { seatTickets, ticketForm } from '../components/ticketSlots.ts'
import { useT } from '../i18n/index.tsx'
import { useWakeLock } from '../useWakeLock.ts'
import '../styles/board.css'
import type { RoleScreenProps } from './types.ts'

/** How many tickets fit beside the sleigh. Up to three are roomy; four and five use the short form. */
const TICKETS_MAX = 5
const ROOMY_MAX = 3
const THANKS_MS = 3600
const SWAP_MS = 10_000

/** One thank-you that came back from a child after the landing. */
/** `carrots` is set for a family letter, whose child filled a plate; a far-away kid's thank-you is cookies only. */
interface Thanks { id: string; name: string; cookies: number; carrots: number | null; country: string | null; avatar: AvatarId | null }

function thanksFor(letterId: string, w: Workshop): Thanks | null {
  const l = w.letters.find((x) => x.id === letterId)
  if (!l) return null
  const from = senderOf(l, w)
  if (!from.name) return null
  return {
    id: l.id, name: from.name, cookies: l.thanks?.cookies ?? l.items.length,
    carrots: from.kind === 'person' ? l.thanks?.carrots ?? l.reindeer : null,
    country: from.kind === 'kid' ? from.country : null, avatar: from.kind === 'person' ? from.avatar : null,
  }
}

/** "The sleigh is full! Everyone shout: Ho ho ho!" reads as two lines on the TV: the news, then the call. */
function shoutLines(s: string): [string, string | null] {
  const cut = s.indexOf('! ')
  return cut < 0 ? [s, null] : [s.slice(0, cut + 1), s.slice(cut + 2)]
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
  // Counts the landings: each one shows the nudge afresh.
  const [swap, setSwap] = useState(0)
  useEffect(() => {
    return onFx((list) => {
      const fresh: Thanks[] = []
      for (const fx of list) {
        if (fx.kind === 'landed') {
          setSwap((x) => Math.abs(x) + 1)
        } else if (fx.kind === 'thanked' && fx.letterId) {
          const one = thanksFor(fx.letterId, live.current)
          if (one) fresh.push(one)
        }
      }
      if (fresh.length > 0) setThanks((q) => [...q, ...fresh.filter((f) => !q.some((x) => x.id === f.id))])
    })
  }, [onFx])
  // Both clocks start only once the board is back in view (the state's `flight: null` can trail the fx),
  // and each timer belongs to what it hides, so a re-subscription never strands it.
  const landed = flight === null
  const swapOn = swap > 0 && landed
  useEffect(() => {
    if (!swapOn) return
    // A negative count is a landing whose nudge has been shown.
    const timer = setTimeout(() => setSwap((x) => -Math.abs(x)), SWAP_MS)
    return () => clearTimeout(timer)
  }, [swapOn, swap])
  const bubble = thanks[0] ?? null
  const bubbleId = landed ? bubble?.id ?? null : null
  useEffect(() => {
    if (bubbleId === null) return
    const timer = setTimeout(() => setThanks((q) => q.slice(1)), THANKS_MS)
    return () => clearTimeout(timer)
  }, [bubbleId])

  // The overlay hides itself by the server clock; the state's `flight: null` may arrive a beat later.
  // Flights are told apart by their key, not the round: "New game" starts the rounds over.
  const [flown, setFlown] = useState<string | null>(null)
  const flying = flight ? flightKey(flight) : null
  const [shoutA, shoutB] = shoutLines(t('sleigh.full'))

  return (
    <div className={full ? 'sw-board full' : 'sw-board'}>
      <div className="bg"><NightSky /></div>

      <header className="head">
        <h1>{t('board.title')}</h1>
        <p>{total === 0 ? t('board.waiting') : total === 1 ? t('board.lettersOne') : t('board.letters', { n: total })}</p>
      </header>

      {full && (
        <p className="shout" role="status">
          <span>{shoutA}</span>
          {shoutB && <strong>{shoutB}</strong>}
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
        {bubble && landed && (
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
          <ul className={`tix${compact ? ' compact' : ''}`} aria-label={t('board.tickets')}>
            {seats.current.map((id, slot) => {
              const l = id === null ? undefined : tickets.find((x) => x.id === id)
              return l && <Ticket key={l.id} letter={l} workshop={workshop} compact={compact} slot={slot} />
            })}
          </ul>
        ) : (
          <p className="tix-empty">
            <Icon name="mail" size={40} />
            {t('board.empty')}
          </p>
        )}
      </aside>

      <div className="world"><WorldBar world={world} now={serverNow()} /></div>

      {flight && flying !== null && flown !== flying && (
        <FlightOverlay key={flying} flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setFlown(flying)} />
      )}
    </div>
  )
}
