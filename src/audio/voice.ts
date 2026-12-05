/**
 * Spoken words, from the browser's own voices. Always started by a tap, never on its own, and never through
 * the sound sink in `sfx.ts` (a demo frame with the sound off still lets a child press Listen).
 * Nothing here touches `window` or `speechSynthesis` until a function is called.
 */

export interface VoiceLike { lang: string; name: string }

/** The English the app falls back to when a device has no voice for a language. */
export const EN_VOICE_LANG = 'en-US'

const VOICES_WAIT_MS = 1000
const RATE = 0.95
const PITCH = 1.1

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
  /** Said only when the device has a voice for `lang`; skipped otherwise instead of falling back to English. */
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
    let lang = part.lang
    let voice = pickVoice(voices, lang)
    if (!voice) {
      if (part.optional) continue
      if (primary(lang) !== 'en') { lang = EN_VOICE_LANG; voice = pickVoice(voices, lang) }
    }
    const u = new SpeechSynthesisUtterance(part.text)
    u.lang = voice?.lang ?? lang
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
  synth.cancel()
  const voices = synth.getVoices()
  if (voices.length > 0) { say(synth, voices, parts); return }
  void loadedVoices(synth).then((list) => { if (mine === latest) say(synth, list, parts) })
}

/** Says one text in `lang`. With no voice for `lang`, says it in English instead. */
export function speak(text: string, lang: string): void {
  speakAll([{ text, lang }])
}
