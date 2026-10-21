import { describe, it, expect } from 'vitest'
import { MobLink } from '../tools/original/MobLink.ts'

describe('MobLink', () => {
  it('should keep its list\'s name', () => {
    expect(new MobLink('objects').name).toBe('objects')
  })

  it('should start with no first mob in either chain', () => {
    const l = new MobLink('band3')
    expect(l.next).toBeNull()
    expect(l.bandNext).toBeNull()
  })
})
