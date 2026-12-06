import { useRef } from 'react'
import type { Command } from '../../shared/protocol.ts'
import type { Lang, Letter, Person, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { INK } from '../art/defs.tsx'
import { Icon, type IconName } from '../art/icons.tsx'
import { Toy } from '../art/toys.tsx'
import type { SoundSink } from '../audio/sfx.ts'
import { canSpeak, sayNow } from '../audio/voice.ts'
import { useLang, useT, type Key, type Vars } from '../i18n/index.tsx'
import { isDemoYou, personName } from '../i18n/personName.ts'
import Button from './Button.tsx'
import { GiftDot } from './GiftDot.tsx'
import { plateKey } from './thanksHint.ts'
import { lettersOf, trackerLetters, trackerRows } from './trackerLetters.ts'

/** A press on "Thank Santa" this soon after "Got it!" is the same tap landing twice. */
const DOUBLE_TAP_MS = 400

/** How many letters the tracker shows at once. */
export const TRACKER_MAX = 4

/** Where a letter is on its trip, as the child sees it. */
export type LetterStage = 'written' | 'packing' | 'in_sleigh' | 'flying' | 'arrived' | 'here' | 'thanked'

export function letterStage(l: Letter, w: Workshop): LetterStage {
  switch (l.status) {
    case 'written': return 'written'
    case 'packing': case 'ready': return 'packing'
    case 'in_sleigh': return 'in_sleigh'
    case 'flown': return w.flight !== null && w.flight.round === l.round ? 'flying' : 'arrived'
    case 'delivered': return 'here'
    default: return 'thanked'
  }
}

export { lettersOf }

/** The four stops of the trip, in order: posted, packed, loaded, home. */
const ROUTE: IconName[] = ['mail', 'box', 'sleigh', 'house']
const STOP_AT: Record<'written' | 'packing' | 'in_sleigh' | 'flying', number> = { written: 0, packing: 1, in_sleigh: 2, flying: 2 }

const BAR: Record<'written' | 'packing' | 'in_sleigh' | 'flying', { icon: IconName; key: Key }> = {
  written: { icon: 'mail', key: 'letters.status.written' },
  packing: { icon: 'box', key: 'letters.status.packing' },
  in_sleigh: { icon: 'sleigh', key: 'letters.status.in_sleigh' },
  flying: { icon: 'sleigh', key: 'letters.status.flying' },
}

/** A wrapped gift: what is waiting in the sleigh box. */
function Gift() {
  return (
    <svg viewBox="0 0 80 80" width="72" height="72" aria-hidden="true" focusable="false" style={{ display: 'block' }}>
      <path d="M40 22C30 4 12 8 18 18C22 24 34 23 40 22C46 23 58 24 62 18C68 8 50 4 40 22Z" fill={INK.pink} />
      <rect x="12" y="34" width="56" height="40" rx="6" fill={INK.yellow} />
      <rect x="7" y="21" width="66" height="17" rx="6" fill={INK.yellow} />
      <rect x="12" y="38" width="56" height="5" fill={INK.red} opacity=".55" />
      <rect x="33" y="21" width="14" height="53" fill={INK.pink} />
    </svg>
  )
}

type Who = { id: string; name: string }

/** "{name}, your gift has arrived!". The demo's own player is spoken to: "Your gift has arrived!", never "You, …". */
export function arrivedLine(t: (key: Key, vars?: Vars) => string, person: Who): string {
  return isDemoYou(person) ? t('letters.arrivedYou') : t('letters.arrived', { name: personName(person, t) })
}

/**
 * What the phone says when a gift has arrived. With no Santa playing, the gift waits in the sleigh box, and that is
 * the one thing a child who cannot read has to hear. A demo has no box (and only a demo has its own player). With a
 * Santa, he is on his way with it.
 */
export function arrivalWords(t: (key: Key, vars?: Vars) => string, person: Who, w: Workshop): string {
  const first = arrivedLine(t, person)
  if (santaOnline(w)) return `${first} ${t('letters.bringing')}`
  return w.demo || isDemoYou(person) ? first : t('santa.arrived', { name: personName(person, t) })
}

/**
 * Whether the phone says on its own that a gift has arrived. Not in a demo frame whose sounds are off: it follows
 * the sound sink there, as its jingle does. "Listen" still speaks, since a tap asks for it.
 */
export function speaksArrival(frame: boolean, sink: SoundSink): boolean {
  return !(frame && sink === 'off')
}

const santaOnline = (w: Workshop) => w.devices.some((d) => d.online && d.role === 'santa')

/** The round button that says a card's words again. */
function Speaker({ words, lang, label }: { words: string; lang: Lang; label: string }) {
  if (!canSpeak()) return null
  return (
    <button type="button" className="sw-speaker" aria-label={label} onClick={() => sayNow(words, lang)}>
      <Icon name="speak" size={30} />
    </button>
  )
}

interface Props {
  workshop: Workshop
  person: Person
  send: (cmd: Command) => string
  /** The child wants to thank Santa for this delivered letter. */
  onThank: (letterId: string) => void
  /** Other children who write on this phone and whose gift has arrived: each gets a row that calls them back. */
  others?: Person[]
}

/** The child's letters as small cards: the toys asked for and one line saying where the gift is now. */
export default function LetterTracker({ workshop, person, send, onThank, others = [] }: Props) {
  const t = useT()
  const lang = useLang()
  const letters = trackerLetters(workshop, person.id, TRACKER_MAX)
  const santaHere = santaOnline(workshop)
  const said = arrivalWords(t, person, workshop)
  const arriveText = santaHere ? t('letters.bringing') : said
  // "Thank Santa" comes up where "Got it!" was: the second half of a double tap must not open the plate.
  const gotAt = useRef(-Infinity)
  const got = (letterId: string) => {
    gotAt.current = performance.now()
    send({ type: 'deliver', letterId })
  }
  const thank = (letterId: string) => {
    if (performance.now() - gotAt.current >= DOUBLE_TAP_MS) onThank(letterId)
  }

  return (
    <ul className="sw-track">
      {trackerRows(letters, others).map((row) => {
        if (row.kind === 'callback') {
          // One short row under this child's own gifts: the other child's animal, the words and "That's me!". The
          // phone said both names aloud when the sleigh landed.
          const p = row.person
          return (
            <li key={p.id} className="sw-letter sw-callback">
              <div className="call" role="status">
                <span className="who"><Avatar id={p.avatar} size={52} /><GiftDot size={26} /></span>
                <p>{arrivedLine(t, p)}</p>
                <Button ink="white" size="md" className="onnavy" onClick={() => send({ type: 'selectPerson', personId: p.id })}>{t('letters.thatsMe')}</Button>
              </div>
            </li>
          )
        }
        const l = row.letter
        const stage = letterStage(l, workshop)
        const packing = stage === 'packing'
        const home = stage === 'here' || stage === 'thanked'
        return (
          <li key={l.id} className={`sw-letter ${home ? 'here' : stage}${stage === 'here' ? ' open' : ''}`}>
            <div className="toys">
              {l.items.map((it, i) => {
                const toy = it.surprise ? 'surprise' : it.toy
                return (
                  <span key={i} className="slot">
                    <Toy id={toy} size={44} />
                    <span className="sw-vh">{t(`toy.${toy}` as Key)}</span>
                    {packing && it.packed && <i className="tick"><Icon name="check" size={11} /></i>}
                  </span>
                )
              })}
              {home && <i className="sw-stampdot green"><Icon name="check" size={19} /></i>}
            </div>

            {stage === 'arrived' ? (
              <div className="arrive" role="status">
                <span className="gift"><Gift /></span>
                <p>{arriveText}</p>
                <div className="acts">
                  {santaHere ? (
                    <Button ink="white" size="md" className="onnavy" onClick={() => got(l.id)}>{t('santa.gotIt')}</Button>
                  ) : (
                    <Button onClick={() => got(l.id)}>{t('santa.gotIt')}</Button>
                  )}
                  <Speaker words={said} lang={lang} label={t('letters.hear')} />
                </div>
              </div>
            ) : stage === 'here' ? (
              <>
                {/* The unseen copy of the arrival words keeps the card as tall as it was, so the button stays put. */}
                <div className="hold">
                  <div className="arrive" aria-hidden="true"><span className="gift" /><p>{arriveText}</p></div>
                  <p className="here" role="status">{t('letters.status.here')}</p>
                </div>
                <Button wide className="thankbtn" onClick={() => thank(l.id)}>
                  <Icon name="cookie" size={28} />
                  {t('thanks.open')}
                </Button>
              </>
            ) : stage === 'thanked' ? (
              <>
                <p className="here" role="status">{t('letters.status.thanked')}</p>
                {l.thanks && (
                  <p className="treats">
                    <span className="sw-vh">{t(plateKey('thanks.count', l.thanks.cookies, l.thanks.carrots), { n: l.thanks.cookies, m: l.thanks.carrots })}</span>
                    {Array.from({ length: l.thanks.cookies }, (_, i) => <Icon key={`c${i}`} name="cookie" size={24} />)}
                    <span className="gap" />
                    {Array.from({ length: l.thanks.carrots }, (_, i) => <Icon key={`k${i}`} name="carrot" size={24} />)}
                  </p>
                )}
              </>
            ) : (
              <>
              <div className="route" aria-hidden="true">
                {ROUTE.map((icon, i) => {
                  const at = STOP_AT[stage]
                  const cls = i < at ? 'done' : i === at ? 'now' : ''
                  return (
                    <span key={icon} className={stage === 'flying' && i === 2 ? 'leg fly' : 'leg'}>
                      <i className={cls}><Icon name={icon} size={icon === 'sleigh' ? 13 : 16} /></i>
                    </span>
                  )
                })}
              </div>
              <p className="bar" role="status">
                <Icon name={BAR[stage].icon} size={BAR[stage].icon === 'sleigh' ? 20 : 24} />
                <span>{t(BAR[stage].key)}</span>
                {packing && (
                  <span className="pips">
                    {l.items.map((it, i) => <i key={i} className={it.packed ? 'on' : ''} />)}
                  </span>
                )}
              </p>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
