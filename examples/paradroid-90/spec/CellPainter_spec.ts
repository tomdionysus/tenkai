import { describe, it, expect } from 'vitest'
import { CellPainter } from '../src/CellPainter.ts'
import { IndexedSheet, IndexedSurface } from '../../../index.ts'
import type { PictureSheets } from '../src/PictureSheets.ts'

describe('CellPainter', () => {
  const PIXELS = 64
  const filled = (v: number) => new Array(PIXELS).fill(v)
  // Two tiles (one numbered from 3), one overlay picture's four layers (picture 0): opaque 5; masked 8; shading 0 on the first row; keep on odd pixels
  const surface = (pixels: number[]) => new IndexedSurface({ width: 8, height: 8, pixels: Int16Array.from(pixels) })
  const tiles = new IndexedSheet([surface(filled(1)), surface(Array.from({ length: PIXELS }, (_, k) => (3 + k) & 15))])
  const overlays = new IndexedSheet([surface(filled(5)), surface(filled(8)), surface(filled(1).map((v, k) => (k < 8 ? 0 : v))), surface(filled(0).map((v, k) => k % 2))])
  const painter = new CellPainter({ pictures: { tiles, overlays } as unknown as PictureSheets })

  it('should give the tile when the cell has no overlays shown', () => {
    expect(Array.from(painter.compose([1, [[0, 0x20]]]).pixels.slice(0, 3))).toEqual([3, 4, 5])
  })

  it('should take the first overlay neither hidden nor masked as the picture', () => {
    expect(Array.from(painter.compose([1, [[0, 0]]]).pixels)).toEqual(filled(5))
  })

  it('should darken where a shading (masked too) laid on it has a 0', () => {
    const p = Array.from(painter.compose([0, [[0, 0xc0]]]).pixels)
    expect(p.slice(0, 8)).toEqual(new Array(8).fill(0))
    expect(p[8]).toBe(1)
  })

  it('should lay a masked overlay on, adding its colour where it keeps what is under', () => {
    const p = painter.compose([1, [[0, 0x80]]]).pixels
    expect(p[0]).toBe(8)
    expect(p[1]).toBe(4 | 8)
  })

  it('should throw for an overlay picture it does not have', () => {
    expect(() => painter.compose([0, [[1, 0]]])).toThrow(/no overlay picture 1/)
  })
})
