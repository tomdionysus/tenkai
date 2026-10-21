import { describe, it, expect } from 'vitest'
import { InitList } from '../tools/original/InitList.js'
import { Memory } from '../tools/original/Memory.js'
import { InitListReader } from '../tools/original/InitListReader.js'

describe('InitList', () => {
  it('should keep what it is made with', () => {
    const l = new InitList(0x100, [[4, 5, false]], 0x106)
    expect(l.at).toBe(0x100)
    expect(l.sets).toEqual([[4, 5, false]])
    expect(l.end).toBe(0x106)
  })

  it('should read word and long sets to the stop', () => {
    const m = new Memory()
    m.setWord(0x1000, 0x10)
    m.setWord(0x1002, 0x1234)
    m.setWord(0x1004, ~0x20 & 0xffff)
    m.setLong(0x1006, 0x12345678)
    m.setWord(0x100a, 0x40)
    const l = InitListReader.read(m, 0x1000, 0x40)
    expect(l.at).toBe(0x1000)
    expect(l.sets).toEqual([[0x10, 0x1234, false], [0x20, 0x12345678, true]])
    expect(l.end).toBe(0x100c)
  })

  it('should read longs one after another', () => {
    const m = new Memory()
    m.setWord(0x1000, ~0x08 & 0xffff)
    m.setLong(0x1002, 1)
    m.setWord(0x1006, ~0x0c & 0xffff)
    m.setLong(0x1008, 2)
    m.setWord(0x100c, 0x40)
    const l = InitListReader.read(m, 0x1000, 0x40)
    expect(l.sets).toEqual([[0x08, 1, true], [0x0c, 2, true]])
    expect(l.end).toBe(0x100e)
  })

  it('should read an empty list', () => {
    const m = new Memory()
    m.setWord(0x1000, 0x40)
    const l = InitListReader.read(m, 0x1000, 0x40)
    expect(l.sets).toEqual([])
    expect(l.end).toBe(0x1002)
  })

  it('should throw for a list that never ends', () => {
    const m = new Memory()
    expect(() => InitListReader.read(m, 0x1000, 0x40)).toThrow('no init list at 1000')
  })
})
