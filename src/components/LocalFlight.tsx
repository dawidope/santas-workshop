import { useEffect, useRef, useState } from 'react'
import { canTakeControl, flightMode } from '../../shared/pilot.ts'
import { deviceStorage } from '../device.ts'
import { useT } from '../i18n/index.tsx'
import type { RoleScreenProps } from '../screens/types.ts'
import '../styles/localflight.css'
import { canCollapse, localFlightView, publishFlightStrip, useLocalFlight } from '../useLocalFlight.ts'
import Button from './Button.tsx'
import FlightOverlay from './FlightOverlay.tsx'
import { flightKey } from './flightMoment.ts'
import { readLevel } from './pilotTarget.ts'
import SantaCockpit, { noteAutoFlight } from './SantaCockpit.tsx'

type Props = Pick<RoleScreenProps, 'workshop' | 'deviceId' | 'serverNow'> & Partial<Pick<RoleScreenProps, 'send' | 'steer'>> & {
  /** Show the flight in the air whoever started it: a santa phone watching another santa steer (`watchedRound`). */
  watch?: boolean
}

/** How often the screen asks whether the reins can be taken: the answer changes with the clock, not with the state. */
const ASK_EVERY_MS = 250
/** A second press on "Fly it yourself!" this soon is the same wish; the first one is still on its way. */
const ASK_AGAIN_MS = 2000

/**
 * No TV in the room: the screen that pressed "Take off!" plays the flight itself, full screen, also once the
 * autopilot has taken it over (`useLocalFlight`). A santa phone that does not steer watches it here too.
 * It goes away at the landing or as soon as the workshop has no flight any more.
 *
 * No elf is locked into it: on every role but santa "Back to the workshop" folds the flight away into the sleigh strip of the same screen
 * (`publishFlightStrip`), and a tap there opens it again. With `send` and `steer` (the elf's tablet) a child with
 * no santa in the room can take the reins ("Fly it yourself!"), and the screen that steers gets the cockpit.
 */
export default function LocalFlight({ workshop, deviceId, serverNow, send, steer, watch = false }: Props) {
  const t = useT()
  const local = useLocalFlight(workshop, deviceId, serverNow)
  // A lone elf may take the reins back a moment after the autopilot took them: its cockpit starts on the leg seen here.
  noteAutoFlight(workshop.flight)
  // The flight that has landed here, by its key: rounds start over at "New game".
  const [landed, setLanded] = useState<string | null>(null)
  // The round whose flight is folded away. A takeover rewrites the flight's key, not its round.
  const [folded, setFolded] = useState<number | null>(null)
  const [level] = useState(() => readLevel(deviceStorage()))
  const flight = workshop.flight
  const key = flight ? flightKey(flight) : null
  const round = flight?.round ?? null
  const pilot = send !== undefined && steer !== undefined && flight !== null && flightMode(flight) === 'santa' && flight.pilot === deviceId
  if (folded !== null && (folded !== round || pilot)) setFolded(null)
  // Santa's own phone has its own control over a watched flight (the reins); it gets neither button here.
  const role = workshop.devices.find((d) => d.id === deviceId)?.role
  const view = localFlightView({ shown: (local || watch) && flight !== null, pilot, landed: landed === key, collapsed: folded !== null && folded === round, role })

  useEffect(() => {
    if (view !== 'strip' || round === null) return
    publishFlightStrip({ round, open: () => setFolded(null) })
    return () => publishFlightStrip(null)
  }, [view, round])

  // "Fly it yourself!" is for the elf alone with a tablet.
  const mayAsk = view === 'overlay' && send !== undefined && steer !== undefined && role !== 'santa'
  const [canFly, setCanFly] = useState(false)
  useEffect(() => {
    if (!mayAsk) { setCanFly(false); return }
    const ask = () => setCanFly(canTakeControl(workshop, deviceId, serverNow()))
    ask()
    const timer = setInterval(ask, ASK_EVERY_MS)
    return () => clearInterval(timer)
  }, [mayAsk, workshop, deviceId, serverNow])
  const askedAt = useRef(-Infinity)
  const fly = () => {
    const now = performance.now()
    if (now - askedAt.current < ASK_AGAIN_MS) return
    askedAt.current = now
    send?.({ type: 'takeControl' })
  }

  if (view === 'cockpit' && send && steer) {
    return <SantaCockpit workshop={workshop} deviceId={deviceId} send={send} steer={steer} serverNow={serverNow} level={level} />
  }
  if (view !== 'overlay' || !flight || key === null) return null
  return (
    <>
      <FlightOverlay key={key} flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setLanded(key)} />
      {canCollapse(role) && (
        <div className="sw-lf">
          <Button ink="white" size="md" icon="mail" className="onnavy back" onClick={() => setFolded(flight.round)}>{t('sleigh.back')}</Button>
          {canFly && <Button ink="yellow" icon="sleigh" className="fly" onClick={fly}>{t('sleigh.flyYourself')}</Button>}
        </div>
      )}
    </>
  )
}
