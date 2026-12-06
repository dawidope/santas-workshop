import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { TOY_GROUPS, TOYS, toysIn } from '../../shared/catalog.ts'
import { MAX_TOYS } from '../../shared/rules.ts'
import type { Person, ToyGroup, ToyId } from '../../shared/types.ts'
import { INK } from '../art/defs.tsx'
import { Icon } from '../art/icons.tsx'
import { SleighArt } from '../art/scene.tsx'
import { Toy } from '../art/toys.tsx'
import Button from '../components/Button.tsx'
import { GiftDot } from '../components/GiftDot.tsx'
import LetterTracker, { arrivalWords, letterStage, lettersOf, speaksArrival } from '../components/LetterTracker.tsx'
import ThanksPlate from '../components/ThanksPlate.tsx'
import ToyTile from '../components/ToyTile.tsx'
import { addWriter, giftWaiting, othersArrived, parseWriters } from '../components/trackerLetters.ts'
import { playSound, soundSink } from '../audio/sfx.ts'
import { canSpeak, sayNow, speak, voiceLang } from '../audio/voice.ts'
import { deviceStorage } from '../device.ts'
import { useLang, useT, type Key } from '../i18n/index.tsx'
import '../styles/letters.css'
import { lateLetter, newLetter } from './lettersPost.ts'
import { togglePick } from './toyPicks.ts'
import type { RoleScreenProps } from './types.ts'

const FLY_MS = 1700
const FLY_MS_STILL = 900
const HINT_MS = 1900
/** How long after the envelope has gone we still wait for the server to show the new letter. */
const CONFIRM_MS = 2500

/** The picture on a group's tab is its first toy. */
const GROUP_TABS = TOY_GROUPS.map((group) => ({ group, toys: toysIn(group) }))
const groupOf = (id: ToyId) => TOYS.find((toy) => toy.id === id)?.group

const stillMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The letter, sealed. Drawn here because only this screen posts it. */
function Envelope() {
  return (
    <svg viewBox="0 0 224 164" width="224" height="164" aria-hidden="true" focusable="false" style={{ display: 'block' }}>
      <rect x="16" y="22" width="202" height="136" rx="16" fill={INK.navy} />
      <rect x="6" y="10" width="202" height="136" rx="16" fill={INK.white} />
      <path d="M12 140L84 84M202 140L130 84" fill="none" stroke={INK.tint} strokeWidth="6" strokeLinecap="round" />
      <path d="M22 10H192Q210 10 200 24L122 92Q107 104 92 92L14 24Q4 10 22 10Z" fill={INK.pink} />
      <circle cx="107" cy="96" r="19" fill={INK.yellow} />
      <path d="M107 84L110.500 92.500L119 96L110.500 99.500L107 108L103.500 99.500L95 96L103.500 92.500Z" fill={INK.navy} />
    </svg>
  )
}

/** While the sleigh is in the air and no TV is on to show it, the phone says so itself. */
function FlyingStrip({ gifts, capacity }: { gifts: number; capacity: number }) {
  const t = useT()
  return (
    <div className="sw-flying" role="status">
      <i className="s a" /><i className="s b" /><i className="s c" />
      <b>{t('letters.status.flying')}</b>
      <span className="sl"><SleighArt gifts={gifts} capacity={capacity} /></span>
    </div>
  )
}

/** The screen's title. While the sleigh is up with no TV on, the flying strip takes its place, so nothing below moves. */
function Title({ strip, children }: { strip: ReactNode; children: ReactNode }) {
  return (
    <div className="sw-title">
      <h1 className={strip ? 'off' : undefined}>{children}</h1>
      {strip}
    </div>
  )
}

/** Remembers that this person writes on this phone, and returns everyone who has. Storage may refuse: then it is only them. */
function rememberWriter(deviceId: string, code: string, personId: string): string[] {
  const key = `sw:writers:${deviceId}:${code}`
  const storage = deviceStorage()
  let writers: string[] = []
  try { writers = parseWriters(storage.getItem(key)) } catch { /* blocked storage */ }
  const next = addWriter(writers, personId)
  if (next !== writers) try { storage.setItem(key, JSON.stringify(next)) } catch { /* nothing to remember with */ }
  return next
}

function LettersFor({ workshop, person, send, deviceId, frame }: RoleScreenProps & { person: Person }) {
  const t = useT()
  const lang = useLang()
  const voice = voiceLang(lang)
  const mine = lettersOf(workshop, person.id)
  // Two children may share this phone. The one who is not writing now still has to learn that their gift is here.
  const [writers] = useState(() => rememberWriter(deviceId, workshop.code, person.id))
  const others = othersArrived(workshop, writers, person.id)
  const [mode, setMode] = useState<'write' | 'fly' | 'track'>(() => (mine.length > 0 || others.length > 0 ? 'track' : 'write'))
  const [picked, setPicked] = useState<ToyId[]>([])
  const [fullHint, setFullHint] = useState(false)
  // The group of toys on show. The picks are not its business: they stay when the child turns to another group.
  const [group, setGroup] = useState<ToyGroup>('move')
  const cat = useRef<HTMLDivElement>(null)
  // Each group starts from its top, wherever the last one was left.
  useLayoutEffect(() => { if (cat.current) cat.current.scrollTop = 0 }, [group])
  // Sending: the envelope has finished flying / we stopped waiting for the letter / it did not go.
  const [flown, setFlown] = useState(false)
  const [gaveUp, setGaveUp] = useState(false)
  const [failed, setFailed] = useState(false)
  // A send that was given up on: its letter may still land, late.
  const [unconfirmed, setUnconfirmed] = useState(false)
  const before = useRef<Set<string>>(new Set())
  const giveUpTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tray = useRef<HTMLDivElement>(null)
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (hintTimer.current) clearTimeout(hintTimer.current)
    if (flyTimer.current) clearTimeout(flyTimer.current)
    if (giveUpTimer.current) clearTimeout(giveUpTimer.current)
  }, [])

  // The child is told the letter is on its way only once the workshop really has it.
  const landed = mode === 'fly' && newLetter(mine, before.current) !== null
  useEffect(() => {
    if (mode !== 'fly') return
    if (landed && flown) {
      if (giveUpTimer.current) clearTimeout(giveUpTimer.current)
      setPicked([])
      setFullHint(false)
      setMode('track')
    } else if (!landed && gaveUp) {
      // It did not go: back to the letter with the toys still in it. No retry on our own.
      setFailed(true)
      setUnconfirmed(true)
      setMode('write')
    }
  }, [mode, landed, flown, gaveUp])

  // ...and then it lands after all. It is this child's letter: follow it, empty the tray and take the
  // "try again" back, so the same toys are not sent twice.
  const late = lateLetter({ mode, unconfirmed }, mine, before.current)
  useEffect(() => {
    if (!late) return
    setUnconfirmed(false)
    setFailed(false)
    setFullHint(false)
    setPicked([])
    setMode('track')
  }, [late])

  // A gift that has just landed, for this child or for another one of this phone, brings the phone back to the
  // letters, whatever was on it, rings once and says whose gift it is: the child it is for may not be looking.
  const landedNow = [person, ...others].flatMap((p) =>
    lettersOf(workshop, p.id).filter((l) => letterStage(l, workshop) === 'arrived').map((l) => ({ id: l.id, person: p })))
  const landedKey = landedNow.map((a) => a.id).join(' ')
  const seenLanded = useRef<Set<string> | null>(null)
  const announce = useRef({ landedNow, t, lang, workshop, frame })
  announce.current = { landedNow, t, lang, workshop, frame }
  useEffect(() => {
    const now = announce.current
    // What had already landed when this child sat down is not news.
    const seen = seenLanded.current
    seenLanded.current = new Set(now.landedNow.map((a) => a.id))
    if (seen === null) return
    const fresh = [...new Set(now.landedNow.filter((a) => !seen.has(a.id)).map((a) => a.person))]
    if (fresh.length === 0) return
    setMode((m) => (m === 'write' ? 'track' : m))
    playSound('jingle')
    // A demo frame whose sounds are off says nothing on its own either.
    if (!speaksArrival(now.frame, soundSink())) return
    // One sleigh may bring gifts for two children of this phone: both names are said, in one go.
    sayNow(fresh.map((p) => arrivalWords(now.t, p, now.workshop)).map((s) => (/[.!?]$/.test(s) ? s : `${s}.`)).join(' '), now.lang)
  }, [landedKey])

  // The plate is open for one delivered letter; it closes by itself once Santa has it (or the letter is gone).
  const [plateFor, setPlateFor] = useState<string | null>(null)
  const plate = plateFor === null ? null : mine.find((l) => l.id === plateFor) ?? null
  const plateStatus = plate?.status ?? null
  useEffect(() => {
    if (plateFor === null || plateStatus === 'delivered') return
    if (plateStatus === 'thanked') playSound('chime')
    setPlateFor(null)
  }, [plateFor, plateStatus])

  const toggle = (id: ToyId) => {
    setFailed(false)
    const next = togglePick(picked, id, MAX_TOYS)
    if (!next.full) {
      // A toy that goes into the letter says its name: a child who cannot read hears what they picked.
      if (next.picks.length > picked.length) sayNow(t(`toy.${id}` as Key), lang)
      setPicked(next.picks)
      setFullHint(false)
      return
    }
    // The letter is full: the tray shakes its head and says why, aloud too. Nothing is lost.
    sayNow(t('letters.full'), lang)
    setFullHint(true)
    if (hintTimer.current) clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setFullHint(false), HINT_MS)
    if (!stillMotion()) {
      tray.current?.animate(
        [0, -7, 6, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 420, easing: 'ease-out' },
      )
    }
  }

  const post = () => {
    if (picked.length === 0 || mode !== 'write') return
    send({ type: 'sendLetter', personId: person.id, toys: picked })
    before.current = new Set(mine.map((l) => l.id))
    setFlown(false)
    setGaveUp(false)
    setFailed(false)
    setUnconfirmed(false)
    setFullHint(false)
    setMode('fly')
    // A second send starts its clocks afresh: the first one's must not report on it.
    if (flyTimer.current) clearTimeout(flyTimer.current)
    if (giveUpTimer.current) clearTimeout(giveUpTimer.current)
    const fly = stillMotion() ? FLY_MS_STILL : FLY_MS
    flyTimer.current = setTimeout(() => setFlown(true), fly)
    giveUpTimer.current = setTimeout(() => setGaveUp(true), fly + CONFIRM_MS)
  }

  const flight = workshop.flight
  const boardOn = workshop.devices.some((d) => d.online && d.role === 'board')
  const strip = flight !== null && !boardOn
    ? <FlyingStrip gifts={workshop.letters.filter((l) => l.round === flight.round).length} capacity={workshop.settings.sleighSize} />
    : null

  if (mode === 'track' && plate && plate.status === 'delivered') {
    return <ThanksPlate key={plate.id} letter={plate} send={send} onClose={() => setPlateFor(null)} />
  }

  // With no letters left (a new game cleared them) there is nothing to follow, so the child writes. A gift for
  // another child of this phone is something to show, though.
  const toFollow = mine.length > 0 || others.length > 0
  if (mode === 'track' && toFollow) {
    return (
      <div className="sw-mail">
        <Title strip={strip}>{t('letters.mine')}</Title>
        <LetterTracker workshop={workshop} person={person} send={send} onThank={setPlateFor} others={others} />
        <div className="end">
          <Button ink="blue" icon="mail" wide onClick={() => setMode('write')}>{t('letters.another')}</Button>
        </div>
      </div>
    )
  }

  const full = picked.length >= MAX_TOYS
  const speech = canSpeak()
  // The way back to the letters wears the gift stamp while a gift waits there, for this child or another of this phone.
  const waiting = others.length > 0 || giftWaiting(workshop, person.id)
  return (
    <div className="sw-write">
      <header className={toFollow ? 'head both' : 'head'}>
        <Title strip={strip}>{t('letters.dear')}</Title>
        <div className="ask">
          <p>{t('letters.pick')}</p>
          {speech && (
            <button type="button" className="sw-speaker" aria-label={t('letters.hear')} onClick={() => speak(t('letters.pick'), voice)}>
              <Icon name="speak" size={30} />
            </button>
          )}
        </div>
        {toFollow && (
          <button type="button" className="sw-chip back" onClick={() => setMode('track')}>
            <span className="sw-disc"><Icon name="mail" size={20} />{waiting && <GiftDot size={24} />}</span>
            <span className="lbl">{t('letters.mine')}</span>
            {waiting && <span className="sw-vh">{t('letters.giftWaiting')}</span>}
          </button>
        )}
      </header>

      <div className="sw-groups">
        {GROUP_TABS.map(({ group: g, toys }) => {
          const n = picked.filter((id) => groupOf(id) === g).length
          return (
            <button key={g} type="button" className={g === group ? 'tab on' : 'tab'} aria-pressed={g === group} onClick={() => { setGroup(g); sayNow(t(`toyGroup.${g}` as Key), lang) }}>
              <span className="pic"><Toy id={toys[0]} size={44} /></span>
              <span className="lbl">{t(`toyGroup.${g}` as Key)}</span>
              {/* How many toys from this group are in the letter, so a pick in another group is not forgotten. */}
              {n > 0 && <i className="n">{n}</i>}
            </button>
          )
        })}
      </div>

      <div className={full ? 'sw-cat full' : 'sw-cat'} ref={cat}>
        {toysIn(group).map((id) => {
          const on = picked.includes(id)
          return <ToyTile key={id} toy={id} label={t(`toy.${id}` as Key)} selected={on} stamp={on ? 'check' : null} onPress={() => toggle(id)} onHold={speech ? () => speak(t(`toy.${id}` as Key), voice) : undefined} />
        })}
      </div>

      <div className="sw-dock">
        {/* Said in a bubble above the tray, so the tray and the button under it keep their place. */}
        {(fullHint || failed) && <p className="note" role="status">{fullHint ? t('letters.full') : t('letters.retry')}</p>}
        <div className="sw-tray" ref={tray}>
          <span className="say" role="status">{t('letters.count', { n: picked.length })}</span>
          {Array.from({ length: MAX_TOYS }, (_, i) => {
            const id = picked[i]
            return id
              ? <i key={id} className="slot"><Toy id={id} size={42} /></i>
              : <i key={i} className="slot empty" />
          })}
        </div>
        <Button wide disabled={picked.length === 0} onClick={post}>{t('letters.send')}</Button>
      </div>

      {mode === 'fly' && (
        <div className="sw-fly" role="status" aria-busy={!landed}>
          <div className="env"><Envelope /></div>
          <h2 className={landed ? '' : 'wait'}>{t('letters.sent')}</h2>
        </div>
      )}
    </div>
  )
}

/** The phone: pick up to three toys, post the letter to Santa, then follow it until the gift is in your hands. */
export default function Letters(props: RoleScreenProps) {
  if (!props.person) return null
  // Keyed by person, so one child's half-written letter never shows up under another name.
  return <LettersFor key={props.person.id} {...props} person={props.person} />
}
