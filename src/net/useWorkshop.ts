import { useCallback, useEffect, useRef, useState } from 'react'
import type { Command, ErrorReason, Fx, ServerMsg, WorldView } from '../../shared/protocol.ts'
import type { Workshop } from '../../shared/types.ts'
import type { Seat } from '../device.ts'
import { WorkshopSocket, type ConnStatus } from './socket.ts'

export function useWorkshop(code: string, deviceId: string, seat: () => Seat) {
  const [status, setStatus] = useState<ConnStatus>('connecting')
  const [workshop, setWorkshop] = useState<Workshop | null>(null)
  const [world, setWorld] = useState<WorldView | null>(null)
  const [clockOffset, setClockOffset] = useState(0)
  const [lastError, setLastError] = useState<ErrorReason | null>(null)
  const sockRef = useRef<WorkshopSocket | null>(null)
  const fxSubs = useRef(new Set<(fx: Fx[]) => void>())
  const seatRef = useRef(seat)
  seatRef.current = seat

  useEffect(() => {
    setStatus('connecting')
    setWorkshop(null)
    setWorld(null)
    setLastError(null)
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`
    const onMessage = (m: ServerMsg) => {
      if (m.t === 'state') {
        setWorkshop(m.workshop)
        setClockOffset(m.now - Date.now())
      } else if (m.t === 'world') setWorld(m.world)
      else if (m.t === 'fx') fxSubs.current.forEach((fn) => fn(m.fx))
      else if (m.t === 'error') setLastError(m.reason)
    }
    const sock = new WorkshopSocket({
      url,
      hello: () => ({ t: 'hello', deviceId, ...seatRef.current() }),
      onMessage,
      onStatus: setStatus,
    })
    sockRef.current = sock
    const onVisible = () => { if (document.visibilityState === 'visible') sock.reconnectNow() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      sock.close()
      if (sockRef.current === sock) sockRef.current = null
    }
  }, [code, deviceId])

  const send = useCallback((cmd: Command) => sockRef.current?.send(cmd) ?? '', [])
  const onFx = useCallback((fn: (fx: Fx[]) => void) => {
    fxSubs.current.add(fn)
    return () => { fxSubs.current.delete(fn) }
  }, [])

  return { status, workshop, world, clockOffset, send, onFx, lastError }
}
