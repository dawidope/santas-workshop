/** Opens a new private workshop and returns its code, or null when the server could not do it. */
export async function openWorkshop(): Promise<string | null> {
  try {
    const res = await fetch('/api/workshops', { method: 'POST', signal: AbortSignal.timeout(10000) })
    if (res.status !== 201) return null
    const body = (await res.json()) as { code?: unknown }
    return typeof body.code === 'string' ? body.code : null
  } catch {
    return null
  }
}

/** HTTP status of the workshop lookup; 0 when the network failed. */
export async function findWorkshop(code: string): Promise<number> {
  try {
    return (await fetch('/api/workshops/' + encodeURIComponent(code), { signal: AbortSignal.timeout(10000) })).status
  } catch {
    return 0
  }
}

/**
 * Opens a demo workshop: its code, 'rate' when this address has opened too many, or null when it failed.
 * The cover stops waiting after 10 s (demoOpener) but lets this request run on, so that "Try again" can pick up
 * the demo a slow server has made after all instead of opening a second one.
 */
export async function openDemo(): Promise<string | 'rate' | null> {
  try {
    const res = await fetch('/api/demo', { method: 'POST', signal: AbortSignal.timeout(30000) })
    if (res.status === 429) return 'rate'
    if (res.status !== 201) return null
    const body = (await res.json()) as { code?: unknown }
    return typeof body.code === 'string' ? body.code : null
  } catch {
    return null
  }
}
