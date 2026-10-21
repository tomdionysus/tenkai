import { describe, it, expect } from 'vitest'
import { Instruction } from '../tools/original/Instruction.ts'

describe('Instruction', () => {
  it('should decode its operation, count and end of turn', () => {
    const i = new Instruction(0x1000, 0x8000 | (0x05 << 2) | 2, [4, -6, 8])
    expect(i.at).toBe(0x1000)
    expect(i.operation).toBe(0x05)
    expect(i.name).toBe('jump')
    expect(i.count).toBe(2)
    expect(i.endsTurn).toBe(true)
  })

  it('should keep its head and its three operands', () => {
    const i = new Instruction(0x1000, 0x0b << 2, [1, -2, 3])
    expect(i.head).toBe(0x2c)
    expect(i.a).toBe(1)
    expect(i.b).toBe(-2)
    expect(i.c).toBe(3)
  })

  it('should not end the turn without the top bit', () => {
    const i = new Instruction(0x1000, 0x0b << 2, [0, 0, 0])
    expect(i.endsTurn).toBe(false)
    expect(i.name).toBe('move')
  })

  it('should place the next instruction after its operands', () => {
    expect(new Instruction(0x1000, 0, [0, 0, 0]).next).toBe(0x1002)
    expect(new Instruction(0x1000, 1, [0, 0, 0]).next).toBe(0x1004)
    expect(new Instruction(0x1000, 3, [0, 0, 0]).next).toBe(0x1008)
  })

  it('should take the operation from bits 2 to 9 only', () => {
    const i = new Instruction(0, 0x7c00 | (0x9f << 2), [0, 0, 0])
    expect(i.operation).toBe(0x9f)
    expect(i.name).toBe('sight')
  })

  it('should be a marker of its name with no operands and no end of turn', () => {
    expect(new Instruction(0, 0x01 << 2, [0, 0, 0]).is('loop')).toBe(true)
  })

  it('should not be a marker of another name', () => {
    expect(new Instruction(0, 0x01 << 2, [0, 0, 0]).is('loopEnd')).toBe(false)
  })

  it('should not be a marker with operands or an end of turn', () => {
    expect(new Instruction(0, (0x01 << 2) | 1, [0, 0, 0]).is('loop')).toBe(false)
    expect(new Instruction(0, 0x8000 | (0x01 << 2), [0, 0, 0]).is('loop')).toBe(false)
  })
})
