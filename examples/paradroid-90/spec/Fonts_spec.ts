import { describe, it, expect } from 'vitest'
import { Font } from '../common/Font.ts'
import { Fonts } from '../common/Fonts.ts'

describe('Fonts', () => {
  const font = (name: string, height: number) => new Font({ name, first: 0x20, last: 0x20, height, width: 0, glyphs: [{ x: 0, width: 4 }] })
  const fonts = () => new Fonts([font('SMLL', 8), font('BIG!', 16)])

  it('should give the font of a name', () => {
    expect(fonts().of('BIG!').height).toBe(16)
  })

  it('should refuse a name with no font', () => {
    expect(() => fonts().of('NONE')).toThrow(/no font named NONE/)
  })

  it('should give null for a name not in the list, where asked so', () => {
    expect(fonts().named('SMLL')!.height).toBe(8)
    expect(fonts().named('NONE')).toBeNull()
    expect(new Fonts([]).named('SMLL')).toBeNull()
  })
})
