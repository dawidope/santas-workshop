import { useEffect, useRef, useState } from 'react'
import { activeElf } from '../../shared/reducer.ts'
import type { Letter, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { Flag } from '../art/flags.tsx'
import { Icon } from '../art/icons.tsx'
import { Reindeer } from '../art/scene.tsx'
import { Toy } from '../art/toys.tsx'
import Button from '../components/Button.tsx'
import LetterCard, { senderOf } from '../components/LetterCard.tsx'
import LocalFlight from '../components/LocalFlight.tsx'
import SleighStrip from '../components/SleighStrip.tsx'
import ToyTile from '../components/ToyTile.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import { useAfterFirstTap, useWakeLock } from '../useWakeLock.ts'
import '../styles/elf.css'
import type { RoleScreenProps } from './types.ts'

const TOAST_MS = 1800
/** A second press on the same toy this soon is a child's double tap, not a change of mind. */
const DOUBLE_TAP_MS = 300

const held = (l: Letter) => l.status === 'packing' || l.status === 'ready'
const oldestFirst = (a: Letter, b: Letter) => a.createdAt - b.createdAt || a.id.localeCompare(b.id, undefined, { numeric: true })

/** The letters on the elf's desk: the one in this elf's hands, those free to open, those another elf has. */
function desk(w: Workshop, deviceId: string) {
  const open = w.letters.filter((l) => l.status === 'written' || held(l)).sort(oldestFirst)
  const mine = open.find((l) => held(l) && l.elfDeviceId === deviceId) ?? null
  const others = open.filter((l) => held(l) && l.elfDeviceId !== deviceId && activeElf(w, l.elfDeviceId))
  // A letter whose elf has left the workshop, mid-packing or all packed, can be picked up again.
  const free = open.filter((l) => l.status === 'written' || (held(l) && l.elfDeviceId !== deviceId && !activeElf(w, l.elfDeviceId)))
  return { mine, free, others }
}

function Stack({ more }: { more: number }) {
  const t = useT()
  if (more < 1) return null
  return (
    <p className="sw-stack">
      <span className={more > 1 ? 'pile many' : 'pile'}><Icon name="mail" size={22} /></span>
      {more === 1 ? t('elf.moreOne') : t('elf.more', { n: more })}
    </p>
  )
}

/** A sealed letter on the desk. The flag is its stamp; one tap opens it. */
function Envelope({ letter, workshop, more, onOpen }: { letter: Letter; workshop: Workshop; more: number; onOpen: () => void }) {
  const t = useT()
  const from = senderOf(letter, workshop)
  return (
    <button type="button" className={['sw-env', more > 0 ? 'two' : '', more > 1 ? 'three' : ''].filter(Boolean).join(' ')} onClick={onOpen}>
      <span className="face">
        <span className="stamp"><Flag country={from.kind === 'kid' ? from.country : 'home'} width={84} /></span>
        <span className="mark" aria-hidden="true" />
        <span className="to">
          {from.kind === 'person' && from.avatar && <span className="av"><Avatar id={from.avatar} size={64} /></span>}
          <b>{t('elf.letterFrom', { name: from.name })}</b>
        </span>
        <span className="sw-btn open"><Icon name="mail" size={26} />{t('elf.open')}</span>
      </span>
    </button>
  )
}

/** Another elf got there first: say so kindly, with that elf's face. */
function HeldNote({ letter, workshop }: { letter: Letter; workshop: Workshop }) {
  const t = useT()
  const from = senderOf(letter, workshop)
  const device = workshop.devices.find((d) => d.id === letter.elfDeviceId)
  const elf = workshop.people.find((p) => p.id === device?.personId)
  return (
    <div className="sw-heldnote" role="status">
      {elf
        ? <span className="av"><Avatar id={elf.avatar} size={56} /></span>
        : <span className="sw-disc"><Icon name="box" size={26} /></span>}
      <p>
        <b>{t('elf.held')}</b>
        <span><Flag country={from.kind === 'kid' ? from.country : 'home'} width={30} />{from.name}</span>
      </p>
    </div>
  )
}

function Bench({ letter, workshop, more, sleighFull, send }: {
  letter: Letter; workshop: Workshop; more: number; sleighFull: boolean; send: RoleScreenProps['send']
}) {
  const t = useT()
  const m = letter.items.length
  const n = letter.items.filter((i) => i.packed).length
  const ready = letter.status === 'ready'
  const pressedAt = useRef<Record<number, number>>({})
  const once = (index: number, act: () => void) => {
    const now = performance.now()
    if (now - (pressedAt.current[index] ?? -Infinity) < DOUBLE_TAP_MS) return
    pressedAt.current[index] = now
    act()
  }
  return (
    <div className="sw-bench">
      <aside className="side">
        <LetterCard letter={letter} workshop={workshop} />
        <Stack more={more} />
      </aside>
      <section className="work">
        <h1>{m === 1 ? t('elf.findOne') : t('elf.find', { n: m })}</h1>
        <ul className="toys">
          {letter.items.map((item, index) => (
            <li key={item.toy}>
              <ToyTile
                toy={item.surprise ? 'surprise' : item.toy}
                label={t((item.surprise ? 'toy.surprise' : `toy.${item.toy}`) as Key)}
                size="lg" selected={item.packed} stamp={item.packed ? 'check' : null} stampInk="green"
                onPress={() => once(index, () => send({ type: 'togglePacked', letterId: letter.id, index }))}
              >
                {item.packed ? t('elf.done') : <><i className="ring" />{t('elf.tap')}</>}
              </ToyTile>
              {!item.packed && (
                <button type="button" className="sw-swap" onClick={() => once(index, () => send({ type: 'useSurprise', letterId: letter.id, index }))}>
                  <Toy id="surprise" size={44} />
                  <span>{t('elf.noToy')}<b>{t('elf.surprise')}</b></span>
                </button>
              )}
            </li>
          ))}
        </ul>
        <p className="hint" role="status">
          <span className="sw-pips">{letter.items.map((item, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
          {t('elf.packed', { n, m })}
        </p>
        <Button
          wide icon="sleigh" className={ready && !sleighFull ? 'go armed' : 'go'} disabled={!ready || sleighFull}
          onClick={() => send({ type: 'markReady', letterId: letter.id })}
        >
          {ready && sleighFull ? t('elf.sleighWait') : t('elf.ready')}
        </Button>
      </section>
    </div>
  )
}

/** The tablet: read the letter, find the real toys under the tree, stamp each one packed, load the sleigh. */
export default function Elf({ workshop, deviceId, send, onFx, serverNow }: RoleScreenProps) {
  const t = useT()
  useWakeLock(useAfterFirstTap())
  const { mine, free, others } = desk(workshop, deviceId)
  const sleighFull = workshop.letters.filter((l) => l.status === 'in_sleigh').length >= workshop.settings.sleighSize

  // "Off to the sleigh!" for a moment, when the letter this elf was packing is loaded.
  const mineId = useRef<string | null>(null)
  if (mine) mineId.current = mine.id
  const [toast, setToast] = useState(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => onFx((list) => {
    if (!list.some((fx) => fx.kind === 'inSleigh' && fx.letterId === mineId.current)) return
    mineId.current = null
    setToast(true)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(false), TOAST_MS)
  }), [onFx])
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  const next = free[0] ?? null
  let body
  if (mine) {
    body = <Bench key={mine.id} letter={mine} workshop={workshop} more={free.length} sleighFull={sleighFull} send={send} />
  } else {
    body = (
      <div className="sw-desk2">
        {next ? (
          <>
            <h1>{t('elf.arrived')}</h1>
            <Envelope key={next.id} letter={next} workshop={workshop} more={free.length - 1} onOpen={() => send({ type: 'openLetter', letterId: next.id })} />
            <Stack more={free.length - 1} />
          </>
        ) : (
          <div className="none">
            <Reindeer size={150} />
            <h1>{workshop.settings.worldLetters === 'off' ? t('elf.askLetter') : t('elf.worldComing')}</h1>
          </div>
        )}
        {others.length > 0 && <HeldNote letter={others[0]} workshop={workshop} />}
      </div>
    )
  }

  return (
    <div className="sw-elf">
      {body}
      {toast && <p className="sw-toast" role="status"><Icon name="sleigh" size={24} />{t('elf.sentToSleigh')}</p>}
      <SleighStrip workshop={workshop} send={send} serverNow={serverNow} />
      <LocalFlight workshop={workshop} deviceId={deviceId} serverNow={serverNow} />
    </div>
  )
}
