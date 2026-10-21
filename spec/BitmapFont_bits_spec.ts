import { describe, it, expect } from 'vitest'
import BitmapFont from '../lib/BitmapFont.ts'
import { stub } from './helpers/spies.ts'

describe('BitmapFont.fromBits', () => {
  it('should draw the glyphs white on a sheet of cells, and make a font of it', () => {
    const filled: string[] = []
    const canvas = stub<HTMLCanvasElement>({
      getContext: () => ({ fillRect: (x: number, y: number) => filled.push(x + ',' + y) })
    })
    let size: number[] | null = null
    const font = BitmapFont.fromBits({
      bits: [[0x80], undefined, [0x01, 0x80]],
      cellWidth: 8,
      cellHeight: 2,
      columns: 2,
      characters: 'AB.',
      createCanvas: (w, h) => { size = [w, h]; return canvas }
    })
    expect(size).toEqual([16, 4])
    expect(filled).toEqual(['0,0', '7,2', '0,3'])
    expect(font.image).toBe(canvas)
    expect(font.ink).toBe('#ffffff')
    expect(font.glyph('.')).toBe(2)
    expect(font.lineWidth('AB.')).toBe(24)
  })
})

describe('BitmapFont.readBits', () => {
  it('should read each cell of a sheet as rows of bits', () => {
    // Two 2 x 1 cells side by side: ink, clear | clear, ink
    const rgba = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 200])
    const canvas = stub<HTMLCanvasElement>({ width: 4, height: 1, getContext: () => ({ drawImage () {}, getImageData: () => ({ data: rgba }) }) })
    expect(BitmapFont.readBits(stub<HTMLCanvasElement>({ width: 4, height: 1 }), 2, 1, 2, { createCanvas: () => canvas })).toEqual([[2], [1]])
  })
})
