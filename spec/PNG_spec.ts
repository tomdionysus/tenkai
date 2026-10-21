import { describe, it, expect } from 'vitest'
import zlib from 'zlib'
import PNG from '../lib/PNG.ts'

describe('PNG', () => {
  it('should write and read back RGBA, grey and palette pictures', () => {
    const rgba = Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0, 9, 8, 7, 6])
    const a = PNG.decode(PNG.encode({ width: 2, height: 2, channels: 4, data: rgba }, zlib.deflateSync), zlib.inflateSync)
    expect([a.width, a.height, a.channels, a.type]).toEqual([2, 2, 4, 6])
    expect(Array.from(a.data)).toEqual(Array.from(rgba))
    const grey = Uint8Array.from([1, 2, 3, 250, 251, 252])
    const g = PNG.decode(PNG.encode({ width: 3, height: 2, channels: 1, data: grey }, zlib.deflateSync), zlib.inflateSync)
    expect([g.channels, g.type, Array.from(g.data)]).toEqual([1, 0, [1, 2, 3, 250, 251, 252]])
    const p = PNG.decode(PNG.encode({ width: 2, height: 1, data: Uint8Array.from([0, 1]), palette: [10, 20, 30, 40, 50, 60], transparency: 1 }, zlib.deflateSync), zlib.inflateSync)
    expect([p.type, Array.from(p.data), Array.from(p.palette!), Array.from(p.transparency!)]).toEqual([3, [0, 1], [10, 20, 30, 40, 50, 60], [255, 0]])
  })

  it('should undo every row filter', () => {
    // Rows written with filters 1 to 4 by hand, 2 RGB pixels a row
    const rows = [[1, 10, 20, 30, 5, 5, 5], [2, 1, 1, 1, 2, 2, 2], [3, 0, 0, 0, 1, 1, 1], [4, 1, 2, 3, 0, 0, 0]]
    const raw = Uint8Array.from(rows.flat())
    const file = PNG.encode({ width: 2, height: 4, channels: 3, data: new Uint8Array(24) }, () => zlib.deflateSync(raw))
    const img = PNG.decode(file, zlib.inflateSync)
    // filter 1 (left): 10,20,30 then 15,25,35; filter 2 (up): 11,21,31, 17,27,37; filter 3 (average): 5,10,15, 12,19,27;
    // filter 4 (paeth): 6,12,18, then 12,19,27 (the up pixel wins)
    expect(Array.from(img.data)).toEqual([10, 20, 30, 15, 25, 35, 11, 21, 31, 17, 27, 37, 5, 10, 15, 12, 19, 27, 6, 12, 18, 12, 19, 27])
  })

  it('should return a promise when the zlib part is one', async () => {
    const file = await PNG.encode({ width: 1, height: 1, channels: 1, data: Uint8Array.from([7]) }, async (b) => zlib.deflateSync(b))
    const img = await PNG.decode(file, async (b) => zlib.inflateSync(b))
    expect(Array.from(img.data)).toEqual([7])
  })
})
