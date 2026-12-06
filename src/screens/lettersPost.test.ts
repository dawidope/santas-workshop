import { describe, expect, it } from 'vitest'
import { lateLetter, newLetter } from './lettersPost.ts'

const ids = (...list: string[]) => list.map((id) => ({ id }))

describe('newLetter', () => {
  it('is the letter that was not there when the child pressed Send', () => {
    expect(newLetter(ids('l1', 'l2'), new Set(['l1']))).toBe('l2')
  })
  it('is null while nothing new has come', () => {
    expect(newLetter(ids('l1'), new Set(['l1']))).toBeNull()
    expect(newLetter([], new Set())).toBeNull()
  })
  it('does not mind letters that have gone since (a new game)', () => {
    expect(newLetter(ids('l2'), new Set(['l1', 'l2']))).toBeNull()
  })
})

describe('lateLetter', () => {
  const before = new Set(['l1'])
  it('recognises a letter that lands after "it did not go"', () => {
    expect(lateLetter({ mode: 'write', unconfirmed: true }, ids('l1', 'l9'), before)).toBe(true)
  })
  it('is false while the letter still has not come', () => {
    expect(lateLetter({ mode: 'write', unconfirmed: true }, ids('l1'), before)).toBe(false)
  })
  it('is false when no send is waiting for its answer', () => {
    expect(lateLetter({ mode: 'write', unconfirmed: false }, ids('l1', 'l9'), before)).toBe(false)
  })
  it('leaves a letter that lands during the envelope to the envelope', () => {
    expect(lateLetter({ mode: 'fly', unconfirmed: true }, ids('l1', 'l9'), before)).toBe(false)
  })
  it('also brings the child back from the tracker', () => {
    expect(lateLetter({ mode: 'track', unconfirmed: true }, ids('l1', 'l9'), before)).toBe(true)
  })
})
