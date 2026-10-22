import { describe, it, expect } from 'vitest'
import { IndexedSurface } from '../../../index.ts'
import { Foreground } from '../src/Foreground.ts'

// A tile sheet with tile n filled with colour n, and a map 3 columns by 2 rows
const sheet = (): IndexedSurface => {
  const s = new IndexedSurface({ width: 16 * 32, height: 32 })
  for (let t = 0; t < 16; t++) s.fill(t * 32, 0, 32, 32, t)
  return s
}
const map = { columns: 3, rows: 2, tiles: [1, 2, 0, 3, 4, 5] }

describe('Foreground', () => {
  it('should read the map column by column, and be empty outside it', () => {
    const f = new Foreground({ tiles: sheet(), map })
    expect([f.tileAt(0, 0), f.tileAt(0, 1), f.tileAt(1, 0), f.tileAt(2, 1)]).toEqual([1, 2, 0, 5])
    expect([f.tileAt(-1, 0), f.tileAt(3, 0), f.tileAt(0, 2)]).toEqual([0, 0, 0])
    expect([f.width, f.height]).toEqual([96, 64])
  })

  it('should draw what the camera sees, leaving empty tiles as they were', () => {
    const f = new Foreground({ tiles: sheet(), map })
    const frame = new IndexedSurface({ width: 48, height: 48 })
    frame.clear(9)
    f.draw(frame, 16, 16)
    const at = (x: number, y: number): number => frame.pixels[y * frame.width + x]
    // The camera at (16, 16): column 0 row 0 (tile 1) up to x 16, column 1 row 0 (empty) after; row 1 below y 16
    // (column 0's tile 2, column 1's tile 3)
    expect([at(0, 0), at(20, 0), at(0, 20), at(20, 20), at(40, 40)]).toEqual([1, 9, 2, 3, 3])
  })
})
