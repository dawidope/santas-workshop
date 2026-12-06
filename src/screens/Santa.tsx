import { useRef, useState } from 'react'
import { sleighCount } from '../../shared/reducer.ts'
import type { Letter, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { Icon } from '../art/icons.tsx'
import { Reindeer, SleighArt } from '../art/scene.tsx'
import { playSound } from '../audio/sfx.ts'
import Button from '../components/Button.tsx'
import { senderOf } from '../components/LetterCard.tsx'
import LocalFlight from '../components/LocalFlight.tsx'
import { pilotedRound, readLevel, writeLevel, type PilotLevel } from '../components/pilotTarget.ts'
import SantaCockpit from '../components/SantaCockpit.tsx'
import SleighStrip from '../components/SleighStrip.tsx'
import { deviceStorage } from '../device.ts'
import { useT } from '../i18n/index.tsx'
import '../styles/santa.css'
import { watchedRound } from '../useLocalFlight.ts'
import { usePending } from './pending.ts'
import { deliveries, deliveryList, family } from './santaList.ts'
import type { RoleScreenProps } from './types.ts'

export { deliveries }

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
        <h2>{t('santa.deliver', { name: to.name })}</h2>
        <p><Icon name="box" size={22} />{n === 1 ? t('santa.toysOne') : t('santa.toys', { n })}</p>
      </div>
      <Button
        ink="green" icon="check" wide disabled={state === 'waiting' || done}
        onClick={() => { if (begin()) send({ type: 'deliver', letterId: letter.id }) }}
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

/** How much help the child gets when steering the sleigh. Chosen before the flight and kept on this phone. */
function LevelPicker({ level, onPick }: { level: PilotLevel; onPick: (l: PilotLevel) => void }) {
  const t = useT()
  return (
    <div className="level" role="group" aria-label={t('pilot.level')}>
      {LEVELS.map((l) => (
        <button key={l} type="button" className={l === level ? 'on' : undefined} aria-pressed={l === level} onClick={() => onPick(l)}>
          {l === level && <Icon name="check" size={22} />}
          {t(l === 'easy' ? 'pilot.easy' : 'pilot.hard')}
        </button>
      ))}
    </div>
  )
}

/**
 * The phone in Santa's hand: send the sleigh off, steer it over the map to every stop,
 * then carry each landed gift to the person it is for.
 */
export default function Santa({ workshop, deviceId, send, steer, serverNow }: RoleScreenProps) {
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
  const todo = deliveryList(workshop)
  const loaded = sleighCount(workshop)
  const flight = workshop.flight
  const flying = flight !== null
  const handedOver = workshop.letters.some((l) => family(l) && (l.status === 'delivered' || l.status === 'thanked'))

  let body
  if (todo.length > 0) {
    body = (
      <>
        <h1 className="sw-vh">{t('santa.list')}</h1>
        <ul className="list">
          {todo.map((l) => <Delivery key={l.id} letter={l} workshop={workshop} send={send} />)}
        </ul>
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
        <h1 role="status">{flying ? t('sleigh.flying') : loaded > 0 ? t('santa.ready') : t('santa.loading')}</h1>
        {!flying && <LevelPicker level={level} onPick={pickLevel} />}
        <span className="big">
          <SleighArt gifts={flying ? inAir : loaded} capacity={flying ? Math.max(inAir, 1) : workshop.settings.sleighSize} />
        </span>
      </div>
    )
  }

  return (
    <div className="sw-santa">
      {body}
      <div className="dock">
        <HoHoHo />
        <SleighStrip workshop={workshop} role="santa" send={send} serverNow={serverNow} />
      </div>
      {pilots !== null
        ? <SantaCockpit workshop={workshop} deviceId={deviceId} send={send} steer={steer} serverNow={serverNow} level={level} />
        : <LocalFlight workshop={workshop} deviceId={deviceId} serverNow={serverNow} watch={watches !== null} />}
    </div>
  )
}
