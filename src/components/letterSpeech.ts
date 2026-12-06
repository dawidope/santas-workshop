import { KIDS } from '../../shared/kids.ts'
import type { Lang, Letter, Workshop } from '../../shared/types.ts'
import { voiceLang } from '../audio/voice.ts'
import { isDemoYou, personName } from '../i18n/personName.ts'
import type { Key, Vars } from '../i18n/t.ts'
import { countryInSentence } from './worldLines.ts'

export interface LetterSpeech {
  /** The letter in the device's language: who wrote it and which toys they want. */
  text: string
  /** The voice for `text`: pl-PL on a Polish device, else English. */
  lang: string
  /** The child's own greeting, in the child's language whatever the device speaks; said only if the device has a voice for it. */
  greeting: { text: string; lang: string } | null
}

/**
 * What "Listen" says for a letter. Built from `t()` keys so the words live in the dictionary. `t` and `lang` are the
 * device's (`useT()`, `useLang()`); the workshop's `settings.lang` is not read.
 */
export function letterSpeech(letter: Letter, workshop: Workshop, t: (key: Key, vars?: Vars) => string, lang: Lang): LetterSpeech {
  const toys = letter.items.map((i) => t((i.surprise ? 'toy.surprise' : `toy.${i.toy}`) as Key)).join(', ')
  if (letter.from.kind === 'kid') {
    const id = letter.from.kidId
    const kid = KIDS.find((k) => k.id === id)
    if (kid) {
      return {
        text: t('speech.kid', { name: kid.name, age: kid.age, country: countryInSentence(lang, kid.country), toys }),
        lang: voiceLang(lang),
        greeting: { text: kid.speak ?? kid.greeting, lang: kid.speechLang },
      }
    }
  }
  const from = letter.from
  const person = from.kind === 'person' ? workshop.people.find((p) => p.id === from.personId) : undefined
  // The demo's own player is spoken to: "Your letter to Santa. You want: …".
  if (person && isDemoYou(person)) return { text: t('speech.personYou', { toys }), lang: voiceLang(lang), greeting: null }
  return { text: t('speech.person', { name: person ? personName(person, t) : '', toys }), lang: voiceLang(lang), greeting: null }
}
