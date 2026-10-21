import { describe, it, expect } from 'vitest'
import { Font } from '../common/Font.js'

describe('Font', () => {
  const exported = () => ({
    place: '5000',
    name: 'ABCD',
    first: 0x41,
    last: 0x43,
    height: 8,
    fixed: 6,
    glyphs: { 0x41: { x: 0, advance: 5 }, 0x42: { x: 10, advance: 6 }, 0x43: { x: -4, advance: 7 } }
  })

  it('should read its name, codes and sizes from the export', () => {
    const f = Font.exported(exported())
    expect(f.name).toBe('ABCD')
    expect(f.first).toBe(0x41)
    expect(f.last).toBe(0x43)
    expect(f.height).toBe(8)
    expect(f.width).toBe(6)
  })

  it('should keep a letter for each code', () => {
    expect(Font.exported(exported()).glyphs.length).toBe(3)
  })

  it('should give a code\'s letter, its width the letter\'s advance', () => {
    const f = Font.exported(exported())
    expect(f.glyph(0x41)).toEqual({ x: 0, width: 5 })
    expect(f.glyph(0x42)).toEqual({ x: 10, width: 6 })
    expect(f.glyph(0x43)).toEqual({ x: -4, width: 7 })
  })

  it('should read its name from the 32-bit number of its codes, as the texts give it', () => {
    expect(Font.nameOf(0x41424344)).toBe('ABCD')
  })

  it('should give null for a code out of range', () => {
    const f = Font.exported(exported())
    expect(f.glyph(0x40)).toBeNull()
    expect(f.glyph(0x44)).toBeNull()
  })
})
