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
import SleighStrip from '../components/SleighStrip.tsx'
import { useT } from '../i18n/index.tsx'
import '../styles/santa.css'
import type { RoleScreenProps } from './types.ts'

const oldestFirst = (a: Letter, b: Letter) => a.createdAt - b.createdAt || a.id.localeCompare(b.id, undefined, { numeric: true })
const family = (l: Letter) => l.from.kind === 'person'

/** Gifts for the family that have landed and are waiting in the sleigh box, oldest first. */
export function deliveries(w: Workshop): Letter[] {
  const inAir = w.flight?.round ?? null
  return w.letters.filter((l) => family(l) && l.status === 'flown' && l.round !== inAir).sort(oldestFirst)
}

/** One gift to carry: who it is for, how many toys are inside, and the button for when it is in their hands. */
function Delivery({ letter, workshop, send }: { letter: Letter; workshop: Workshop; send: RoleScreenProps['send'] }) {
  const t = useT()
  const to = senderOf(letter, workshop)
  const n = letter.items.length
  const [sent, setSent] = useState(false)
  return (
    <li className="sw-tag">
      {to.kind === 'person' && to.avatar && <span className="av"><Avatar id={to.avatar} size={64} /></span>}
      <div className="who">
        <h2>{t('santa.deliver', { name: to.name })}</h2>
        <p><Icon name="box" size={22} />{n === 1 ? t('santa.toysOne') : t('santa.toys', { n })}</p>
      </div>
      <Button
        ink="green" icon="check" wide disabled={sent}
        onClick={() => { setSent(true); send({ type: 'deliver', letterId: letter.id }) }}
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

/** The phone in Santa's hand: send the sleigh off, then carry each landed gift to the person it is for. */
export default function Santa({ workshop, deviceId, send, serverNow }: RoleScreenProps) {
  const t = useT()
  const todo = deliveries(workshop)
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
        <SleighStrip workshop={workshop} send={send} serverNow={serverNow} />
      </div>
      <LocalFlight workshop={workshop} deviceId={deviceId} serverNow={serverNow} />
    </div>
  )
}
