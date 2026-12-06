import { useEffect, useRef, useState } from 'react'
import { flightMode } from '../../shared/pilot.ts'
import { activeElf, sleighCount } from '../../shared/reducer.ts'
import type { Letter, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { INK } from '../art/defs.tsx'
import { Icon } from '../art/icons.tsx'
import { Reindeer, SleighArt } from '../art/scene.tsx'
import { playSound } from '../audio/sfx.ts'
import Button from '../components/Button.tsx'
import { senderOf } from '../components/LetterCard.tsx'
import LocalFlight from '../components/LocalFlight.tsx'
import { pilotedRound, readLevel, writeLevel, type PilotLevel } from '../components/pilotTarget.ts'
import SantaCockpit, { noteAutoFlight, RetakeButton } from '../components/SantaCockpit.tsx'
import SleighStrip from '../components/SleighStrip.tsx'
import { deviceStorage } from '../device.ts'
import { useT } from '../i18n/index.tsx'
import { personName } from '../i18n/personName.ts'
import '../styles/santa.css'
import { useLocalFlight, watchedRound } from '../useLocalFlight.ts'
import { usePending } from './pending.ts'
import { deliverLine, deliveries, deliveryList, family } from './santaList.ts'
import type { RoleScreenProps } from './types.ts'

export { deliveries }

/** The gifts this phone has handed over: their thank-yous come back to it. Kept for as long as the page lives. */
const gave = new Set<string>()
/** How long the plate a child left stays on Santa's phone. */
const PLATE_MS = 4000

/** One gift to carry: who it is for, how many toys are inside, and the button for when it is in their hands. */
function Delivery({ letter, workshop, send }: { letter: Letter; workshop: Workshop; send: RoleScreenProps['send'] }) {
  const t = useT()
  const to = senderOf(letter, workshop, t)
  const n = letter.items.length
  // Handed over: the tag stays where it is, stamped, until the whole sleigh box is empty.
  const done = letter.status !== 'flown'
  // One tap hands it over. If the letter is still waiting a few seconds later, the tap was lost on the way
  // and the button can be pressed again.
  const { state, begin } = usePending(done)
  return (
    <li className={done ? 'sw-tag given' : 'sw-tag'}>
      {done && <i className="sw-stampdot green"><Icon name="check" size={22} /></i>}
      {to.kind === 'person' && to.avatar && <span className="av"><Avatar id={to.avatar} size={64} /></span>}
      <div className="who">
        <h2>{deliverLine(letter, workshop, t)}</h2>
        <p><Icon name="box" size={22} />{n === 1 ? t('santa.toysOne') : t('santa.toys', { n })}</p>
      </div>
      <Button
        ink="green" icon="check" wide disabled={state === 'waiting' || done}
        onClick={() => {
          if (!begin()) return
          gave.add(letter.id)
          send({ type: 'deliver', letterId: letter.id })
        }}
      >
        {t('santa.delivered')}
      </Button>
    </li>
  )
}

/** The big shout. It only makes noise on this phone: the child carrying the gifts is the one who shouts. */
function HoHoHo() {
  const t = useT()
  const ref = useRef<HTMLButtonElement>(null)
  const shout = () => {
    playSound('hohoho')
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
    ref.current?.querySelector('span')?.animate(
      [
        { transform: 'scale(1) rotate(0)' },
        { transform: 'scale(1.16) rotate(-4deg)' },
        { transform: 'scale(.97) rotate(3deg)' },
        { transform: 'scale(1.08) rotate(-2deg)' },
        { transform: 'scale(1) rotate(0)' },
      ],
      { duration: 620, easing: 'ease-out' },
    )
  }
  return (
    <button ref={ref} type="button" className="sw-btn red wide sw-hoho" onClick={shout}>
      <span>{t('santa.hoho')}</span>
    </button>
  )
}

const LEVELS: PilotLevel[] = ['easy', 'hard']

/** What a level means, as a picture: on Easy the place glows on the map; on Harder there is a flag, and where it is must be found. */
function LevelPic({ level }: { level: PilotLevel }) {
  return (
    <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true" focusable="false">
      {level === 'easy' ? (
        <>
          <g fill={INK.white} stroke={INK.navy} strokeWidth="1.2">
            {[5, 13, 21, 29].flatMap((x) => [5, 13, 21, 29].map((y) => <circle key={`${x} ${y}`} cx={x} cy={y} r="2.6" />))}
          </g>
          <circle cx="17" cy="17" r="9.5" fill={INK.navy} />
          <circle cx="17" cy="17" r="6.5" fill={INK.pink} />
          <circle cx="17" cy="17" r="2.4" fill={INK.white} />
        </>
      ) : (
        <>
          <path d="M7 4V31" fill="none" stroke={INK.navy} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M8.5 5H30L26.5 13L30 21H8.5Z" fill={INK.white} stroke={INK.navy} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M15.6 10.6C15.6 7.4 21.6 7.4 21.6 10.6C21.6 12.6 18.6 12.6 18.6 14.8" fill="none" stroke={INK.red} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="18.6" cy="18" r="1.6" fill={INK.red} />
        </>
      )}
    </svg>
  )
}

/**
 * How much help the child gets when steering the sleigh, under the line that says Santa flies it.
 * Chosen before the flight and kept on this phone.
 */
function LevelPicker({ level, onPick }: { level: PilotLevel; onPick: (l: PilotLevel) => void }) {
  const t = useT()
  return (
    <div className="fly">
      <p>{t('pilot.youFly')}</p>
      <div className="level" role="group" aria-label={t('pilot.level')}>
        {LEVELS.map((l) => (
          <button key={l} type="button" className={l === level ? 'on' : undefined} aria-pressed={l === level} onClick={() => onPick(l)}>
            <LevelPic level={l} />
            {t(l === 'easy' ? 'pilot.easy' : 'pilot.hard')}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The plate a child left for the gift this Santa carried over: who, how many cookies, and the carrots for the reindeer. */
function Plate({ letter, workshop }: { letter: Letter; workshop: Workshop }) {
  const t = useT()
  const plate = letter.thanks
  const from = letter.from
  const person = from.kind === 'person' ? workshop.people.find((p) => p.id === from.personId) : undefined
  if (!plate || !person) return null
  const cookies = plate.cookies === 1 ? t('santa.thanksCookiesOne') : t('santa.thanksCookies', { n: plate.cookies })
  const carrots = plate.carrots === 1 ? t('santa.thanksCarrotsOne') : t('santa.thanksCarrots', { n: plate.carrots })
  return (
    <aside className="thanked" role="status">
      <span className="deer" aria-hidden="true"><Reindeer size={76} /></span>
      <div>
        <p>{t('santa.thanksCard', { name: personName(person, t), cookies, carrots })}</p>
        <span className="food" aria-hidden="true">
          {Array.from({ length: Math.min(plate.cookies, 3) }, (_, i) => <i key={`c${i}`} className="cookie"><Icon name="cookie" size={26} /></i>)}
          {Array.from({ length: Math.min(plate.carrots, 3) }, (_, i) => <i key={`r${i}`} className="carrot"><Icon name="carrot" size={26} /></i>)}
        </span>
      </div>
    </aside>
  )
}

/**
 * The phone in Santa's hand: send the sleigh off, steer it over the map to every stop,
 * then carry each landed gift to the person it is for.
 */
export default function Santa({ workshop, deviceId, send, steer, onFx, serverNow }: RoleScreenProps) {
  const t = useT()
  const [level, setLevel] = useState<PilotLevel>(() => readLevel(deviceStorage()))
  const pickLevel = (l: PilotLevel) => {
    writeLevel(deviceStorage(), l)
    setLevel(l)
  }
  // The round this phone steers. It is remembered after the autopilot has taken the flight over, until the landing.
  const [piloted, setPiloted] = useState<number | null>(null)
  const pilots = pilotedRound(piloted, workshop.flight, deviceId)
  if (pilots !== piloted) setPiloted(pilots)
  // The round another santa steers: this phone watches it live like the TV, through the takeover to the landing.
  const [watched, setWatched] = useState<number | null>(null)
  const watches = watchedRound(watched, workshop.flight, deviceId)
  if (watches !== watched) setWatched(watches)
  // The flight this phone plays itself, full screen (no TV in the room); `LocalFlight` below asks the same.
  const local = useLocalFlight(workshop, deviceId, serverNow)
  noteAutoFlight(workshop.flight)
  // The thank-yous for gifts this phone handed over, one plate at a time.
  const [plates, setPlates] = useState<string[]>([])
  useEffect(() => onFx((list) => {
    const fresh = list.flatMap((fx) => (fx.kind === 'thanked' && fx.letterId && gave.has(fx.letterId) ? [fx.letterId] : []))
    if (fresh.length > 0) setPlates((q) => [...q, ...fresh.filter((id) => !q.includes(id))])
  }), [onFx])
  const plateId = plates[0]
  useEffect(() => {
    if (plateId === undefined) return
    const timer = setTimeout(() => setPlates((q) => q.filter((id) => id !== plateId)), PLATE_MS)
    return () => clearTimeout(timer)
  }, [plateId])
  const plateLetter = plateId === undefined ? undefined : workshop.letters.find((l) => l.id === plateId)
  const todo = deliveryList(workshop)
  const loaded = sleighCount(workshop)
  const flight = workshop.flight
  const flying = flight !== null
  const handedOver = workshop.letters.some((l) => family(l) && (l.status === 'delivered' || l.status === 'thanked'))
  const noElf = !workshop.devices.some((d) => activeElf(workshop, d.id))
  // An automatic flight shown full screen on this phone gets the button that gives the reins back laid over it;
  // one that plays on the TV gets it here, in Santa's own screen.
  const overFlight = pilots === null && flight !== null && (local || watches !== null)
  const retake = flight !== null && flightMode(flight) === 'auto' && pilots === null && !overFlight
    ? <RetakeButton workshop={workshop} deviceId={deviceId} send={send} serverNow={serverNow} />
    : null

  let body
  if (todo.length > 0) {
    body = (
      <>
        <h1 className="sw-vh">{t('santa.list')}</h1>
        <ul className="list">
          {todo.map((l) => <Delivery key={l.id} letter={l} workshop={workshop} send={send} />)}
        </ul>
        {/* "Take off!" can be pressed again while gifts wait to be carried: the level is there to choose as soon as
            the sleigh has something to fly with. An empty sleigh leaves the room to the gifts. */}
        {!flying && loaded > 0 && <LevelPicker level={level} onPick={pickLevel} />}
        {retake}
      </>
    )
  } else if (!flying && loaded === 0 && handedOver) {
    body = (
      <div className="done" role="status">
        <span className="deer"><Reindeer size={148} /><i className="sw-stampdot green"><Icon name="check" size={26} /></i></span>
        <h1>{t('santa.allDone')}</h1>
        <p>{t('santa.allDoneHint')}</p>
      </div>
    )
  } else {
    const inAir = flight ? workshop.letters.filter((l) => l.round === flight.round).length : 0
    body = (
      <div className={flying ? 'hero flying' : 'hero'}>
        <i className="s a" /><i className="s b" /><i className="s c" /><i className="s d" /><i className="s e" />
        <h1 role="status">{flying ? t('sleigh.flying') : loaded > 0 ? t('santa.ready') : noElf ? t('santa.noElf') : t('santa.loading')}</h1>
        {!flying && <LevelPicker level={level} onPick={pickLevel} />}
        {retake}
        <span className="big">
          <SleighArt gifts={flying ? inAir : loaded} capacity={flying ? Math.max(inAir, 1) : workshop.settings.sleighSize} />
        </span>
      </div>
    )
  }

  return (
    <div className="sw-santa">
      {body}
      {plateLetter && <Plate key={plateLetter.id} letter={plateLetter} workshop={workshop} />}
      <div className="dock">
        <HoHoHo />
        <SleighStrip workshop={workshop} role="santa" send={send} serverNow={serverNow} />
      </div>
      {pilots !== null
        ? <SantaCockpit workshop={workshop} deviceId={deviceId} send={send} steer={steer} serverNow={serverNow} level={level} />
        : (
          <>
            <LocalFlight workshop={workshop} deviceId={deviceId} serverNow={serverNow} watch={watches !== null} />
            {overFlight && <RetakeButton workshop={workshop} deviceId={deviceId} send={send} serverNow={serverNow} className="over" />}
          </>
        )}
    </div>
  )
}
