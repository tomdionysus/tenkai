import { describe, it, expect } from 'vitest'
import { BitReader } from '../tools/original/BitReader.ts'
import { Memory } from '../tools/original/Memory.ts'

describe('BitReader', () => {
  const memory = () => {
    const m = new Memory()
    m.setWord(0x100, 0xa5c3)
    m.setWord(0x102, 0xf000)
    return m
  }

  it('should read bits most significant first', () => {
    const r = new BitReader(memory(), 0x100)
    expect(r.read(1)).toBe(1)
    expect(r.read(1)).toBe(0)
    expect(r.read(2)).toBe(2)
    expect(r.read(4)).toBe(5)
  })

  it('should read a field across two words', () => {
    const r = new BitReader(memory(), 0x100)
    expect(r.read(12)).toBe(0xa5c)
    expect(r.read(8)).toBe(0x3f)
    expect(r.read(4)).toBe(0)
  })

  it('should read a whole word', () => {
    const r = new BitReader(memory(), 0x100)
    expect(r.read(16)).toBe(0xa5c3)
    expect(r.read(16)).toBe(0xf000)
  })

  it('should read nothing for no bits', () => {
    const r = new BitReader(memory(), 0x100)
    expect(r.read(0)).toBe(0)
    expect(r.read(4)).toBe(0xa)
  })
})
