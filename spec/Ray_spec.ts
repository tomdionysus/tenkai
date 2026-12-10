import { describe, it, expect } from 'vitest'
import Ray from '../lib/Ray.ts'
import type { Panel } from '../lib/Ray.ts'

describe('Ray', () => {
  const panel: Panel = { centre: { x: 1, y: 2, z: -5 }, across: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, halfWidth: 2, halfHeight: 1 }

  it('should have a direction of length 1', () => {
    const ray = new Ray({ x: 1, y: 0, z: 0 }, { x: 0, y: 3, z: 4 })
    expect(ray.direction).toEqual({ x: 0, y: 0.6, z: 0.8 })
    expect(ray.at(5)).toEqual({ x: 1, y: 3, z: 4 })
  })

  it('should meet a panel, and say where on it', () => {
    const hit = new Ray({ x: 2.5, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }).panel(panel)!
    expect(hit.distance).toBeCloseTo(5)
    expect(hit.u).toBeCloseTo(1.5)
    expect(hit.v).toBeCloseTo(-0.5)
    expect(hit.point.z).toBeCloseTo(-5)
  })

  it('should meet it from behind as well', () => {
    expect(new Ray({ x: 1, y: 2, z: -9 }, { x: 0, y: 0, z: 1 }).panel(panel)!.distance).toBeCloseTo(4)
  })

  it('should miss beyond its edges, along it and when it is behind', () => {
    expect(new Ray({ x: 3.1, y: 2, z: 0 }, { x: 0, y: 0, z: -1 }).panel(panel)).toBeNull()
    expect(new Ray({ x: 1, y: 3.1, z: 0 }, { x: 0, y: 0, z: -1 }).panel(panel)).toBeNull()
    expect(new Ray({ x: 1, y: 2, z: 0 }, { x: 1, y: 0, z: 0 }).panel(panel)).toBeNull()
    expect(new Ray({ x: 1, y: 2, z: 0 }, { x: 0, y: 0, z: 1 }).panel(panel)).toBeNull()
  })

  it('should meet a panel turned in space', () => {
    const turned: Panel = { ...panel, centre: { x: 4, y: 0, z: 0 }, across: { x: 0, y: 0, z: -1 } }
    const hit = new Ray({ x: 0, y: 0, z: 0 }, { x: 4, y: 0.5, z: 1 }).panel(turned)!
    expect(hit.u).toBeCloseTo(-1)
    expect(hit.v).toBeCloseTo(0.5)
  })
})
