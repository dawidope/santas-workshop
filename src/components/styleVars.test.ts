import { describe, expect, it } from 'vitest'
import { varWriter } from './styleVars.ts'

describe('varWriter', () => {
  it('writes a value once and skips it while it stays the same', () => {
    const calls: [string, string][] = []
    const write = varWriter((name, value) => calls.push([name, value]))
    write('--mx', '0.50000')
    write('--mx', '0.50000')
    write('--my', '0.50000')
    write('--mx', '0.50001')
    write('--mx', '0.50001')
    write('--mx', '0.50000')
    expect(calls).toEqual([['--mx', '0.50000'], ['--my', '0.50000'], ['--mx', '0.50001'], ['--mx', '0.50000']])
  })
  it('keeps a memory of its own: a new writer (a new element) writes everything again', () => {
    const calls: string[] = []
    varWriter((n) => calls.push(n))('--alt', '1')
    varWriter((n) => calls.push(n))('--alt', '1')
    expect(calls).toEqual(['--alt', '--alt'])
  })
})
