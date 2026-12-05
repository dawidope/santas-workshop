import { useEffect, useRef, useState } from 'react'
import type { Command } from '../../shared/protocol.ts'
import type { Letter } from '../../shared/types.ts'
import { INK, OVERPRINT } from '../art/defs.tsx'
import { Icon } from '../art/icons.tsx'
import { Reindeer } from '../art/scene.tsx'
import { Toy } from '../art/toys.tsx'
import { playSound } from '../audio/sfx.ts'
import { canSpeak, speak, voiceLang } from '../audio/voice.ts'
import { useLang, useT, type Key } from '../i18n/index.tsx'
import '../styles/thanks.css'
import Button from './Button.tsx'
import { PLATE_MAX, hintKey, hintNeeds, plateKey, thanksHint } from './thanksHint.ts'

/** How long we wait for the workshop to take the plate before saying it did not get there. */
const CONFIRM_MS = 2500

type Treat = 'cookie' | 'carrot'
const treatOf = (hint: Key): Treat => (hint === 'thanks.moreCookies' || hint === 'thanks.fewerCookies' ? 'cookie' : 'carrot')

/** The cookie jar: a glass of cookies under a pink lid. */
function Jar() {
  return (
    <svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true" focusable="false" style={{ display: 'block', isolation: 'isolate', flex: 'none' }}>
      <rect x="11" y="19" width="42" height="42" rx="12" fill={INK.tint} />
      <circle cx="24" cy="46" r="9" fill={INK.yellow} />
      <circle cx="41" cy="48" r="9" fill={INK.yellow} />
      <circle cx="33" cy="34" r="9" fill={INK.yellow} />
      <g fill={INK.navy}>
        <circle cx="21" cy="44" r="1.7" /><circle cx="26.500" cy="49" r="1.7" /><circle cx="39" cy="46" r="1.7" />
        <circle cx="44" cy="51" r="1.7" /><circle cx="30.500" cy="32" r="1.7" /><circle cx="36" cy="36.500" r="1.7" />
      </g>
      <path d="M17 27V52" fill="none" stroke={INK.white} strokeWidth="4" strokeLinecap="round" opacity=".8" />
      <rect x="8" y="10" width="48" height="12" rx="6" fill={INK.pink} />
      <rect x="25" y="3" width="14" height="9" rx="4.500" fill={INK.pink} />
      <rect x="8" y="17" width="48" height="5" rx="2.500" fill={INK.blue} opacity=".45" style={OVERPRINT} />
    </svg>
  )
}

/** The carrot bag: a blue sack, tied in pink, with three carrots looking out. */
function Bag() {
  return (
    <svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true" focusable="false" style={{ display: 'block', isolation: 'isolate', flex: 'none' }}>
      <g fill="none" stroke={INK.green} strokeWidth="3" strokeLinecap="round">
        <path d="M20 12L16 3M20 12L23 4M32 9L29 1M32 9L35 1M44 12L42 4M44 12L49 4" />
      </g>
      <path d="M15 12H25L22 34H17Z" fill={INK.red} />
      <path d="M27 9H37L35 34H29Z" fill={INK.red} />
      <path d="M39 12H49L46 34H42Z" fill={INK.red} />
      <path d="M12 26Q32 20 52 26L57 52Q58 61 48 61H16Q6 61 7 52Z" fill={INK.blue} />
      <path d="M12 26Q32 20 52 26L53 33Q32 27 11 33Z" fill={INK.pink} style={OVERPRINT} />
      <path d="M17 42Q16 52 21 55" fill="none" stroke={INK.white} strokeWidth="3.500" strokeLinecap="round" opacity=".55" />
    </svg>
  )
}

interface Props {
  /** A delivered letter of this child. */
  letter: Letter
  send: (cmd: Command) => string
  onClose: () => void
}

/** The thank-you: a cookie on the plate for every toy, a carrot for every reindeer, then the plate goes to Santa. */
export default function ThanksPlate({ letter, send, onClose }: Props) {
  const t = useT()
  const lang = useLang()
  const [cookies, setCookies] = useState(0)
  const [carrots, setCarrots] = useState(0)
  const [hint, setHint] = useState<Key | null>(null)
  const [full, setFull] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const quiet = () => { setHint(null); setFull(false); setFailed(false) }
  const add = (what: Treat) => {
    if (waiting) return
    const n = what === 'cookie' ? cookies : carrots
    quiet()
    if (n >= PLATE_MAX) { setFull(true); return }
    if (what === 'cookie') setCookies(n + 1)
    else setCarrots(n + 1)
    playSound('pop')
  }
  const take = (what: Treat) => {
    if (waiting) return
    quiet()
    if (what === 'cookie') setCookies(Math.max(0, cookies - 1))
    else setCarrots(Math.max(0, carrots - 1))
    playSound('tick')
  }
  const give = () => {
    if (waiting) return
    quiet()
    const off = thanksHint(letter, cookies, carrots)
    if (off) {
      setHint(off)
      // Said only because the child just tapped Give; the same words are on the screen.
      if (canSpeak()) { const n = hintNeeds(letter, off); speak(t(hintKey(off, n), { n }), voiceLang(lang)) }
      return
    }
    send({ type: 'thank', letterId: letter.id, cookies, carrots })
    setWaiting(true)
    // The plate closes when the letter comes back thanked. If it does not, the child may simply try again.
    timer.current = setTimeout(() => { setWaiting(false); setFailed(true) }, CONFIRM_MS)
  }

  // Count with me: the things the hint is about get their numbers, one after another.
  const counting = hint ? treatOf(hint) : null
  const num = (i: number) => <i className="num" style={{ animationDelay: `${i * 0.22}s` }}>{i + 1}</i>
  const needs = hint ? hintNeeds(letter, hint) : 0
  const pile = (what: Treat, n: number) => n > 0 && (
    <button type="button" className={`pile ${what}`} aria-label={t(what === 'cookie' ? 'thanks.takeCookie' : 'thanks.takeCarrot')} disabled={waiting} onClick={() => take(what)}>
      {Array.from({ length: n }, (_, i) => <span key={i}><Icon name={what} size={40} /></span>)}
    </button>
  )

  return (
    <div className="sw-thank">
      <header className="head">
        <h1>{t('thanks.title')}</h1>
        <button type="button" className="sw-chip back" onClick={onClose}>
          <span className="sw-disc"><Icon name="mail" size={20} /></span>
          <span className="lbl">{t('letters.mine')}</span>
        </button>
      </header>

      <div className="tally">
        <section className={counting === 'cookie' ? 'grp on' : 'grp'}>
          <h2><Icon name="cookie" size={22} />{t('thanks.forToys')}</h2>
          <div className="row">
            {letter.items.map((it, i) => {
              const toy = it.surprise ? 'surprise' : it.toy
              return (
                <span key={i} className="one toy">
                  <Toy id={toy} size={42} />
                  <span className="sw-vh">{t(`toy.${toy}` as Key)}</span>
                  {counting === 'cookie' && num(i)}
                </span>
              )
            })}
          </div>
        </section>
        <section className={counting === 'carrot' ? 'grp on' : 'grp'}>
          <h2><Icon name="carrot" size={22} />{t('thanks.forReindeer')}</h2>
          <div className="row">
            {Array.from({ length: letter.reindeer }, (_, i) => (
              <span key={i} className="one deer">
                <Reindeer size={52} />
                {counting === 'carrot' && num(i)}
              </span>
            ))}
          </div>
        </section>
      </div>

      <div className="table">
        <div className="plate" role="group" aria-label={t('thanks.plate')}>
          {pile('cookie', cookies)}
          {pile('carrot', carrots)}
        </div>
      </div>

      <p className={hint || full || failed ? 'say hint' : 'say'} role="status">
        {hint ? t(hintKey(hint, needs), { n: needs })
          : failed ? t('thanks.retry')
          : full ? t('thanks.full')
          : t(plateKey('thanks.count', cookies, carrots), { n: cookies, m: carrots })}
      </p>

      <div className="dock">
        <div className="adds">
          <button type="button" className="add" disabled={waiting} onClick={() => add('cookie')}><Jar /><b>{t('thanks.addCookie')}</b></button>
          <button type="button" className="add" disabled={waiting} onClick={() => add('carrot')}><Bag /><b>{t('thanks.addCarrot')}</b></button>
        </div>
        <Button wide disabled={waiting} onClick={give}>{t('thanks.give')}</Button>
      </div>
    </div>
  )
}
