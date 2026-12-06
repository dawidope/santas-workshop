import { KIDS } from '../../shared/kids.ts'
import type { AvatarId, Lang, Letter, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { INK } from '../art/defs.tsx'
import { Flag } from '../art/flags.tsx'
import { useLang, useT, type Key, type Vars } from '../i18n/index.tsx'
import { isDemoYou, personName } from '../i18n/personName.ts'
import { canSpeak, speakAll } from '../audio/voice.ts'
import Button from './Button.tsx'
import { letterSpeech } from './letterSpeech.ts'
import { countryInSentence, countryName } from './worldLines.ts'
import '../styles/lettercard.css'

export { countryName }

/** Who wrote a letter, ready to draw: a child somewhere in the world or someone at home. */
export type Sender =
  | { kind: 'kid'; name: string; age: number; country: string; greeting: string; language: string }
  | { kind: 'person'; name: string; avatar: AvatarId | null }

export function senderOf(letter: Letter, workshop: Workshop, t: (k: Key) => string): Sender {
  if (letter.from.kind === 'kid') {
    const id = letter.from.kidId
    const kid = KIDS.find((k) => k.id === id)
    if (kid) return { kind: 'kid', name: kid.name, age: kid.age, country: kid.country, greeting: kid.greeting, language: kid.language }
    return { kind: 'person', name: '', avatar: null }
  }
  const id = letter.from.personId
  const person = workshop.people.find((p) => p.id === id)
  return { kind: 'person', name: person ? personName(person, t) : '', avatar: person?.avatar ?? null }
}

/** The line on the elf's envelope: "Letter from Daan". The demo's own player gets "Your letter", not "Letter from You". */
export function letterFromLine(letter: Letter, workshop: Workshop, t: (key: Key, vars?: Vars) => string): string {
  const from = letter.from
  if (from.kind === 'person' && isDemoYou({ id: from.personId })) return t('elf.letterFromYou')
  return t('elf.letterFrom', { name: senderOf(letter, workshop, t).name })
}

function Wave() {
  return (
    <svg className="wave" viewBox="0 0 150 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M2 5Q10 -1 18 5T34 5T50 5T66 5T82 5T98 5T114 5T130 5T146 5" fill="none" stroke={INK.yellow} strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}

/** The letter as the elf reads it: who it is from, where they live and how they say Merry Christmas. */
export default function LetterCard({ letter, workshop }: { letter: Letter; workshop: Workshop }) {
  const t = useT()
  const lang = useLang()
  const from = senderOf(letter, workshop, t)
  // Speech starts only from this tap. The greeting is skipped when the device has no voice for it.
  const listen = canSpeak() && (
    <Button ink="blue" icon="speak" className="listen" onClick={() => {
      const s = letterSpeech(letter, workshop, t, lang)
      speakAll([{ text: s.text, lang: s.lang }, ...(s.greeting ? [{ ...s.greeting, optional: true }] : [])])
    }}>{t('elf.listen')}</Button>
  )

  if (from.kind === 'person') {
    return (
      <article className="sw-lcard">
        <div className="who">
          {from.avatar && <span className="av"><Avatar id={from.avatar} size={84} /></span>}
          <h2>{from.name}</h2>
          <p className="home"><Flag country="home" width={36} />{t('letter.home')}</p>
        </div>
        <Wave />
        <div className="say">
          <p className="greet">{t('letters.dear')}</p>
        </div>
        {listen}
      </article>
    )
  }

  return (
    <article className="sw-lcard">
      <div className="who">
        <Flag country={from.country} width={78} />
        <h2>{from.name}</h2>
        <p>{t('letter.age', { n: from.age, country: countryInSentence(lang, from.country) })}</p>
      </div>
      <Wave />
      <div className="say">
        <p className="greet" lang={from.language}>{from.greeting}</p>
        {from.language !== 'en' && (
          <p className="tr">{t('letter.xmasIn', { language: t(`language.${from.language}` as Key) })}</p>
        )}
      </div>
      {listen}
    </article>
  )
}
