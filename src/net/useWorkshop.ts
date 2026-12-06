import { useCallback, useEffect, useRef, useState } from 'react'
import type { Command, Fx, WorldView } from '../../shared/protocol.ts'
import type { Role, Workshop } from '../../shared/types.ts'
import type { Seat } from '../device.ts'
import { fanOut, steerKeeper, workshopFeed, type ErrorNote, type LiveNumbers, type Steer } from './feed.ts'
import { hiddenRest, mayRest } from './hiddenRest.ts'
import { WorkshopSocket, type ConnStatus } from './socket.ts'

/**
 * What a demo frame tells the demo page around it. `live`: the server's own numbers. `ping`: a state has just arrived
 * (`own` when this screen's own command or steer caused the broadcast), so the page can light the wires.
 */
export type FrameNote = ({ sw: 'live' } & LiveNumbers) | { sw: 'ping'; role: Role; own?: true }

/** A state that follows this screen's command within this long is taken to be its echo. */
const OWN_MS = 2000
/** The pilot steers up to 15 times a second; the demo page hears of it this often. */
const STEER_PING_MS = 450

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
  // For the demo page: the role the server last gave this screen, and when it last sent a command or told of a steer.
  const roleNow = useRef<Role | null>(null)
  const sentAt = useRef(0)
  const steerToldAt = useRef(0)
  const tell = useRef((note: FrameNote) => {
    if (frame.current) window.parent.postMessage(note, location.origin)
  })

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
        roleNow.current = role
        if (role) {
          const own = Date.now() - sentAt.current < OWN_MS
          sentAt.current = 0
          tell.current(own ? { sw: 'ping', role, own } : { sw: 'ping', role })
        }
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
      live: (m) => tell.current({ sw: 'live', ...m }),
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

  const send = useCallback((cmd: Command) => {
    sentAt.current = Date.now()
    return sockRef.current?.send(cmd) ?? ''
  }, [])
  const onFx = useCallback((fn: (fx: Fx[]) => void) => {
    fxSubs.current.add(fn)
    return () => { fxSubs.current.delete(fn) }
  }, [])

  // The pilot's own steers are kept too: it never hears them back, and a takeover starts from the last one.
  const steer = useCallback((x: number, y: number) => {
    held.current.steer({ x, y, at: Date.now() + offset.current })
    sockRef.current?.steer(x, y)
    // A steer is relayed to the other screens without a state, so the pilot's frame speaks for it.
    const now = Date.now()
    if (roleNow.current && now - steerToldAt.current >= STEER_PING_MS) {
      steerToldAt.current = now
      tell.current({ sw: 'ping', role: roleNow.current, own: true })
    }
  }, [])
  const getLastSteer = useCallback(() => held.current.get(), [])
  const onSteer = useCallback((fn: (s: Steer) => void) => {
    steerSubs.current.add(fn)
    return () => { steerSubs.current.delete(fn) }
  }, [])

  return { status, workshop, world, clockOffset, send, steer, onFx, onSteer, getLastSteer, lastError }
}
