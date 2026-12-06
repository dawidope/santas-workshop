import { describe, expect, it } from 'vitest'
import { PENDING_MS, pendingState } from './pending.ts'

describe('pendingState', () => {
  it('is idle before anything was sent', () => {
    expect(pendingState(null, false, 5000)).toBe('idle')
  })

  it('waits for the answer for about four seconds', () => {
    expect(PENDING_MS).toBe(4000)
    expect(pendingState(1000, false, 1000)).toBe('waiting')
    expect(pendingState(1000, false, 1000 + PENDING_MS - 1)).toBe('waiting')
  })

  it('lets the button be pressed again once the answer is overdue', () => {
    expect(pendingState(1000, false, 1000 + PENDING_MS)).toBe('retry')
    expect(pendingState(1000, false, 99_000)).toBe('retry')
  })

  it('is done as soon as the state shows the result, however late', () => {
    expect(pendingState(1000, true, 1200)).toBe('done')
    expect(pendingState(1000, true, 99_000)).toBe('done')
    expect(pendingState(null, true, 0)).toBe('done')
  })
})
