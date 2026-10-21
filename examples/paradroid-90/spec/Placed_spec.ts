import { describe, it, expect } from 'vitest'
import { Placed } from '../common/Placed.ts'

describe('Placed', () => {
  it('should give the thing at a place, null included', () => {
    const p = new Placed('list', [[0x100, 'a'], [0x200, null]])
    expect(p.of(0x100)).toBe('a')
    expect(p.of(0x200)).toBeNull()
  })

  it('should refuse a place with nothing exported, naming the kind', () => {
    expect(() => new Placed('waypoint list', []).of(0x3a)).toThrow('no waypoint list exported at 3a')
  })
})
