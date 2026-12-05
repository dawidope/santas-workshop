import { describe, expect, it } from 'vitest'
import { MAP_H, MAP_W, project } from './project.ts'
import { WORLD_DOTS } from './worldDots.ts'

const near = (p: { x: number; y: number }, r: number) => WORLD_DOTS.filter(([x, y]) => Math.hypot(x - p.x, y - p.y) <= r).length

describe('project', () => {
  it('projects the north pole edge and the equator', () => {
    expect(project(0, 0)).toEqual({ x: 600, y: (75 * 600) / 135 })
    expect(project(0, -180).x).toBe(0)
    expect(project(75, 180)).toEqual({ x: MAP_W, y: 0 })
    expect(project(-60, 0).y).toBe(MAP_H)
  })

  it('clamps latitudes that fall off the map', () => {
    expect(project(90, 0).y).toBe(0)
    expect(project(-85, 0).y).toBe(MAP_H)
  })
})

describe('WORLD_DOTS', () => {
  it('has land dots in Europe and none in the mid Pacific', () => {
    expect(near(project(52, 13), 12)).toBeGreaterThan(0)
    expect(near(project(0, -150), 40)).toBe(0)
  })

  it('knows a few more places a child would look for', () => {
    expect(near(project(19, -99), 12)).toBeGreaterThan(0) // Mexico
    expect(near(project(-25, 135), 12)).toBeGreaterThan(0) // Australia
    expect(near(project(30, -40), 40)).toBe(0) // the middle of the Atlantic
  })

  it('stays on the map and small enough to ship', () => {
    expect(WORLD_DOTS.length).toBeGreaterThan(1500)
    expect(WORLD_DOTS.length).toBeLessThan(3000)
    for (const [x, y] of WORLD_DOTS) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(MAP_W)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(MAP_H)
    }
  })
})
