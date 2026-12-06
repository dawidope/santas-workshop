export type SoundId = 'bell' | 'pop' | 'stamp' | 'jingle' | 'whoosh' | 'chime' | 'hohoho' | 'tick'

export const SOUND_IDS: readonly SoundId[] = ['bell', 'pop', 'stamp', 'jingle', 'whoosh', 'chime', 'hohoho', 'tick']
export const isSoundId = (v: unknown): v is SoundId => typeof v === 'string' && (SOUND_IDS as readonly string[]).includes(v)

/** Message a demo frame posts to the page around it instead of playing a sound itself. */
export const SOUND_MESSAGE = 'sw-sound'
export type SoundSink = 'local' | 'parent' | 'off'
let sink: SoundSink = 'local'

/**
 * Where sounds go. A tap unlocks audio only in its own frame and the frames around it, never in a
 * sibling frame, so the demo's TV frame hands its sounds to the demo page, which the judge has tapped.
 * 'off' silences a frame altogether, including the sounds screens play on their own (countdown ticks).
 */
export function setSoundSink(next: SoundSink): void {
  sink = next
  tell()
}

/** Where sounds go now. */
export function soundSink(): SoundSink {
  return sink
}

let ctx: AudioContext | null = null
let unlocked = false
/** The browser refused to make a context: no tap will help, so none is asked for. */
let broken = false

/** Who wants to know when audio becomes playable or stops being so (the TV's "Tap for sound"). */
const listeners = new Set<() => void>()
function tell(): void {
  for (const fn of listeners) fn()
}
export function subscribeAudio(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

function audioClass(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
}

function getCtx(): AudioContext | null {
  if (ctx) return ctx
  const AC = audioClass()
  if (!AC) return null
  try { ctx = new AC() } catch { broken = true; tell(); return null }
  ctx.addEventListener?.('statechange', tell)
  return ctx
}

/** Not running, but a tap can wake it. iOS says 'interrupted' after the iPad slept. */
const asleep = (c: AudioContext) => c.state === 'suspended' || (c.state as string) === 'interrupted'

/**
 * Call at every tap and key press, not only the first: creates the context lazily and resumes it whenever the
 * browser has suspended it again (iOS does after sleep).
 */
export function unlockAudio(): void {
  const c = getCtx()
  if (!c) return
  if (!unlocked) {
    unlocked = true
    tell()
  }
  if (asleep(c)) void c.resume().catch(() => {})
}

/** True while this screen's own sounds would be silent until someone taps: never where sounds go elsewhere or are off. */
export function audioNeedsTap(): boolean {
  if (sink !== 'local' || broken || !audioClass()) return false
  return !unlocked || !ctx || ctx.state !== 'running'
}

function tone(c: AudioContext, o: { f: number; at?: number; dur: number; type?: OscillatorType; gain?: number; f2?: number }) {
  const t0 = c.currentTime + (o.at ?? 0)
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.f, t0)
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + o.dur)
  const peak = o.gain ?? 0.2
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  osc.connect(g).connect(c.destination)
  osc.start(t0)
  osc.stop(t0 + o.dur + 0.02)
}

function noise(c: AudioContext, o: { at?: number; dur: number; f: number; f2?: number; q?: number; gain?: number; type?: BiquadFilterType }) {
  const t0 = c.currentTime + (o.at ?? 0)
  const len = Math.max(1, Math.floor(c.sampleRate * o.dur))
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  const filter = c.createBiquadFilter()
  filter.type = o.type ?? 'bandpass'
  filter.Q.value = o.q ?? 1
  filter.frequency.setValueAtTime(o.f, t0)
  if (o.f2) filter.frequency.exponentialRampToValueAtTime(o.f2, t0 + o.dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t0 + o.dur * 0.2)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  src.connect(filter).connect(g).connect(c.destination)
  src.start(t0)
}

const SOUNDS: Record<SoundId, (c: AudioContext) => void> = {
  bell: (c) => { tone(c, { f: 880, dur: 0.9 }); tone(c, { f: 1320, dur: 0.7, gain: 0.1 }) },
  pop: (c) => noise(c, { dur: 0.12, f: 900, q: 4, gain: 0.3 }),
  stamp: (c) => { tone(c, { f: 140, f2: 60, dur: 0.18, gain: 0.35 }); noise(c, { dur: 0.06, f: 400, gain: 0.15 }) },
  jingle: (c) => [1760, 2093, 2637].forEach((f, i) => tone(c, { f, at: i * 0.14, dur: 0.5, gain: 0.12 })),
  whoosh: (c) => noise(c, { dur: 1.1, f: 300, f2: 3000, q: 2, gain: 0.25 }),
  chime: (c) => [523, 659, 784, 1047].forEach((f, i) => tone(c, { f, at: i * 0.12, dur: 0.6, gain: 0.14 })),
  hohoho: (c) =>
    [0, 0.35, 0.7].forEach((at) => {
      tone(c, { f: 130, f2: 100, at, dur: 0.25, type: 'sawtooth', gain: 0.12 })
      noise(c, { at, dur: 0.25, f: 500, q: 6, gain: 0.08 })
    }),
  tick: (c) => tone(c, { f: 1800, dur: 0.03, type: 'square', gain: 0.08 }),
}

export function playSound(id: SoundId): void {
  if (sink === 'parent') {
    try { window.parent.postMessage({ type: SOUND_MESSAGE, id }, window.location.origin) } catch { /* no page around this frame */ }
    return
  }
  if (sink === 'off') return
  if (!unlocked || !ctx) return
  try {
    if (asleep(ctx)) void ctx.resume().catch(() => {})
    SOUNDS[id](ctx)
  } catch {
    /* audio is a nicety; never throw */
  }
}
