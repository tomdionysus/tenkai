import { describe, it, expect } from 'vitest'
import { Furniture } from '../tools/original/Furniture.ts'
import { FurnitureGroup } from '../tools/original/FurnitureGroup.ts'
import type { Mob } from '../tools/original/Mob.ts'

// The groups' owners here: names standing in for mobs
const mob = (name: string | object): Mob => name as unknown as Mob

describe('Furniture', () => {
  // Groups 0 and 2 doors (kind 1), 1 and 3 consoles (kind 2)
  const make = () => new Furniture({ groups: [{ kind: 1, mark: 1 }, { kind: 2, mark: 1 }, { kind: 1, mark: 1 }, { kind: 2 }], free: [0, 1, 2, 3], claimed: [] })
  const indexes = (list: FurnitureGroup[]) => list.map((g) => g.index)

  it('should make its groups by index', () => {
    const f = make()
    expect(f.groups.length).toBe(4)
    f.groups.forEach((g, i) => {
      expect(g).toEqual(expect.any(FurnitureGroup))
      expect(g.index).toBe(i)
    })
  })

  it('should claim the first free group of a kind for its owner', () => {
    const f = make()
    const owner = mob({})
    const g = f.claim(1, owner)!
    expect(g).toBe(f.groups[0])
    expect(g.owner).toBe(owner)
    expect(g.mark).toBe(0)
    expect(indexes(f.free)).toEqual([1, 2, 3])
    expect(indexes(f.claimed)).toEqual([0])
  })

  it('should put the latest claimed first', () => {
    const f = make()
    f.claim(1, mob('a'))
    f.claim(2, mob('b'))
    f.claim(1, mob('c'))
    expect(indexes(f.claimed)).toEqual([2, 1, 0])
  })

  it('should claim nothing when no group of the kind is free', () => {
    const f = make()
    f.claim(1, mob('a'))
    f.claim(1, mob('b'))
    expect(f.claim(1, mob('c'))).toBeNull()
    expect(f.claim(9, mob('d'))).toBeNull()
    expect(indexes(f.free)).toEqual([1, 3])
  })

  it('should put a released group at the front of the free ones', () => {
    const f = make()
    const g = f.claim(1, mob('a'))!
    f.claim(1, mob('b'))
    f.release(g)
    expect(indexes(f.claimed)).toEqual([2])
    expect(indexes(f.free)).toEqual([0, 1, 3])
  })

  it('should claim a released group again first', () => {
    const f = make()
    const second = f.groups[2]
    f.claim(1, mob('a'))
    f.claim(1, mob('b'))
    f.release(second)
    expect(f.claim(1, mob('c'))).toBe(second)
  })

  it('should release every claimed group, the latest claimed first', () => {
    const f = make()
    f.claim(1, mob('a'))
    f.claim(2, mob('b'))
    f.claim(1, mob('c'))
    f.releaseAll()
    expect(f.claimed).toEqual([])
    expect(indexes(f.free)).toEqual([0, 1, 2, 3])
  })

  it('should give the claimed groups\' owners by group', () => {
    const f = make()
    f.claim(2, mob('b'))
    f.claim(1, mob('a'))
    expect(f.owners()).toEqual([[0, 'a'], [1, 'b']])
  })

  it('should give back the same values when made from its values', () => {
    const f = make()
    f.claim(2, mob('x'))
    const copy = new Furniture(f.values())
    expect(copy.values()).toEqual(f.values())
    expect(indexes(copy.claimed)).toEqual([1])
  })
})
