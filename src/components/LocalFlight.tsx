import { useRef, useState } from 'react'
import type { RoleScreenProps } from '../screens/types.ts'
import { useLocalFlight } from '../useLocalFlight.ts'
import FlightOverlay from './FlightOverlay.tsx'
import { flightKey } from './flightMoment.ts'

/**
 * No TV in the room: the screen that pressed "Take off!" plays the flight itself, full screen.
 * It goes away at the landing or as soon as the workshop has no flight any more.
 */
export default function LocalFlight({ workshop, deviceId, serverNow }: Pick<RoleScreenProps, 'workshop' | 'deviceId' | 'serverNow'>) {
  const local = useLocalFlight(workshop, deviceId, serverNow)
  // The flight that has landed here, by its key: rounds start over at "New game".
  const [landed, setLanded] = useState<string | null>(null)
  const flight = workshop.flight
  const key = flight ? flightKey(flight) : null
  // The round this screen plays. When the autopilot takes a flight over from Santa, its start time changes
  // and it no longer looks like the one started here; its round stays, and so does the picture.
  const round = useRef<number | null>(null)
  if (!flight) round.current = null
  else if (local) round.current = flight.round
  const kept = flight !== null && flight.round === round.current && flight.reached !== undefined && !workshop.devices.some((d) => d.online && d.role === 'board')
  if (!(local || kept) || !flight || key === null || landed === key) return null
  return <FlightOverlay key={key} flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setLanded(key)} />
}
