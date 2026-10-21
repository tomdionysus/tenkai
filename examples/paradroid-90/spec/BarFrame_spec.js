import { describe, it, expect } from 'vitest'
import { BarFrame } from '../common/BarFrame.js'
import { Memory } from '../tools/original/Memory.js'
import { BarFrameReader } from '../tools/original/BarFrameReader.js'

describe('BarFrame', () => {
  it('should read how far down it starts and its colours up to the last', () => {
    const m = new Memory()
    m.setWord(0x100, 2)
    m.setWord(0x102, 12)
    m.setWord(0x104, 0x0f00)
    m.setWord(0x106, 0x00f0)
    m.setWord(0x108, 0x000f)
    m.setWord(0x10a, 0x0fff)
    const f = BarFrameReader.read(m, 0x100)
    expect(f.last).toBe(2)
    expect(f.down).toBe(12)
    expect(f.colours).toEqual([0x0f00, 0x00f0, 0x000f])
  })

  it('should have one colour when the last is 0', () => {
    const m = new Memory()
    m.setWord(0x104, 0x0123)
    expect(BarFrameReader.read(m, 0x100).colours).toEqual([0x0123])
  })

  it('should be built from its last colour, how far down it starts and its colours', () => {
    const f = new BarFrame({ last: 1, down: 4, colours: [0x0f00, 0x00f0] })
    expect(f.last).toBe(1)
    expect(f.down).toBe(4)
    expect(f.colours).toEqual([0x0f00, 0x00f0])
  })
})
