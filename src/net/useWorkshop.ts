import { useCallback, useEffect, useRef, useState } from 'react'
import type { Command, Fx, WorldView } from '../../shared/protocol.ts'
import type { Role, Workshop } from '../../shared/types.ts'
import type { Seat } from '../device.ts'
import { fanOut, steerKeeper, workshopFeed, type ErrorNote, type Steer } from './feed.ts'
import { hiddenRest, mayRest } from './hiddenRest.ts'
import { WorkshopSocket, type ConnStatus } from './socket.ts'

/** `frame`: a screen embedded in the demo page, which may let go of its socket when the whole page is hidden. */
export function useWorkshop(code: string, deviceId: string, seat: () => Seat, opts: { frame?: boolean } = {}) {
  const [status, setStatus] = useState<ConnStatus>('connecting')
  const [workshop, setWorkshop] = useState<Workshop | null>(null)
  const [world, setWorld] = useState<WorldView | null>(null)
  const [clockOffset, setClockOffset] = useState(0)
  const [lastError, setLastError] = useState<ErrorNote | null>(null)
  const sockRef = useRef<WorkshopSocket | null>(null)
  // The last steer of the flight in the air: read when it is needed, never a render of its own.
  const held = useRef(steerKeeper())
  const offset = useRef(0)
  const fxSubs = useRef(new Set<(fx: Fx[]) => void>())
  const steerSubs = useRef(new Set<(s: Steer) => void>())
  const seatRef = useRef(seat)
  seatRef.current = seat
  const frame = useRef(opts.frame === true)
  frame.current = opts.frame === true

  useEffect(() => {
    setStatus('connecting')
    setWorkshop(null)
    setWorld(null)
    setLastError(null)
    held.current.reset()
    // This screen's role as the server last said; until a state arrives, the seat it says hello with.
    let role: Role | null | undefined
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`
    const onMessage = workshopFeed({
      state: (w, now) => {
        role = w.devices.find((d) => d.id === deviceId)?.role ?? null
        held.current.state(w.flight?.round)
        offset.current = now - Date.now()
        setWorkshop(w)
        setClockOffset(offset.current)
      },
      world: setWorld,
      fx: (list) => fanOut(fxSubs.current, list),
      error: setLastError,
      steer: (s) => {
        held.current.steer(s)
        fanOut(steerSubs.current, s)
      },
    })
    const sock = new WorkshopSocket({
      url,
      hello: () => ({ t: 'hello', deviceId, ...seatRef.current() }),
      onMessage,
      onStatus: setStatus,
    })
    sockRef.current = sock
    // A page hidden for long lets go of its socket (not the TV board); it comes back the moment it shows.
    const hidden = hiddenRest({
      visible: () => document.visibilityState === 'visible',
      mayRest: () => mayRest(role === undefined ? seatRef.current().role : role, frame.current),
      rest: () => sock.sleep(),
      wake: () => sock.reconnectNow(),
    })
    hidden.start()
    document.addEventListener('visibilitychange', hidden.change)
    return () => {
      document.removeEventListener('visibilitychange', hidden.change)
      hidden.stop()
      sock.close()
      if (sockRef.current === sock) sockRef.current = null
    }
  }, [code, deviceId])

  const send = useCallback((cmd: Command) => sockRef.current?.send(cmd) ?? '', [])
  const onFx = useCallback((fn: (fx: Fx[]) => void) => {
    fxSubs.current.add(fn)
    return () => { fxSubs.current.delete(fn) }
  }, [])

  // The pilot's own steers are kept too: it never hears them back, and a takeover starts from the last one.
  const steer = useCallback((x: number, y: number) => {
    held.current.steer({ x, y, at: Date.now() + offset.current })
    sockRef.current?.steer(x, y)
  }, [])
  const getLastSteer = useCallback(() => held.current.get(), [])
  const onSteer = useCallback((fn: (s: Steer) => void) => {
    steerSubs.current.add(fn)
    return () => { steerSubs.current.delete(fn) }
  }, [])

  return { status, workshop, world, clockOffset, send, steer, onFx, onSteer, getLastSteer, lastError }
}
