import { describe, it, expect } from 'vitest'
import { ColourPalette } from '../common/ColourPalette.js'
import { Memory } from '../tools/original/Memory.js'
import { ColourPaletteReader } from '../tools/original/ColourPaletteReader.js'

describe('ColourPalette', () => {
  it('should keep the colours it is made from', () => {
    const colours = Array.from({ length: 16 }, (_, i) => 0x100 + i)
    expect(new ColourPalette(colours).colours).toEqual(colours)
  })

  it('should read its sixteen colours through the object\'s pointer', () => {
    const m = new Memory()
    m.setLong(0x100 + 6, 0x2000)
    for (let i = 0; i < 17; i++) m.setWord(0x2000 + i * 2, 0x100 + i)
    const p = ColourPaletteReader.read(m, 0x100)
    expect(p).toEqual(expect.any(ColourPalette))
    expect(p.colours.length).toBe(16)
    expect(p.colours[0]).toBe(0x100)
    expect(p.colours[15]).toBe(0x10f)
  })
})
