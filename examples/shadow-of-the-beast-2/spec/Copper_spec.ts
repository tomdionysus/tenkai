import { describe, it, expect } from 'vitest'
import { Copper } from '../src/Copper.ts'
import type { ScreenData } from '../src/types.ts'

const colours = (sky: number): number[] => { const c = new Array(32).fill(0); c[9] = sky; return c }
const screen: ScreenData = {
  rows: [[0, colours(0x013)], [50, colours(0x113)], [100, colours(0x213)]],
  foreground: { split: 400, above: [1, 2, 3, 4, 5, 6, 7], below: [11, 12, 13, 14, 15, 16, 17] },
  heroBehind: [72, 129],
  heroRows: [72, 129],
  landscape: { width: 336, speed: 0.25, phase: 0 }
}
const copper = (): Copper => new Copper({ screen, textRows: [193, 201], textHeight: 7 })
const NO_TEXT = new Array(7).fill(0)
// A palette's colour as the 12-bit value it came from
const colour = (c: Copper, cameraY: number, row: number, index: number, text = NO_TEXT, hero: number[] | null = null): number => {
  const region = c.regions(cameraY, text, hero).filter((r) => r.from <= row).pop()!
  const [r, g, b] = region.palette.colors.slice(index * 3, index * 3 + 3)
  return ((r / 17) << 8) | ((g / 17) << 4) | (b / 17)
}

describe('Copper', () => {
  it('should give each row the colours the copper sets from it down', () => {
    const c = copper()
    expect([0, 49, 50, 150].map((row) => colour(c, 0, row, 9))).toEqual([0x013, 0x013, 0x113, 0x213])
  })

  it('should change the foreground colours at their line of the world, wherever the camera has it', () => {
    const c = copper()
    expect([colour(c, 330, 69, 1), colour(c, 330, 70, 1), colour(c, 330, 70, 9)]).toEqual([1, 11, 0x113])
    expect(colour(c, 500, 0, 7)).toBe(17)
    expect(colour(c, 0, 191, 7)).toBe(7)
  })

  it('should colour each line of the text strip by the text, the rows between them not', () => {
    const c = copper()
    const text = [0xa7a, 0x969, 0x858, 0x747, 0x636, 0x525, 0x414]
    expect([193, 199, 200, 201, 207].map((row) => colour(c, 0, row, Copper.TEXT, text))).toEqual([0xa7a, 0x414, 0, 0xa7a, 0x414])
  })

  it('should give the hero other colours in his rows only, when asked', () => {
    const c = copper()
    const grey = [0x666, 0x444, 0x222]
    expect([71, 72, 128, 129].map((row) => colour(c, 0, row, Copper.HERO, NO_TEXT.slice(), grey))).toEqual([0, 0x666, 0x666, 0])
  })
})
