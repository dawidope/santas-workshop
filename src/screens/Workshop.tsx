import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Lang, Role } from '../../shared/types.ts'
import { Reindeer } from '../art/scene.tsx'
import { fxSound } from '../audio/fxSound.ts'
import { playSound, setSoundSink } from '../audio/sfx.ts'
import ConnBanner, { ConnScreen, connBlock } from '../components/ConnBanner.tsx'
import { fromDemo } from '../components/melted.ts'
import NeedsElf from '../components/NeedsElf.tsx'
import RoleBar from '../components/RoleBar.tsx'
import SettingsSheet from '../components/SettingsSheet.tsx'
import { deviceStorage, getDeviceId, recallSeat, rememberSeat, type Seat } from '../device.ts'
import { forgetFresh, freshLang, freshStep, screenLang } from '../i18n/deviceLang.ts'
import { LangProvider, useDeviceLang, useLang, useT } from '../i18n/index.tsx'
import { embeddedFrame } from '../net/hiddenRest.ts'
import { useWorkshop } from '../net/useWorkshop.ts'
import Board from './Board.tsx'
import Elf from './Elf.tsx'
import Letters from './Letters.tsx'
import People from './People.tsx'
import RolePicker from './RolePicker.tsx'
import Santa from './Santa.tsx'
import type { RoleScreenProps } from './types.ts'

const ROLES: Role[] = ['letters', 'elf', 'santa', 'board']
const asRole = (v: string | null): Role | null => (ROLES.includes(v as Role) ? (v as Role) : null)
/** How long a freshly opened workshop's language may stay unanswered on a live connection. */
const FRESH_GIVE_UP_MS = 10_000

function Waiting() {
  const t = useT()
  return (
    <main className="sw-wait" role="status" lang={useLang()}>
      <Reindeer size={132} />
      {t('join.loading')}
    </main>
  )
}

/**
 * One device inside one workshop. The screen always follows `me.role` and `me.personId` from the
 * server state; local memory only seeds the hello so a refresh lands in the same seat.
 */
export default function Workshop({ code }: { code: string }) {
  const [boot] = useState(() => {
    const q = new URLSearchParams(location.search)
    const storage = deviceStorage()
    const sound = q.get('sound')
    const frame = q.get('frame') === '1'
    // The demo's TV frame cannot unlock its own audio, so it plays through the demo page around it.
    const viaParent = frame && sound === 'parent' && window.parent !== window
    return {
      storage,
      deviceId: getDeviceId(location.search, storage),
      frame,
      quiet: sound === 'off',
      loud: sound === 'all' || viaParent,
      viaParent,
      // Only demo frames (?frame=1) may name their seat in the URL.
      urlRole: frame ? asRole(q.get('role')) : null,
      urlPerson: frame ? q.get('person') : null,
    }
  })
  const { storage, deviceId, frame } = boot

  useEffect(() => {
    if (!boot.viaParent && !(boot.frame && boot.quiet)) return
    setSoundSink(boot.viaParent ? 'parent' : 'off')
    return () => setSoundSink('local')
  }, [boot])

  // Until the first state arrives the URL may name the seat; after that the remembered seat mirrors the server.
  const synced = useRef(false)
  const seat = useCallback((): Seat => {
    const kept = recallSeat(storage, deviceId, code)
    if (synced.current) return kept ?? { role: null, personId: null }
    return { role: boot.urlRole ?? kept?.role ?? null, personId: boot.urlPerson || kept?.personId || null }
  }, [boot, storage, deviceId, code])

  const { status, workshop, world, clockOffset, send, onFx, lastError } = useWorkshop(code, deviceId, seat, { frame: embeddedFrame(frame, window) })
  const me = workshop?.devices.find((d) => d.id === deviceId) ?? null
  const person = (me && workshop?.people.find((p) => p.id === me.personId)) || null
  const role = me?.role ?? null
  const personId = me?.personId ?? null
  const known = me !== null

  useEffect(() => {
    if (!known) return
    synced.current = true
    rememberSeat(storage, deviceId, code, { role, personId })
  }, [known, role, personId, storage, deviceId, code])

  // A workshop this device has just opened from a Polish start page starts in Polish, for every screen in it.
  // Until the server's state says so too, this screen is already drawn in that language (no flash of English),
  // and the marker is kept: it is forgotten only when the state confirms it. A connection that dropped before
  // then gets the language sent once more.
  const [fresh, setFresh] = useState<Lang | null>(() => freshLang(code))
  const serverLang = known ? workshop?.settings.lang ?? null : null
  const connected = status === 'open'
  const freshSent = useRef({ here: false, sends: 0 })
  useEffect(() => {
    if (!connected) freshSent.current.here = false
  }, [connected])
  useEffect(() => {
    const sent = freshSent.current
    const step = freshStep({ fresh, server: serverLang, connected, sentHere: sent.here, sends: sent.sends })
    if (step === 'send' && fresh) {
      sent.here = true
      sent.sends += 1
      send({ type: 'updateSettings', patch: { lang: fresh } })
    } else if (step === 'confirm' || step === 'giveUp') {
      forgetFresh(code)
      setFresh(null)
    }
  }, [fresh, serverLang, connected, send, code])
  // The server never answered it on a live connection (refused): after a while its own language shows.
  useEffect(() => {
    if (!fresh || !connected) return
    const timer = setTimeout(() => {
      if (!freshSent.current.here) return
      forgetFresh(code)
      setFresh(null)
    }, FRESH_GIVE_UP_MS)
    return () => clearTimeout(timer)
  }, [fresh, connected, code])
  // With no workshop state ("This workshop is full", still connecting) the device's own choice speaks.
  const device = useDeviceLang()
  const lang = screenLang({ workshop: workshop?.settings.lang ?? null, fresh, device })

  const offset = useRef(clockOffset)
  offset.current = clockOffset
  const serverNow = useCallback(() => Date.now() + offset.current, [])

  // Sounds: each effect from the server maps to at most one sound for this screen's role.
  const live = useRef({ workshop, role, personId })
  live.current = { workshop, role, personId }
  useEffect(() => onFx((list) => {
    const { workshop: w, role: r, personId: pid } = live.current
    const mine = new Set<string>()
    if (w && pid) for (const l of w.letters) if (l.from.kind === 'person' && l.from.personId === pid) mine.add(l.id)
    for (const fx of list) {
      const sound = fxSound(fx, { role: r, myLetterIds: mine, quiet: boot.quiet, loud: boot.loud })
      if (sound) playSound(sound)
    }
  }), [onFx, boot])

  const [picking, setPicking] = useState(false)
  const [settings, setSettings] = useState(false)
  const closeSettings = useCallback(() => setSettings(false), [])

  const block = connBlock(status, lastError?.reason ?? null, workshop !== null)
  if (block) {
    const demo = fromDemo({ frame, deviceId, demo: workshop?.demo === true })
    return <LangProvider lang={lang}><ConnScreen kind={block} demo={demo} /></LangProvider>
  }
  if (!workshop || !me) return <LangProvider lang={lang}><Waiting /></LangProvider>

  const pick = (next: Role) => {
    if (next !== role) send({ type: 'setRole', role: next })
    setPicking(false)
  }
  const props: RoleScreenProps = { workshop, deviceId, me, person, send, onFx, serverNow, world, frame }
  const choosing = picking || role === null

  let screen
  if (choosing) screen = <RolePicker code={workshop.code} current={role} onPick={pick} onCancel={role ? () => setPicking(false) : undefined} />
  else if (role === 'letters') screen = person ? <Letters {...props} /> : <People people={workshop.people} send={send} />
  else if (role === 'elf') screen = <Elf {...props} />
  else if (role === 'santa') screen = <Santa {...props} />
  else screen = <Board {...props} />

  return (
    <LangProvider lang={lang}>
      <div className="sw-shell" lang={lang}>
        <RoleBar
          code={workshop.code} role={choosing ? null : role} person={person} frame={frame}
          onChangeRole={() => setPicking(true)}
          onChangePerson={() => send({ type: 'selectPerson', personId: null })}
          onSettings={() => setSettings(true)}
        />
        {!choosing && role !== 'elf' && !(role === 'letters' && !person) && <NeedsElf workshop={workshop} tv={role === 'board'} send={send} />}
        <main className="sw-stage">{screen}</main>
        <ConnBanner status={status} />
        {settings && !frame && <SettingsSheet settings={workshop.settings} send={send} onClose={closeSettings} />}
      </div>
    </LangProvider>
  )
}
