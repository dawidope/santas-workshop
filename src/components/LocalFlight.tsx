import { useState } from 'react'
import type { RoleScreenProps } from '../screens/types.ts'
import { useLocalFlight } from '../useLocalFlight.ts'
import FlightOverlay from './FlightOverlay.tsx'
import { flightKey } from './flightMoment.ts'

type Props = Pick<RoleScreenProps, 'workshop' | 'deviceId' | 'serverNow'> & {
  /** Show the flight in the air whoever started it: a santa phone watching another santa steer (`watchedRound`). */
  watch?: boolean
}

/**
 * No TV in the room: the screen that pressed "Take off!" plays the flight itself, full screen, also once the
 * autopilot has taken it over (`useLocalFlight`). A santa phone that does not steer watches it here too.
 * It goes away at the landing or as soon as the workshop has no flight any more.
 */
export default function LocalFlight({ workshop, deviceId, serverNow, watch = false }: Props) {
  const local = useLocalFlight(workshop, deviceId, serverNow)
  // The flight that has landed here, by its key: rounds start over at "New game".
  const [landed, setLanded] = useState<string | null>(null)
  const flight = workshop.flight
  const key = flight ? flightKey(flight) : null
  if (!(local || watch) || !flight || key === null || landed === key) return null
  return <FlightOverlay key={key} flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setLanded(key)} />
}
