import { describe, expect, it } from 'vitest'
import { t } from '../i18n/t.ts'
import { fromDemo, meltedCopy } from './melted.ts'

describe('fromDemo', () => {
  it('knows a demo by its frame, by its demo- device, or by a state that said so', () => {
    expect(fromDemo({ frame: true, deviceId: 'abc', demo: false })).toBe(true)
    expect(fromDemo({ frame: false, deviceId: 'demo-board-x1y2z3', demo: false })).toBe(true)
    expect(fromDemo({ frame: false, deviceId: 'abc', demo: true })).toBe(true)
  })

  it('takes anything else for a family workshop', () => {
    expect(fromDemo({ frame: false, deviceId: '0b6f7c1e-4d1a-4c55-9f1e-2a7d1c3b9e10', demo: false })).toBe(false)
    expect(fromDemo({ frame: false, deviceId: 'demolition', demo: false })).toBe(false)
  })
})

describe('meltedCopy', () => {
  it('sends an expired demo back to the demo, and says nothing of a week', () => {
    const c = meltedCopy(true)
    expect(t('en', c.action)).toBe('Try the demo')
    for (const lang of ['en', 'pl'] as const) {
      expect(t(lang, c.title), lang).not.toBe(t(lang, 'conn.notFound'))
      expect(t(lang, c.hint), lang).not.toMatch(/week|tydzie|tygodni/i)
    }
  })

  it('keeps the family copy and "Open a new one" for a family workshop', () => {
    expect(meltedCopy(false)).toEqual({ title: 'conn.notFound', hint: 'conn.notFound.hint', action: 'conn.openNew' })
  })
})
