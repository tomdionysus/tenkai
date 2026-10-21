import { describe, it, expect } from 'vitest'
import { ContactStrips } from '../tools/original/ContactStrips.ts'

describe('ContactStrips', () => {
  it('should have a mask every four pixels across the view and down the deck', () => {
    const c = new ContactStrips()
    expect(c.across.length).toBe(ContactStrips.ACROSS)
    expect(c.down.length).toBe(ContactStrips.DOWN)
    expect([ContactStrips.ACROSS, ContactStrips.DOWN]).toEqual([112, 400])
  })

  it('should start from the masks given, as far as each strip goes', () => {
    const c = new ContactStrips({ across: new Array(200).fill(1), down: [0xffffffff] })
    expect(c.across[111]).toBe(1)
    expect(c.down[0]).toBe(0xffffffff)
    expect(c.down[1]).toBe(0)
  })

  it('should find a mask by its pixel offset', () => {
    const c = new ContactStrips()
    c.down[3] = 0x10
    expect(c.mask(c.down, 12)).toBe(0x10)
    expect(c.mask(c.down, 15)).toBe(0x10)
  })

  it('should or bits into a mask and and them out', () => {
    const c = new ContactStrips()
    c.or(c.across, 8, 0x80000001)
    c.or(c.across, 8, 0x4)
    expect(c.mask(c.across, 8)).toBe(0x80000005)
    c.and(c.across, 8, ~1)
    expect(c.mask(c.across, 8)).toBe(0x80000004)
  })

  it('should throw for a place off a strip', () => {
    const c = new ContactStrips()
    expect(() => c.mask(c.across, 112 * 4)).toThrow(/off the contact strip at 448/)
    expect(() => c.or(c.down, 400 * 4, 1)).toThrow(/off the contact strip/)
    expect(() => c.and(c.down, -4, 1)).toThrow(/off the contact strip/)
    expect(() => c.mask(c.across, 111 * 4)).not.toThrow()
  })

  it('should clear both strips', () => {
    const c = new ContactStrips({ across: [1, 2], down: [3] })
    c.clear()
    expect(c.values().across.every((m) => m === 0)).toBe(true)
    expect(c.values().down.every((m) => m === 0)).toBe(true)
  })

  it('should give back the same values when made from its values', () => {
    const c = new ContactStrips()
    c.or(c.across, 0, 0xdeadbeef)
    c.or(c.down, 1596, 2)
    expect(new ContactStrips(c.values()).values()).toEqual(c.values())
  })
})
