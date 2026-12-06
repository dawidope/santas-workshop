import { useEffect, useRef, useState } from 'react'
import { sleighCount } from '../../shared/reducer.ts'
import type { Letter, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { Flag } from '../art/flags.tsx'
import { Icon } from '../art/icons.tsx'
import { Reindeer } from '../art/scene.tsx'
import { Toy } from '../art/toys.tsx'
import Button from '../components/Button.tsx'
import LetterCard, { letterFromLine, senderOf } from '../components/LetterCard.tsx'
import LocalFlight from '../components/LocalFlight.tsx'
import SleighStrip from '../components/SleighStrip.tsx'
import ToyTile from '../components/ToyTile.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import { useAfterFirstTap, useWakeLock } from '../useWakeLock.ts'
import '../styles/elf.css'
import { desk, deskHeadline, wiggle } from './elfDesk.ts'
import type { RoleScreenProps } from './types.ts'

const TOAST_MS = 1800
/** A second press on the same toy this soon is a child's double tap, not a change of mind. */
const DOUBLE_TAP_MS = 300

/** With `keep`, an empty stack still takes its room (unseen), so a letter arriving mid-packing moves nothing. */
function Stack({ more, keep }: { more: number; keep?: boolean }) {
  const t = useT()
  if (more < 1 && !keep) return null
  return (
    <p className={more < 1 ? 'sw-stack off' : 'sw-stack'} aria-hidden={more < 1 || undefined}>
      <span className={more > 1 ? 'pile many' : 'pile'}><Icon name="mail" size={22} /></span>
      {more <= 1 ? t('elf.moreOne') : t('elf.more', { n: more })}
    </p>
  )
}

/** A sealed letter on the desk. The flag is its stamp; one tap opens it. */
function Envelope({ letter, workshop, more, onOpen }: { letter: Letter; workshop: Workshop; more: number; onOpen: () => void }) {
  const t = useT()
  const from = senderOf(letter, workshop, t)
  return (
    <button type="button" className={['sw-env', more > 0 ? 'two' : '', more > 1 ? 'three' : ''].filter(Boolean).join(' ')} onClick={onOpen}>
      <span className="face">
        <span className="stamp"><Flag country={from.kind === 'kid' ? from.country : 'home'} width={84} /></span>
        <span className="mark" aria-hidden="true" />
        <span className="to">
          {from.kind === 'person' && from.avatar && <span className="av"><Avatar id={from.avatar} size={64} /></span>}
          <b>{letterFromLine(letter, workshop, t)}</b>
        </span>
        <span className="sw-btn open"><Icon name="mail" size={26} />{t('elf.open')}</span>
      </span>
    </button>
  )
}

/** Another elf got there first: say so kindly, with that elf's face. */
function HeldNote({ letter, workshop }: { letter: Letter; workshop: Workshop }) {
  const t = useT()
  const from = senderOf(letter, workshop, t)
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

/** An arrow drawn by hand that points down at the sleigh's "Take off!" button. */
function DownArrow() {
  return (
    <svg className="arrow" viewBox="0 0 44 56" width="44" height="56" aria-hidden="true" focusable="false">
      <path d="M22 5C17 18 26 27 21 43" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
      <path d="M7 31L21 50L37 33" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** The headline of a full sleigh: what to press, and an arrow toward it. */
function FullCall() {
  const t = useT()
  return <h1 className="sw-fullcall" role="status"><span>{t('elf.sleighFull')}</span><DownArrow /></h1>
}

function Bench({ letter, workshop, more, sleighFull, call, send, onWait }: {
  letter: Letter; workshop: Workshop; more: number; sleighFull: boolean
  /** The sleigh is full and on the ground: the headline calls for the takeoff. */
  call: boolean
  send: RoleScreenProps['send']
  /** "Put it in the sleigh!" was tapped while the full sleigh has no room: the sleigh's count is what to look at. */
  onWait: () => void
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
  // Taps on the pale "Put it in the sleigh!" while a toy is still unpacked: each makes those tiles wiggle.
  // The class is taken off when the wiggle ends: a toy unpacked later must not wiggle without a new tap.
  const [missed, setMissed] = useState(0)
  const [wiggling, setWiggling] = useState(false)
  const load = () => {
    if (!ready) { setMissed((x) => x + 1); setWiggling(true) }
    else if (sleighFull) onWait()
    else send({ type: 'markReady', letterId: letter.id })
  }
  return (
    <div className="sw-bench">
      <aside className="side">
        <LetterCard letter={letter} workshop={workshop} />
        <Stack more={more} keep />
      </aside>
      <section className="work">
        {call ? <FullCall /> : <h1>{m === 1 ? t('elf.findOne') : t('elf.find', { n: m })}</h1>}
        <ul className="toys">
          {letter.items.map((item, index) => {
            const wish = t(`toy.${item.toy}` as Key)
            return (
              <li
                key={item.toy} className={wiggling && !item.packed ? wiggle(missed) : undefined}
                onAnimationEnd={(e) => { if (e.target === e.currentTarget) setWiggling(false) }}
              >
                <ToyTile
                  toy={item.surprise ? 'surprise' : item.toy}
                  label={item.surprise ? t('toy.surprise') : wish}
                  size="lg" selected={item.packed} stamp={item.packed ? 'check' : null} stampInk="green"
                  was={item.surprise ? { toy: item.toy, label: t('elf.insteadOf', { toy: wish }) } : undefined}
                  onPress={() => once(index, () => send({ type: 'togglePacked', letterId: letter.id, index }))}
                >
                  {item.packed ? t('elf.done') : <><i className="ring" />{t(item.surprise ? 'elf.surpriseAsk' : 'elf.tap')}</>}
                </ToyTile>
                {/* Once packed the swap is unseen but keeps its room, so the tiles and the row below stay put.
                    On a surprise it is the way back: the wish itself returns. */}
                <button
                  type="button" className={['sw-swap', item.packed ? 'off' : '', item.surprise ? 'undo' : ''].filter(Boolean).join(' ')}
                  disabled={item.packed} aria-hidden={item.packed || undefined}
                  onClick={() => once(index, () => send({ type: 'useSurprise', letterId: letter.id, index }))}
                >
                  <Toy id={item.surprise ? item.toy : 'surprise'} size={44} />
                  {item.surprise
                    ? <span>{t('elf.undoHint')}<b>{t('elf.undo')}</b></span>
                    : <span>{t('elf.noToy')}<b>{t('elf.surprise')}</b></span>}
                </button>
              </li>
            )
          })}
        </ul>
        <p className="hint" role="status">
          <span className="sw-pips">{letter.items.map((item, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
          {t('elf.packed', { n, m })}
        </p>
        {/* Pale until every toy is packed and the sleigh has room, but never `disabled`: a tap on it still has
            to be heard, to show what is missing. */}
        <Button
          wide icon="box" className={ready && !sleighFull ? 'go armed' : 'go'} aria-disabled={!ready || sleighFull || undefined}
          onClick={load}
        >
          {ready && sleighFull ? t('elf.sleighWait') : t('elf.ready')}
        </Button>
      </section>
    </div>
  )
}

/** The tablet: read the letter, find the real toys under the tree, stamp each one packed, load the sleigh. */
export default function Elf({ workshop, deviceId, send, steer, onFx, serverNow }: RoleScreenProps) {
  const t = useT()
  useWakeLock(useAfterFirstTap())
  const { mine, free, others } = desk(workshop, deviceId)
  const sleighFull = sleighCount(workshop) >= workshop.settings.sleighSize

  // "Off to the sleigh!" for a moment, when the letter this elf was packing is loaded.
  // The last letter that was in this elf's hands. The state without it can come before its "in the sleigh"
  // effect, so the id is kept until that effect has been seen.
  const mineId = useRef<string | null>(null)
  const holding = mine?.id ?? null
  useEffect(() => {
    if (holding !== null) mineId.current = holding
  }, [holding])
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
  const headline = deskHeadline({
    sleighFull, flying: workshop.flight !== null, hasNext: next !== null, worldLetters: workshop.settings.worldLetters, heldByOthers: others.length,
  })
  const call = headline === 'sleighFull'
  // Taps on a pale "Put it in the sleigh!" that only a takeoff can answer: the sleigh's count wiggles.
  const [waits, setWaits] = useState(0)
  let body
  if (mine) {
    body = (
      <Bench
        key={mine.id} letter={mine} workshop={workshop} more={free.length} sleighFull={sleighFull} call={call} send={send}
        onWait={() => setWaits((x) => x + 1)}
      />
    )
  } else {
    body = (
      <div className="sw-desk2">
        {next ? (
          <>
            {call ? <FullCall /> : <h1>{t('elf.arrived')}</h1>}
            <Envelope key={next.id} letter={next} workshop={workshop} more={free.length - 1} onOpen={() => send({ type: 'openLetter', letterId: next.id })} />
            <Stack more={free.length - 1} />
          </>
        ) : (
          <div className="none">
            <Reindeer size={150} />
            {/* With a letter in another elf's hands the note takes the line's place: the line is unseen but
                keeps its room, so the reindeer stays where it is when that elf picks a letter up or loads it.
                A full sleigh's call comes before that note. */}
            <div className="say">
              {call
                ? <FullCall />
                : <h1 className={headline ? undefined : 'off'}>{t(`elf.${headline ?? (workshop.settings.worldLetters === 'off' ? 'askLetter' : 'worldComing')}`)}</h1>}
              {!call && others.length > 0 && <HeldNote letter={others[0]} workshop={workshop} />}
            </div>
          </div>
        )}
        {next && others.length > 0 && <HeldNote letter={others[0]} workshop={workshop} />}
      </div>
    )
  }

  return (
    <div className="sw-elf">
      {body}
      {toast && <p className="sw-toast" role="status"><Icon name="sleigh" size={24} />{t('elf.sentToSleigh')}</p>}
      <SleighStrip workshop={workshop} role="elf" send={send} serverNow={serverNow} nudge={waits} />
      <LocalFlight workshop={workshop} deviceId={deviceId} serverNow={serverNow} send={send} steer={steer} />
    </div>
  )
}
