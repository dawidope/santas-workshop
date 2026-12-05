import { useState } from 'react'
import type { RoleScreenProps } from '../screens/types.ts'
import { useLocalFlight } from '../useLocalFlight.ts'
import FlightOverlay from './FlightOverlay.tsx'

/**
 * No TV in the room: the screen that pressed "Take off!" plays the flight itself, full screen.
 * It goes away at the landing or as soon as the workshop has no flight any more.
 */
export default function LocalFlight({ workshop, deviceId, serverNow }: Pick<RoleScreenProps, 'workshop' | 'deviceId' | 'serverNow'>) {
  const local = useLocalFlight(workshop, deviceId)
  const [landed, setLanded] = useState<number | null>(null)
  const flight = workshop.flight
  if (!local || !flight || landed === flight.round) return null
  return <FlightOverlay flight={flight} workshop={workshop} serverNow={serverNow} onDone={() => setLanded(flight.round)} />
}
