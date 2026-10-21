import { describe, it, expect } from 'vitest'
import { Names } from '../common/Names.ts'

describe('Names', () => {
  const names = new Names({
    places: { scrollY: '0x1234', sines: 0x5000 },
    fields: { x: '0x0c', y: 14 },
    records: { player: { energy: '0x10', score: 4 } }
  })

  it('should give a place by name', () => {
    expect(names.at('sines')).toBe(0x5000)
  })

  it('should read hex strings as numbers', () => {
    expect(names.at('scrollY')).toBe(0x1234)
    expect(names.field('x')).toBe(0x0c)
    expect(names.in('player', 'energy')).toBe(0x10)
  })

  it('should give a field by name', () => {
    expect(names.field('y')).toBe(14)
  })

  it('should give a field of another record', () => {
    expect(names.in('player', 'score')).toBe(4)
  })

  it('should throw for a place it does not know', () => {
    expect(() => names.at('nowhere')).toThrow('no place named nowhere')
  })

  it('should throw for a field it does not know', () => {
    expect(() => names.field('z')).toThrow('no field named z')
  })

  it('should throw for a field of a record it does not know', () => {
    expect(() => names.in('player', 'lives')).toThrow('no field lives in player')
    expect(() => names.in('enemy', 'energy')).toThrow('no field energy in enemy')
  })

  it('should take data with no sections', () => {
    const empty = new Names({})
    expect(empty.places).toEqual({})
    expect(empty.fields).toEqual({})
    expect(empty.records).toEqual({})
  })

  it('should keep a place of 0', () => {
    expect(new Names({ places: { zero: 0 } }).at('zero')).toBe(0)
  })
})
