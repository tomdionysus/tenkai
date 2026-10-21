import { describe, it, expect } from 'vitest'
import { Memory } from '../tools/original/Memory.ts'

describe('Memory', () => {
  it('should start with both banks empty', () => {
    const m = new Memory()
    expect(m.chip.length).toBe(0x80000)
    expect(m.slow.length).toBe(0x80000)
    expect(m.long(0x1000)).toBe(0)
  })

  it('should copy the banks it is given', () => {
    const chip = new Uint8Array(0x80000)
    chip[0x10] = 0x42
    const m = new Memory({ chip })
    chip[0x10] = 0
    expect(m.byte(0x10)).toBe(0x42)
  })

  it('should read words and longs big-endian', () => {
    const m = new Memory()
    m.setByte(0x100, 0x12)
    m.setByte(0x101, 0x34)
    m.setByte(0x102, 0x56)
    m.setByte(0x103, 0x78)
    expect(m.word(0x100)).toBe(0x1234)
    expect(m.long(0x100)).toBe(0x12345678)
  })

  it('should write words and longs big-endian', () => {
    const m = new Memory()
    m.setWord(0x200, 0xabcd)
    m.setLong(0x202, 0xdeadbeef)
    expect(m.byte(0x200)).toBe(0xab)
    expect(m.byte(0x201)).toBe(0xcd)
    expect(m.byte(0x202)).toBe(0xde)
    expect(m.byte(0x205)).toBe(0xef)
  })

  it('should give longs unsigned', () => {
    const m = new Memory()
    m.setLong(0x300, 0xffffffff)
    expect(m.long(0x300)).toBe(0xffffffff)
  })

  it('should read signed bytes, words and longs', () => {
    const m = new Memory()
    m.setLong(0x400, 0xfffffffe)
    expect(m.sbyte(0x403)).toBe(-2)
    expect(m.sword(0x402)).toBe(-2)
    expect(m.slong(0x400)).toBe(-2)
    m.setWord(0x404, 0x7fff)
    expect(m.sword(0x404)).toBe(0x7fff)
  })

  it('should keep only the low byte of a byte written', () => {
    const m = new Memory()
    m.setByte(0x10, 0x1ff)
    expect(m.byte(0x10)).toBe(0xff)
  })

  it('should map slow memory from 12 MB', () => {
    const m = new Memory()
    m.setWord(0xc00010, 0x1234)
    expect(m.slow[0x10]).toBe(0x12)
    expect(m.word(0xc00010)).toBe(0x1234)
    expect(m.word(0x10)).toBe(0)
  })

  it('should read unmapped addresses as 0 and drop writes to them', () => {
    const m = new Memory()
    m.setLong(0x80000, 0x12345678)
    expect(m.long(0x80000)).toBe(0)
    expect(m.byte(0xbfffff)).toBe(0)
    expect(m.byte(0xc80000)).toBe(0)
    expect(m.place(0x100000)).toBeNull()
  })

  it('should use only the low 24 bits of an address', () => {
    const m = new Memory()
    m.setByte(0x20, 7)
    expect(m.byte(0xff000020)).toBe(7)
  })

  it('should tell the guard of every address used', () => {
    const m = new Memory()
    const seen: number[] = []
    m.guard = (a) => { seen.push(a) }
    m.word(0x01000100)
    expect(seen).toEqual([0x100, 0x101])
  })

  it('should throw on a write when frozen', () => {
    const m = new Memory()
    m.frozen = true
    expect(() => m.setByte(0x1234, 1)).toThrow('the original\'s data written at 1234')
    expect(() => m.setWord(0x10, 1)).toThrow(/written at/)
    expect(() => m.setLong(0x10, 1)).toThrow(/written at/)
  })

  it('should still read when frozen', () => {
    const m = new Memory()
    m.setWord(0x10, 0x55aa)
    m.frozen = true
    expect(m.word(0x10)).toBe(0x55aa)
  })

  it('should put back a snapshot', () => {
    const m = new Memory()
    m.setWord(0x10, 1)
    m.setWord(0xc00010, 2)
    const saved = m.snapshot()
    m.setWord(0x10, 3)
    m.setWord(0xc00010, 4)
    m.restore(saved)
    expect(m.word(0x10)).toBe(1)
    expect(m.word(0xc00010)).toBe(2)
  })

  it('should take a snapshot as a copy', () => {
    const m = new Memory()
    const saved = m.snapshot()
    m.setByte(0x10, 9)
    expect(saved.chip[0x10]).toBe(0)
  })
})
