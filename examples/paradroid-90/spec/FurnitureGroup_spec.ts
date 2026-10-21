import { describe, it, expect } from 'vitest'
import { FurnitureGroup } from '../tools/original/FurnitureGroup.ts'
import type { Mob } from '../tools/original/Mob.ts'

describe('FurnitureGroup', () => {
  it('should keep its index and start with no owner', () => {
    const g = new FurnitureGroup(3)
    expect(g.index).toBe(3)
    expect(g.owner).toBeNull()
    expect(g.values()).toEqual({ kind: 0, mark: 0, kept: 0, first: 0, count: 0, places: 0 })
  })

  it('should take the fields given', () => {
    const g = new FurnitureGroup(0, { kind: 2, mark: 1, kept: 5, first: 0x30, count: 3, places: 0x4000 })
    expect(g.kind).toBe(2)
    expect(g.first).toBe(0x30)
    expect(g.places).toBe(0x4000)
  })

  it('should leave its index and owner out of its values', () => {
    const g = new FurnitureGroup(1, { kind: 1 })
    g.owner = {} as Mob
    expect(Object.keys(g.values())).not.toContain('owner')
    expect(Object.keys(g.values())).not.toContain('index')
  })

  it('should give back the same values when made from its values', () => {
    const g = new FurnitureGroup(4, { kind: 2, mark: 1, kept: 5, first: 0x30, count: 3, places: 0x4000 })
    expect(new FurnitureGroup(4, g.values()).values()).toEqual(g.values())
  })
})
