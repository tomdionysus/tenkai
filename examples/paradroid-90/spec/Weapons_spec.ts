import { describe, it, expect } from 'vitest'
import { Weapons } from '../common/Weapons.ts'
import { Table } from '../common/Table.ts'

describe('Weapons', () => {
  const places = 0x3400
  const weapons = () => new Weapons({
    shots: new Table({ kind: 'u32', entries: Array.from({ length: 16 }, (_, k) => 0x10000 + k) }),
    places: { [places.toString(16)]: Array.from({ length: 8 }, (_, d) => [0x10 + d, 0x20 + d]) }
  })

  it('should give the init list of the shot at an offset in the table', () => {
    const w = weapons()
    expect(w.shot(0)).toBe(0x10000)
    expect(w.shot(0x24)).toBe(0x10009)
  })

  it('should refuse an offset between the table\'s longs', () => {
    expect(() => weapons().shot(2)).toThrow('no entry at 2 in a table of u32 entries')
  })

  it('should give where a shot starts in a direction, four a direction', () => {
    const w = weapons()
    expect(w.place(places, 0)).toEqual([0x10, 0x20])
    expect(w.place(places, 4)).toEqual([0x11, 0x21])
    expect(w.place(places, 28)).toEqual([0x17, 0x27])
  })

  it('should refuse shot places it was not given', () => {
    expect(() => weapons().place(0x3500, 0)).toThrow('no shot places at 3500')
  })
})
