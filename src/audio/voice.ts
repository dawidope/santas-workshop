/**
 * Spoken words, from the browser's own voices. Started by a tap, with one exception: the child's phone says that
 * a gift has arrived (a browser that wants a tap first simply stays silent; a demo frame whose sounds are off keeps
 * it to itself, `speaksArrival`). Never through the sound sink in `sfx.ts` (a demo frame with the sound off still
 * lets a child press Listen).
 * Nothing here touches `window` or `speechSynthesis` until a function is called.
 */

import type { Lang } from '../../shared/types.ts'

export interface VoiceLike { lang: string; name: string }

/** The voice for English words. */
export const EN_VOICE_LANG = 'en-US'

const VOICE_LANG: Record<Lang, string> = { en: EN_VOICE_LANG, pl: 'pl-PL' }

/** The voice for the screen's own words (toy names, prompts, letters): the device's language, from `useLang()`. */
export function voiceLang(lang: Lang): string {
  return VOICE_LANG[lang] ?? EN_VOICE_LANG
}

const VOICES_WAIT_MS = 1000
const RATE = 0.95
const PITCH = 1.1
const CANCEL_GAP_MS = 60

const norm = (tag: string) => tag.trim().replace(/_/g, '-').toLowerCase()
const primary = (tag: string) => norm(tag).split('-')[0]

/** The exact tag (es-MX) first, then any voice of the same language (es-*), else null. Tags compare without case. */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang: string): V | null {
  const want = norm(lang)
  if (!want) return null
  return voices.find((v) => norm(v.lang) === want) ?? voices.find((v) => primary(v.lang) === primary(want)) ?? null
}

/** True when this browser can talk at all. Hide every Listen and speaker control when it is false. */
export function canSpeak(): boolean {
  const g = globalThis as { speechSynthesis?: unknown; SpeechSynthesisUtterance?: unknown }
  return typeof g.speechSynthesis === 'object' && g.speechSynthesis !== null && typeof g.SpeechSynthesisUtterance === 'function'
}

export interface Part {
  text: string
  lang: string
  /** Said only when the device has a voice for `lang`; skipped otherwise. */
  optional?: boolean
}

/** Some browsers load their voices late: wait once for `voiceschanged`, but not for long. */
function loadedVoices(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices()
  if (now.length > 0) return Promise.resolve(now)
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      synth.removeEventListener?.('voiceschanged', finish)
      resolve(synth.getVoices())
    }
    const timer = setTimeout(finish, VOICES_WAIT_MS)
    synth.addEventListener?.('voiceschanged', finish)
  })
}

/** Newest request wins: a slow voice list never speaks over something said since. */
let latest = 0

function say(synth: SpeechSynthesis, voices: SpeechSynthesisVoice[], parts: Part[]) {
  for (const part of parts) {
    const voice = pickVoice(voices, part.lang)
    if (!voice && part.optional) continue
    // With no voice listed for the language, the text is still asked for in its own language and the engine may
    // find one; an English voice reading Polish words would only garble them.
    const u = new SpeechSynthesisUtterance(part.text)
    u.lang = voice?.lang ?? part.lang
    if (voice) u.voice = voice
    u.rate = RATE
    u.pitch = PITCH
    synth.speak(u)
  }
}

/** Says each part in turn, after stopping whatever was being said. */
export function speakAll(parts: Part[]): void {
  if (!canSpeak() || parts.length === 0) return
  const synth = globalThis.speechSynthesis
  const mine = ++latest
  // Chrome can drop an utterance spoken in the same tick as cancel(), e.g. on a double tap. So only cancel what is
  // really talking, and then give it a moment. With nothing talking, speak at once: iOS wants it inside the tap.
  const busy = synth.speaking || synth.pending
  if (busy) { synth.cancel(); synth.resume?.() }
  const go = () => {
    const voices = synth.getVoices()
    if (voices.length > 0) { say(synth, voices, parts); return }
    void loadedVoices(synth).then((list) => { if (mine === latest) say(synth, list, parts) })
  }
  if (busy) setTimeout(() => { if (mine === latest) go() }, CANCEL_GAP_MS)
  else go()
}

let primed = false

/**
 * Call from a tap that may lead to speech later, from a timer (a long press). iOS Safari allows the first speech
 * on a page only inside a gesture, so say one silent, empty utterance now. Once per page.
 */
export function primeSpeech(): void {
  if (primed || !canSpeak()) return
  primed = true
  const u = new SpeechSynthesisUtterance('')
  u.volume = 0
  globalThis.speechSynthesis.speak(u)
}

/** Says one text in `lang`. With no voice listed for `lang`, the engine is asked for `lang` anyway. */
export function speak(text: string, lang: string): void {
  speakAll([{ text, lang }])
}

/** How long after `cancel()` the new words are spoken: Chrome drops an utterance spoken in the same tick. */
export const SAY_GAP_MS = 50

/**
 * Says `text` now in the screen's language, in place of whatever was being said. For words that follow a child's
 * fingers (a toy's name on every pick). The old words stop at once; the new ones start a moment later, because
 * Chrome drops an utterance spoken in the same tick as `cancel()`. A newer call takes the place of one still
 * waiting, so rapid taps never stack: only the last name is said.
 */
export function sayNow(text: string, lang: Lang): void {
  if (!canSpeak()) return
  const synth = globalThis.speechSynthesis
  // Anything still waiting (an older `sayNow`, `speakAll`'s gap or its slow voice list) is now out of date.
  const mine = ++latest
  synth.cancel()
  synth.resume?.()
  // iOS allows the first speech of a page only inside the tap itself, and the words come from a timer.
  primeSpeech()
  setTimeout(() => {
    if (mine !== latest) return
    // The voices may not be listed yet; `say` then asks the engine for the language itself.
    say(synth, synth.getVoices(), [{ text, lang: voiceLang(lang) }])
  }, SAY_GAP_MS)
}
