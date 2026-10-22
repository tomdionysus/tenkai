import { describe, it, expect } from 'vitest'
import { Copper } from '../src/Copper.ts'
import type { ScreenData } from '../src/types.ts'

const screen: ScreenData = {
  colours: new Array(32).fill(0),
  sky: { colour: 9, rows: [[0, 0x013], [50, 0x113], [100, 0x213]] },
  foreground: { split: 400, above: [1, 2, 3, 4, 5, 6, 7], below: [11, 12, 13, 14, 15, 16, 17] },
  heroBehind: [72, 129],
  landscape: { width: 336, speed: 0.25, phase: 0 }
}
// A palette's colour as the 12-bit value it came from
const colour = (copper: Copper, cameraY: number, row: number, index: number): number => {
  const regions = copper.regions(cameraY)
  const region = regions.filter((r) => r.from <= row).pop()!
  const [r, g, b] = region.palette.colors.slice(index * 3, index * 3 + 3)
  return ((r / 17) << 8) | ((g / 17) << 4) | (b / 17)
}

describe('Copper', () => {
  it('should colour the sky by screen row', () => {
    const copper = new Copper(screen)
    expect([0, 49, 50, 150].map((row) => colour(copper, 0, row, 9))).toEqual([0x013, 0x013, 0x113, 0x213])
  })

  it('should change the foreground colours at their line of the world, wherever the camera has it', () => {
    const copper = new Copper(screen)
    expect([colour(copper, 330, 69, 1), colour(copper, 330, 70, 1), colour(copper, 330, 70, 9)]).toEqual([1, 11, 0x113])
    expect(colour(copper, 500, 0, 7)).toBe(17)
    expect(colour(copper, 0, 191, 7)).toBe(7)
  })
})
