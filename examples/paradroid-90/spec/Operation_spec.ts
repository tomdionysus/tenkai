import { describe, it, expect } from 'vitest'
import { Operation } from '../tools/original/Operation.ts'

describe('Operation', () => {
  it('should name an operation by its number', () => {
    expect(Operation.name(0x00)).toBe('nothing')
    expect(Operation.name(0x05)).toBe('jump')
    expect(Operation.name(0x9f)).toBe('sight')
  })

  it('should give undefined for a number with no operation', () => {
    expect(Operation.name(0xa0)).toBeUndefined()
  })

  it('should give an operation\'s numbers by its name', () => {
    expect(Operation.numbers('jump')).toEqual([0x05])
  })

  it('should give animation three numbers', () => {
    expect(Operation.numbers('animation')).toEqual([0x10, 0x11, 0x12])
  })

  it('should throw for a name with no operation', () => {
    expect(() => Operation.numbers('fly')).toThrow('no operation named fly')
  })

  it('should give every number below COUNT a name that maps back to it', () => {
    expect(Operation.COUNT).toBe(0xa0)
    for (let n = 0; n < Operation.COUNT; n++) {
      const name = Operation.name(n)
      expect(name).toBeDefined()
      expect(Operation.numbers(name as string)).toContain(n)
    }
  })

  it('should say what an operation\'s place operands name', () => {
    expect(Operation.operands('jump')).toEqual({ a: 'script', ends: true })
    expect(Operation.operands('onAnimation')).toEqual({ b: 'script', count: 2 })
    expect(Operation.operands('makeChild')).toEqual({ a: 'list' })
  })

  it('should give no operands for an operation with no places', () => {
    expect(Operation.operands('move')).toEqual({})
    expect(Operation.operands('unknown')).toEqual({})
  })
})
