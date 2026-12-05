import { KIDS } from '../../shared/kids.ts'
import type { AvatarId, Lang, Letter, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { INK } from '../art/defs.tsx'
import { Flag } from '../art/flags.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import '../styles/lettercard.css'

/** Who wrote a letter, ready to draw: a child somewhere in the world or someone at home. */
export type Sender =
  | { kind: 'kid'; name: string; age: number; country: string; greeting: string; language: string }
  | { kind: 'person'; name: string; avatar: AvatarId | null }

export function senderOf(letter: Letter, workshop: Workshop): Sender {
  if (letter.from.kind === 'kid') {
    const id = letter.from.kidId
    const kid = KIDS.find((k) => k.id === id)
    if (kid) return { kind: 'kid', name: kid.name, age: kid.age, country: kid.country, greeting: kid.greeting, language: kid.language }
    return { kind: 'person', name: '', avatar: null }
  }
  const id = letter.from.personId
  const person = workshop.people.find((p) => p.id === id)
  return { kind: 'person', name: person?.name ?? '', avatar: person?.avatar ?? null }
}

/** "Mexico" for "MX", in the workshop's language. */
export function countryName(lang: Lang, code: string): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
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
  const from = senderOf(letter, workshop)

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
      </article>
    )
  }

  return (
    <article className="sw-lcard">
      <div className="who">
        <Flag country={from.country} width={78} />
        <h2>{from.name}</h2>
        <p>{t('letter.age', { n: from.age, country: countryName(workshop.settings.lang, from.country) })}</p>
      </div>
      <Wave />
      <div className="say">
        <p className="greet" lang={from.language}>{from.greeting}</p>
        {from.language !== 'en' && (
          <p className="tr">{t('letter.xmasIn', { language: t(`language.${from.language}` as Key) })}</p>
        )}
      </div>
    </article>
  )
}
